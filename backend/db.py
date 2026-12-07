import json
import sqlite3
from pathlib import Path
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from security import BASE_DIR, hash_password, normalize_nip

DB_PATH = BASE_DIR / "buspm.db"
DEFAULT_PASSWORD = "buspm2026"

def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def now_id_str() -> str:
    return datetime.now().strftime("%d %b %Y, %H:%M")

def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS employees (
            id TEXT PRIMARY KEY,
            no_urut INTEGER,
            nip_nik TEXT NOT NULL DEFAULT '',
            nip_normalized TEXT NOT NULL DEFAULT '',
            username TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'ASN',
            role TEXT NOT NULL DEFAULT 'USER',
            job_title TEXT NOT NULL DEFAULT '',
            division_id TEXT NOT NULL DEFAULT 'div-tu',
            division_name TEXT NOT NULL DEFAULT 'Subbagian Tata Usaha',
            email TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'AKTIF',
            avatar_url TEXT NOT NULL DEFAULT '',
            verification_note TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL,
            password_salt TEXT NOT NULL,
            must_change_password INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_employees_username ON employees(username);
        CREATE INDEX IF NOT EXISTS idx_employees_nip ON employees(nip_normalized);

        CREATE TABLE IF NOT EXISTS divisions (
            id TEXT PRIMARY KEY,
            code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            head_name TEXT NOT NULL,
            head_nip TEXT NOT NULL,
            daily_capacity INTEGER NOT NULL DEFAULT 0,
            total_personnel INTEGER NOT NULL DEFAULT 0,
            image_url TEXT NOT NULL DEFAULT '',
            key_instruments_json TEXT NOT NULL DEFAULT '[]'
        );

        CREATE TABLE IF NOT EXISTS schedules (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            date_str TEXT NOT NULL,
            time_str TEXT NOT NULL,
            full_date_time TEXT NOT NULL,
            location TEXT NOT NULL,
            category TEXT NOT NULL,
            organizer TEXT NOT NULL,
            created_by TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            progress_percent INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'BERJALAN',
            leader TEXT NOT NULL,
            deadline TEXT NOT NULL,
            tasks_json TEXT NOT NULL DEFAULT '[]',
            created_by TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            category TEXT NOT NULL,
            author TEXT NOT NULL,
            author_id TEXT DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            code TEXT NOT NULL,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            format TEXT NOT NULL,
            file_size TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            download_url TEXT NOT NULL DEFAULT '',
            attachment_id TEXT DEFAULT '',
            uploaded_by TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS announcements (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            summary TEXT NOT NULL,
            published_at TEXT NOT NULL,
            priority TEXT NOT NULL DEFAULT 'UMUM',
            publisher TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS chat_messages (
            id TEXT PRIMARY KEY,
            chat_type TEXT NOT NULL, -- 'CHANNEL' | 'DIRECT'
            room_id TEXT NOT NULL,   -- channel_id or sorted pair 'uid1__uid2'
            sender_id TEXT NOT NULL,
            sender_name TEXT NOT NULL,
            sender_avatar TEXT NOT NULL,
            sender_category TEXT NOT NULL,
            text TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            attachment_id TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_chat_room ON chat_messages(chat_type, room_id, created_at);

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            module TEXT NOT NULL, -- 'chat' | 'project' | 'catatan' | 'docs'
            entity_id TEXT NOT NULL DEFAULT '',
            original_name TEXT NOT NULL,
            stored_name TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            uploaded_by TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_attachments_module_entity ON attachments(module, entity_id);

        CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            timestamp TEXT NOT NULL,
            iso_date TEXT NOT NULL,
            event_type TEXT NOT NULL,
            actor_name TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            actor_nip TEXT NOT NULL,
            details TEXT NOT NULL,
            severity TEXT NOT NULL DEFAULT 'INFO',
            ip_address TEXT DEFAULT ''
        );

        CREATE INDEX IF NOT EXISTS idx_audit_iso ON audit_logs(iso_date DESC);

        CREATE TABLE IF NOT EXISTS system_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """
    )
    conn.commit()

    # Seed only if employees table is empty
    count = cur.execute("SELECT COUNT(*) FROM employees").fetchone()[0]
    if count == 0:
        seed_database(conn)

    conn.close()

def seed_database(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    ts = now_iso()

    # 1. System Settings
    settings = [
        ("max_upload_mb", "10", ts),
        ("default_password_info", DEFAULT_PASSWORD, ts),
        ("portal_name", "SIM-BUSPM — Portal Internal BUSPPMHKP Jakarta", ts),
        ("senior_friendly_default", "false", ts),
    ]
    cur.executemany(
        "INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)",
        settings,
    )

    # 2. Divisions
    divisions = [
        (
            "div-kimia", "LAB-KIMIA", "Lab Kimia & Residu Cemaran",
            "Pengujian residu antibiotik (Chloramphenicol, Nitrofurans, Tetracyclines), residu logam berat (Pb, Cd, Hg, As), serta histamin pada komoditas perikanan ekspor.",
            "Sigit Hendra Irawan Purnomo, S.Pi", "19850501 200604 1 002", 45, 10,
            "/lab/lab-kimia-asli.jpg",
            json.dumps(["GC-MS/MS Triple Quadrupole", "LC-MS/MS Orbitrap", "Atomic Absorption Spectrometer (AAS)", "HPLC-FLD"])
        ),
        (
            "div-mikro", "LAB-MIKRO", "Lab Mikrobiologi & Biomolekuler",
            "Pengujian cemaran mikrobiologi (Salmonella, Vibrio cholerae, E. coli, TPC) dan identifikasi molekuler spesies ikan serta deteksi virus/bakteri berbasis PCR.",
            "Leni Aprieni, S.P, M.Si", "19740426 200212 2 001", 55, 8,
            "/lab/lab-mikro-asli.jpg",
            json.dumps(["Real-Time PCR Thermal Cycler", "Biosafety Cabinet Class II", "Automated Microbial Incubator", "ELISA Reader"])
        ),
        (
            "div-patologi", "LAB-PATOLOGI", "Lab Patologi & Kesehatan Ikan",
            "Pengembangan teknik & metode uji kesehatan ikan, pemeriksaan parasit, jamur, dan histopatologi jaringan komoditas perikanan budidaya.",
            "Dini Fajriyani, S.Pi, M.Pi", "19830109 200901 2 001", 35, 7,
            "/lab/lab-patologi-asli.jpg",
            json.dumps(["Digital Trinocular Microscope", "Automated Tissue Processor", "Microtome Rotary", "PCR Workstation"])
        ),
        (
            "div-standar", "BID-STANDAR", "Kelompok Jabatan Fungsional & Standar Mutu",
            "Koordinasi jabatan fungsional Inspektur Mutu Hasil Perikanan, uji profisiensi, bahan acuan standar, dan penerapan ISO/IEC 17025.",
            "Iswadi Idris, A.Md A.K, S.Si", "19790714 200912 1 001", 30, 8,
            "/lab/lab-standar-bahan-acuan.jpg",
            json.dumps(["Sistem Manajemen Mutu ISO 17025", "Homogenizer Bahan Acuan", "Kalibrasi Timbangan Analitik"])
        ),
        (
            "div-tu", "SUBBAG-TU", "Subbagian Tata Usaha & Dukman",
            "Pengelolaan administrasi kepegawaian, keuangan APBN, BMN, persuratan dinas, dukungan manajemen (Dukman), serta operasional TI & gedung balai.",
            "Zaenal Arifin A.Md", "19770422 200604 1 010", 100, 12,
            "/lab/subbag-umum-asli.jpg",
            json.dumps(["SIM-BUSPM Intranet", "Aplikasi SAKTI / e-Monev", "Arsip Digital Terpadu"])
        ),
    ]
    cur.executemany(
        """
        INSERT INTO divisions (id, code, name, description, head_name, head_nip, daily_capacity, total_personnel, image_url, key_instruments_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        divisions,
    )

    # 3. 43 Pegawai Asli + 2 Super Admin IT = 45 Akun
    # Format: (id, no_urut, nip_nik, username, name, category, role, job_title, division_id, division_name, avatar_url, verification_note)
    raw_employees = [
        # 2 Super Admin (IT / System Owner)
        ("emp-sa-1", 0, "-", "zaki.it", "Zaki Abdussalam", "NON_ASN", "SUPER_ADMIN", "Super Admin / System Owner (IT)", "div-tu", "Subbagian Tata Usaha & IT", "", "Super Admin IT"),
        ("emp-sa-2", 0, "-", "tim.it", "Tim IT Balai (Admin Teknis)", "NON_ASN", "SUPER_ADMIN", "Administrator Sistem & Database IT", "div-tu", "Subbagian Tata Usaha & IT", "", "Akun Dummy Tim IT"),

        # 43 Pegawai dari Tabel Resmi
        ("emp-1", 1, "19821231 200604 1 003", "ahmad.jauhari", "Ahmad Jauhari S.St.Pi, M.Sc", "ASN", "ADMIN_OPERASIONAL", "Kepala BUSPPMHKP Jakarta", "div-tu", "Pimpinan Balai", "/bagan/pejabat-ahmad-jauhari.jpg", "✓"),
        ("emp-2", 2, "19770422 200604 1 010", "zaenal.arifin", "Zaenal Arifin A.Md", "ASN", "USER", "Kepala Subbagian Tata Usaha", "div-tu", "Subbagian Tata Usaha", "/bagan/pejabat-zaenal-arifin.jpg", "✓"),
        ("emp-3", 3, "19830109 200901 2 001", "dini.fajriyani", "Dini Fajriyani, S.Pi, M.Pi", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Muda", "div-patologi", "Lab Patologi & Kesehatan Ikan", "/bagan/pejabat-dini-fajriyani.jpg", "✓"),
        ("emp-4", 4, "19850501 200604 1 002", "sigit.hendra", "Sigit Hendra Irawan Purnomo, S.Pi", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Muda", "div-kimia", "Lab Kimia & Residu Cemaran", "/bagan/pejabat-sigit-hendra.jpg", "✓"),
        ("emp-5", 5, "19840605 200912 2 004", "insariani", "drh. Insariani", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Muda", "div-patologi", "Lab Patologi & Kesehatan Ikan", "", "✓"),
        ("emp-6", 6, "19740426 200212 2 001", "leni.aprieni", "Leni Aprieni, S.P, M.Si", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Muda", "div-mikro", "Lab Mikrobiologi & Biomolekuler", "", "✓"),
        ("emp-7", 7, "19790623 200502 2 001", "sari.utami", "Sari Utami Hidayati, S.Pi", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Muda", "div-kimia", "Lab Kimia & Residu Cemaran", "", "✓"),
        ("emp-8", 8, "19800707 200212 2 001", "rizky.amalia", "Rizky Amalia Rahman, S.St.Pi", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Muda", "div-mikro", "Lab Mikrobiologi & Biomolekuler", "", "✓"),
        ("emp-9", 9, "19790714 200912 1 001", "iswadi.idris", "Iswadi Idris, A.Md A.K, S.Si", "ASN", "USER", "Asisten Inspektur Mutu Hasil Perikanan Penyelia", "div-standar", "Kelompok Jabatan Fungsional & Standar Mutu", "/bagan/pejabat-iswadi-idris.jpg", "✓"),
        ("emp-10", 10, "19831106 200604 2 003", "chusnul.chotimah", "Chusnul Chotimah", "ASN", "USER", "Asisten Inspektur Mutu Hasil Perikanan Mahir", "div-kimia", "Lab Kimia & Residu Cemaran", "", "✓"),
        ("emp-11", 11, "19890728 200901 2 001", "ardiani", "Ardiani, S.Si", "ASN", "USER", "Asisten Inspektur Mutu Hasil Perikanan Mahir", "div-mikro", "Lab Mikrobiologi & Biomolekuler", "", "✓"),
        ("emp-12", 12, "19850505 200912 1 001", "rino.masril", "Rino Masril, S.Si", "ASN", "USER", "Asisten Inspektur Mutu Hasil Perikanan Mahir", "div-kimia", "Lab Kimia & Residu Cemaran", "", "✓"),
        ("emp-13", 13, "19840222 201012 2 002", "khalasiawati", "Khalasiawati, A.Md, S.Ak.", "ASN", "USER", "Pranata Komputer Mahir", "div-tu", "Subbagian Tata Usaha", "", "✓"),
        ("emp-14", 14, "19831128 200910 2 001", "novie.lestarianti", "Novie Lestarianti Putri Rachman, S.A.P", "ASN", "USER", "Penelaah Teknis Kebijakan", "div-tu", "Subbagian Tata Usaha", "", "✓"),
        ("emp-15", 15, "19860820 200502 2 001", "latifah", "Latifah", "ASN", "USER", "Pranata Keuangan APBN Terampil", "div-tu", "Subbagian Tata Usaha", "", "✓"),
        ("emp-16", 16, "19860928 200910 1 001", "hadi.sopian", "Hadi Sopian", "ASN", "USER", "Pengadministrasi Perkantoran", "div-tu", "Subbagian Tata Usaha", "", "✓"),
        ("emp-17", 17, "19980313 202012 2 001", "medya.belita", "Medya Belita Alawiyah, A.Md", "ASN", "USER", "Asisten Inspektur Mutu Hasil Perikanan Terampil", "div-patologi", "Lab Patologi & Kesehatan Ikan", "", "✓"),
        ("emp-18", 18, "19960705 202012 1 002", "fajar.wicaksono", "Fajar Wicaksono, A.Md.Pi", "ASN", "USER", "Asisten Inspektur Mutu Hasil Perikanan Terampil", "div-mikro", "Lab Mikrobiologi & Biomolekuler", "", "✓"),
        ("emp-19", 19, "20000915 202506 2 001", "chikita.maharani", "Chikita Utama Maharani, S.Si", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Pertama", "div-standar", "Kelompok Jabatan Fungsional & Standar Mutu", "", "X"),
        ("emp-20", 20, "19960403 202506 1 001", "rizqi.wahyu", "Rizqi Wahyu Herdianto, S.pi", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Pertama", "div-standar", "Kelompok Jabatan Fungsional & Standar Mutu", "", "X"),
        ("emp-21", 21, "19920307 202421 2 001", "ade.ayu", "Ade Ayu Wulan Suci S.Si", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Pertama", "div-kimia", "Lab Kimia & Residu Cemaran", "", "✓"),
        ("emp-22", 22, "19860326 202421 1 005", "roni.firmansyah", "Roni Firmansyah, S.Kom", "ASN", "USER", "Pranata Komputer Ahli Pertama", "div-tu", "Subbagian Tata Usaha", "", "✓"),
        ("emp-23", 23, "19790502 202521 1 046", "rulli.williana", "Rulli Williana Mamudi, S.A.P", "ASN", "USER", "Penata Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "S1, Dukman (✓)"),
        ("emp-24", 24, "19950815 202521 2 050", "diah.ayu", "Diah Ayu Pratiwi, S.Si", "ASN", "USER", "Inspektur Mutu Hasil Perikanan Ahli Pertama", "div-kimia", "Lab Kimia & Residu Cemaran", "", "S1 Oktober, Penerapan (✓)"),
        ("emp-25", 25, "19920820 202521 1 055", "kurnia.hamdani", "Kurnia Hamdani, S.Pi", "ASN", "USER", "Penata Layanan Operasional", "div-patologi", "Lab Patologi & Kesehatan Ikan", "", "S1, Pengembangan (✓)"),
        ("emp-26", 26, "19780707 202521 2 023", "heppi.maryati", "Heppi Maryati, S.P", "ASN", "USER", "Penata Layanan Operasional", "div-standar", "Kelompok Jabatan Fungsional & Standar Mutu", "", "S1, Penerapan (✓)"),
        ("emp-27", 27, "19881221 202521 1 034", "prima.kunawan", "Prima Kunawan, S.St.Pi", "ASN", "USER", "Penata Layanan Operasional", "div-standar", "Kelompok Jabatan Fungsional & Standar Mutu", "", "S1, PPPK Penerapan (✓)"),
        ("emp-28", 28, "19830414 202521 2 049", "ria.avrillia", "Ria Avrillia, S.S.T.Ars", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "SMA, Dukman (✓)"),
        ("emp-29", 29, "19731101 202521 1 017", "engkus.kusnadi", "Engkus Kusnadi", "ASN", "USER", "Operator Layanan Operasional", "div-patologi", "Lab Patologi & Kesehatan Ikan", "", "SMA, Pengembangan (✓)"),
        ("emp-30", 30, "19821216 202521 1 029", "buyung.tanda", "Buyung Tanda", "ASN", "USER", "Pengelola Umum Operasional", "div-tu", "Subbagian Tata Usaha", "", "SD, Dukman"),
        ("emp-31", 31, "19730805 202521 1 045", "poni.sopian", "Poni Sopian", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "✓"),
        ("emp-32", 32, "19850525 202521 1 133", "wahyudi", "Wahyudi", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-33", 33, "19870311 202521 1 088", "argo.wibowo", "Argo Wibowo", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-34", 34, "19780415 202521 1 061", "tohirin", "Tohirin", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-35", 35, "19850710 202521 1 111", "sarudin", "Sarudin", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-36", 36, "19801003 202521 1 039", "erwin", "Erwin", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-37", 37, "19850620 202521 1 088", "danar.catur", "Danar Catur Prastowo", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-38", 38, "19920429 202521 1 049", "afriyan.suryana", "Afriyan Suryana", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-39", 39, "19830423 202521 1 054", "rizki.ardian", "Rizki Ardian", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-40", 40, "19841030 202521 1 057", "retno.aji", "Retno Aji Subekti", "ASN", "USER", "Operator Layanan Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-41", 41, "19831110 202521 1 085", "suryana", "Suryana", "ASN", "USER", "Pengelola Umum Operasional", "div-tu", "Subbagian Tata Usaha", "", "PPPK Paruh Waktu (✓)"),
        ("emp-42", 42, "-", "herman.putrawan", "Herman Putrawan", "NON_ASN", "USER", "(Belum Diisi)", "div-tu", "Subbagian Tata Usaha", "", "X"),
        ("emp-43", 43, "-", "syaifudin.abdul", "Syaifudin Abdul Rozak", "NON_ASN", "USER", "(Belum Diisi)", "div-tu", "Subbagian Tata Usaha", "", "X"),
    ]

    for emp_id, no_urut, nip, uname, name, cat, role, job, div_id, div_name, avatar, vnote in raw_employees:
        pw_hash, pw_salt = hash_password(DEFAULT_PASSWORD)
        email_addr = f"{uname}@kkp.go.id"
        cur.execute(
            """
            INSERT INTO employees (
                id, no_urut, nip_nik, nip_normalized, username, name, category, role,
                job_title, division_id, division_name, email, phone, status, avatar_url,
                verification_note, password_hash, password_salt, must_change_password,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                emp_id, no_urut, nip, normalize_nip(nip if nip != "-" else ""),
                uname, name, cat, role, job, div_id, div_name, email_addr,
                "-", "AKTIF", avatar, vnote, pw_hash, pw_salt, 1, ts, ts
            ),
        )

    # 4. Schedules
    schedules = [
        ("sch-1", "Rapat Evaluasi Kinerja & Penyerapan Anggaran Triwulan IV", "09 DES", "09:30", "Selasa, 09 Desember 2026 • 09:30 WIB", "Ruang Rapat Utama Lt. 2", "RAPAT", "Zaenal Arifin A.Md", "emp-2", ts),
        ("sch-2", "Kalibrasi Berkala LC-MS/MS & GC-MS/MS Lab Kimia", "11 DES", "13:00", "Kamis, 11 Desember 2026 • 13:00 WIB", "Lab Kimia & Residu Cemaran", "UJI_LAB", "Sigit Hendra Irawan Purnomo, S.Pi", "emp-4", ts),
        ("sch-3", "Audit Internal Sistem Manajemen Mutu ISO/IEC 17025:2017", "15 DES", "08:30", "Senin, 15 Desember 2026 • 08:30 WIB", "Aula BUSPPMHKP Jakarta", "AUDIT_ISO", "Iswadi Idris, A.Md A.K, S.Si", "emp-9", ts),
        ("sch-4", "Pengarahan Pimpinan & Evaluasi Layanan Uji Profisiensi", "18 DES", "10:00", "Kamis, 18 Desember 2026 • 10:00 WIB", "Aula Utama Cipayung", "TOWN_HALL", "Ahmad Jauhari S.St.Pi, M.Sc", "emp-1", ts),
    ]
    cur.executemany(
        "INSERT INTO schedules (id, title, date_str, time_str, full_date_time, location, category, organizer, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        schedules,
    )

    # 5. Projects
    projects = [
        (
            "proj-1", "Portal Intranet SIM-BUSPM Terpadu & Database Pegawai", 75, "BERJALAN",
            "Zaki Abdussalam & Roni Firmansyah, S.Kom", "31 Desember 2026",
            json.dumps([
                {"id": "t-1", "text": "Integrasi 43 Data Pegawai & Pengaturan 3 Role (Super Admin, Admin Ops, User)", "completed": True, "issue": ""},
                {"id": "t-2", "text": "Migrasi penyimpanan ke Database SQLite & Upload Lampiran 10 MB", "completed": True, "issue": ""},
                {"id": "t-3", "text": "Sosialisasi Mode Ramah Baca untuk Pegawai Senior Balai", "completed": False, "issue": "Jadwal sosialisasi minggu depan"}
            ]),
            "emp-sa-1", ts
        ),
        (
            "proj-2", "Uji Profisiensi Nasional Residu Antibiotik & Logam Berat 2026", 60, "BERJALAN",
            "Sigit Hendra Irawan Purnomo, S.Pi", "20 Desember 2026",
            json.dumps([
                {"id": "t-4", "text": "Preparasi sampel homogenisasi bahan acuan ikan patin", "completed": True, "issue": ""},
                {"id": "t-5", "text": "Distribusi paket sampel ke 24 UPT laboratorium peserta", "completed": False, "issue": "Menunggu konfirmasi ekspedisi berpendingin"}
            ]),
            "emp-4", ts
        ),
    ]
    cur.executemany(
        "INSERT INTO projects (id, title, progress_percent, status, leader, deadline, tasks_json, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        projects,
    )

    # 6. Notes
    notes = [
        (
            "note-1",
            "Notulensi Rapat Persiapan Database & Akun SIM-BUSPM",
            "Seluruh pegawai balai (43 orang) telah didaftarkan ke portal SIM-BUSPM. Password awal menggunakan password default dan dimohon agar masing-masing pegawai segera mengganti password di menu Akun Saya.",
            "NOTULENSI", "Ahmad Jauhari S.St.Pi, M.Sc", "emp-1", "07 Des 2026"
        ),
        (
            "note-2",
            "Catatan Teknis Pemeliharaan Kolom HPLC Lab Kimia",
            "Pembilasan kolom C18 wajib dilakukan dengan fase gerak metanol:air (50:50) selama 30 menit setelah pengujian sampel histamin selesai.",
            "TEKNIS_LAB", "Sigit Hendra Irawan Purnomo, S.Pi", "emp-4", "05 Des 2026"
        ),
    ]
    cur.executemany(
        "INSERT INTO notes (id, title, content, category, author, author_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        notes,
    )

    # 7. Documents
    documents = [
        ("doc-1", "SOP-LAB-001", "Prosedur Tetap Pengujian Residu Chloramphenicol (LC-MS/MS)", "SOP_LAB", "PDF", "1.4 MB", "01 Des 2026", "", "", "emp-4"),
        ("doc-2", "ISO-17025-PM", "Panduan Mutu Laboratorium Penguji BUSPPMHKP Jakarta", "ISO_17025", "PDF", "2.1 MB", "28 Nov 2026", "", "", "emp-9"),
        ("doc-3", "SK-ORG-2026", "SK Pembentukan Tim Kerja & Pengelola Mutu Tahun 2026", "SK_STRUKTURAL", "PDF", "840 KB", "15 Nov 2026", "", "", "emp-1"),
        ("doc-4", "PNBP-KKP-2026", "Tarif Layanan Pengujian Mutu Hasil Perikanan (PP PNBP)", "REGULASI_PNBP", "XLSX", "520 KB", "10 Nov 2026", "", "", "emp-15"),
    ]
    cur.executemany(
        "INSERT INTO documents (id, code, title, category, format, file_size, uploaded_at, download_url, attachment_id, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        documents,
    )

    # 8. Announcements
    announcements = [
        (
            "ann-1",
            "Pembaruan Akun Pegawai & Keamanan Portal SIM-BUSPM",
            "Seluruh 43 pegawai BUSPPMHKP Jakarta kini dapat masuk ke portal menggunakan NIP atau Username masing-masing. Demi keamanan, segera ganti password default Anda melalui menu Profil / Ubah Password di pojok kanan atas.",
            "07 Des 2026", "SANGAT_PENTING", "Ahmad Jauhari S.St.Pi, M.Sc"
        ),
        (
            "ann-2",
            "Fitur Mode Ramah Baca (Teks Besar) & Lampiran File 10 MB",
            "Portal kini mendukung Mode Teks Besar di bar navigasi atas agar lebih nyaman dibaca, serta mendukung unggah lampiran hingga 10 MB di menu Chat, Project, Catatan, dan Docs.",
            "07 Des 2026", "INTERNAL", "Tim IT Balai"
        ),
    ]
    cur.executemany(
        "INSERT INTO announcements (id, title, summary, published_at, priority, publisher) VALUES (?, ?, ?, ?, ?, ?)",
        announcements,
    )

    # 9. Initial Chat Messages
    chats = [
        ("msg-1", "CHANNEL", "umum", "emp-1", "Ahmad Jauhari S.St.Pi, M.Sc", "/bagan/pejabat-ahmad-jauhari.jpg", "ASN",
         "Selamat pagi Bapak/Ibu seluruh pegawai BUSPPMHKP Jakarta. Silakan cek data masing-masing di menu Pegawai dan segera ubah password akun Anda.", "08:30", "", ts),
        ("msg-2", "CHANNEL", "umum", "emp-2", "Zaenal Arifin A.Md", "/bagan/pejabat-zaenal-arifin.jpg", "ASN",
         "Siap Pak Kepala. Untuk rekan-rekan Subbag TU dan PPPK, jika ada lampiran berkas bisa langsung diunggah di sini (maksimal 10 MB).", "08:42", "", ts),
        ("msg-3", "CHANNEL", "kimia", "emp-4", "Sigit Hendra Irawan Purnomo, S.Pi", "/bagan/pejabat-sigit-hendra.jpg", "ASN",
         "Tim Lab Kimia, jadwal kalibrasi LC-MS/MS hari Kamis pukul 13:00 WIB ya.", "09:05", "", ts),
    ]
    cur.executemany(
        """
        INSERT INTO chat_messages (id, chat_type, room_id, sender_id, sender_name, sender_avatar, sender_category, text, timestamp, attachment_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        chats,
    )

    # 10. Initial Audit Log
    cur.execute(
        """
        INSERT INTO audit_logs (id, timestamp, iso_date, event_type, actor_name, actor_role, actor_nip, details, severity, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        ("log-init-1", now_id_str(), ts, "SYSTEM_INIT", "System Installer", "SUPER_ADMIN", "-",
         "Inisialisasi Database SQLite SIM-BUSPM dengan 45 akun (2 Super Admin, 1 Admin Operasional, 42 User).", "INFO", "127.0.0.1"),
    )

    conn.commit()
