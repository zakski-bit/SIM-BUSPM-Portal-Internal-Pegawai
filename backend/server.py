import os
import json
import uuid
import shutil
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional
from datetime import datetime

from fastapi import FastAPI, Request, Response, HTTPException, Depends, UploadFile, File, Form
from fastapi.responses import JSONResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from db import DB_PATH, DEFAULT_PASSWORD, get_connection, init_db, now_iso, now_id_str
from security import (
    ALLOWED_EXTENSIONS,
    IMAGE_EXTENSIONS,
    MAX_UPLOAD_BYTES,
    SAFE_MIME_MAP,
    UPLOADS_DIR,
    check_rate_limit,
    clear_login_failures,
    create_session_token,
    hash_password,
    normalize_nip,
    register_login_failure,
    sanitize_filename,
    sanitize_text,
    verify_password,
    verify_session_token,
)

init_db()

ALLOWED_EMPLOYEE_CATEGORIES = {"ASN", "NON_ASN", "MAGANG"}

app = FastAPI(title="SIM-BUSPM API", version="2.0.0", docs_url=None, redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:8000", "http://127.0.0.1:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def row_to_employee(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "noUrut": row["no_urut"] or 0,
        "nipNik": row["nip_nik"] or "-",
        "username": row["username"],
        "name": row["name"],
        "category": row["category"],
        "role": row["role"],
        "jobTitle": row["job_title"],
        "divisionId": row["division_id"],
        "divisionName": row["division_name"],
        "email": row["email"],
        "phone": row["phone"],
        "status": row["status"],
        "avatarUrl": row["avatar_url"] or "",
        "verificationNote": row["verification_note"] or "",
        "mustChangePassword": bool(row["must_change_password"]),
    }

def row_to_attachment(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "module": row["module"],
        "entityId": row["entity_id"],
        "originalName": row["original_name"],
        "mimeType": row["mime_type"],
        "sizeBytes": row["size_bytes"],
        "uploadedBy": row["uploaded_by"],
        "createdAt": row["created_at"],
        "url": f"/api/files/{row['id']}",
    }

def log_audit(
    conn: sqlite3.Connection,
    event_type: str,
    actor_name: str,
    actor_role: str,
    actor_nip: str,
    details: str,
    severity: str = "INFO",
    ip_address: str = "",
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs (id, timestamp, iso_date, event_type, actor_name, actor_role, actor_nip, details, severity, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            f"log-{uuid.uuid4().hex[:10]}",
            now_id_str(),
            now_iso(),
            event_type,
            sanitize_text(actor_name, 120),
            sanitize_text(actor_role, 40),
            sanitize_text(actor_nip, 40),
            sanitize_text(details, 500),
            severity,
            ip_address,
        ),
    )
    conn.commit()

def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

def get_current_user(request: Request) -> Dict[str, Any]:
    token = request.cookies.get("buspm_session")
    if not token:
        auth_header = request.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Sesi tidak ditemukan. Silakan login kembali.")
    payload = verify_session_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Sesi telah berakhir. Silakan login kembali.")

    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM employees WHERE id = ?", (payload["uid"],)).fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Akun tidak ditemukan.")
        return row_to_employee(row)
    finally:
        conn.close()

def require_roles(allowed_roles: List[str]):
    def checker(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if user["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail="Anda tidak memiliki hak akses untuk fitur ini.")
        return user
    return checker

# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    identifier: str
    password: str

class ChangePasswordRequest(BaseModel):
    currentPassword: str
    newPassword: str

class ProfileUpdateRequest(BaseModel):
    email: Optional[str] = None
    phone: Optional[str] = None
    status: Optional[str] = None

class EmployeeCreateRequest(BaseModel):
    nipNik: str = "-"
    username: str
    name: str
    category: str = "ASN"
    role: str = "USER"
    jobTitle: str = ""
    divisionId: str = "div-tu"
    divisionName: str = "Subbagian Tata Usaha"
    email: str = ""
    phone: str = "-"
    status: str = "AKTIF"
    verificationNote: str = "✓"

class EmployeeUpdateRequest(BaseModel):
    nipNik: Optional[str] = None
    username: Optional[str] = None
    name: Optional[str] = None
    category: Optional[str] = None
    role: Optional[str] = None
    jobTitle: Optional[str] = None
    divisionId: Optional[str] = None
    divisionName: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    status: Optional[str] = None
    verificationNote: Optional[str] = None

class ScheduleCreateRequest(BaseModel):
    title: str
    dateStr: str
    timeStr: str
    fullDateTime: str
    location: str
    category: str
    organizer: str

class ProjectCreateRequest(BaseModel):
    title: str
    leader: str
    deadline: str
    status: str = "BERJALAN"
    tasks: List[Dict[str, Any]] = []
    attachmentIds: List[str] = []

class ProjectUpdateRequest(BaseModel):
    title: Optional[str] = None
    progressPercent: Optional[int] = None
    status: Optional[str] = None
    leader: Optional[str] = None
    deadline: Optional[str] = None
    tasks: Optional[List[Dict[str, Any]]] = None

class NoteCreateRequest(BaseModel):
    title: str
    content: str
    category: str = "TEKNIS_LAB"
    attachmentIds: List[str] = []

class NoteUpdateRequest(BaseModel):
    title: str
    content: str
    category: str

class DocumentCreateRequest(BaseModel):
    code: str
    title: str
    category: str
    format: str = "PDF"
    fileSize: str = "1.0 MB"
    attachmentId: str = ""

class AnnouncementCreateRequest(BaseModel):
    title: str
    summary: str
    priority: str = "UMUM"

class ChatSendRequest(BaseModel):
    chatType: str  # 'CHANNEL' | 'DIRECT'
    roomId: str    # channelId or recipientId
    text: str = ""
    attachmentId: str = ""

# ---------------------------------------------------------------------------
# Auth Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/auth/login")
def api_login(body: LoginRequest, request: Request, response: Response):
    ip = get_client_ip(request)
    ident = sanitize_text(body.identifier, 80)
    ident_lower = ident.lower()
    ident_nip = normalize_nip(ident)
    rate_key = f"{ip}:{ident_lower}"

    remaining = check_rate_limit(rate_key)
    if remaining > 0:
        raise HTTPException(
            status_code=429,
            detail=f"Terlalu banyak percobaan gagal. Silakan tunggu {remaining} detik."
        )

    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT * FROM employees
            WHERE LOWER(username) = ?
               OR (nip_normalized != '' AND nip_normalized = ?)
            LIMIT 1
            """,
            (ident_lower, ident_nip),
        ).fetchone()

        if not row or not verify_password(body.password, row["password_hash"], row["password_salt"]):
            lock_secs = register_login_failure(rate_key)
            if lock_secs > 0:
                log_audit(conn, "RATE_LIMITED", ident, "ANONYMOUS", ident,
                          f"Rate limit aktif {lock_secs}s akibat 5x gagal login.", "CRITICAL", ip)
                raise HTTPException(status_code=429, detail=f"Terlalu banyak percobaan gagal. Akses dikunci {lock_secs} detik.")
            log_audit(conn, "LOGIN_FAILED", ident, "ANONYMOUS", ident,
                      f"Gagal login untuk kredensial: {ident}", "WARNING", ip)
            raise HTTPException(status_code=401, detail="NIP/Username atau password yang Anda masukkan salah.")

        clear_login_failures(rate_key)
        emp = row_to_employee(row)
        token = create_session_token(emp["id"], emp["role"])

        log_audit(conn, "LOGIN_SUCCESS", emp["name"], emp["role"], emp["nipNik"] or emp["username"],
                  f"Login berhasil ({emp['username']}).", "INFO", ip)

        response.set_cookie(
            key="buspm_session",
            value=token,
            httponly=True,
            samesite="lax",
            max_age=86400 * 7,
            path="/",
        )
        return {"user": emp}
    finally:
        conn.close()

@app.post("/api/auth/logout")
def api_logout(request: Request, response: Response):
    token = request.cookies.get("buspm_session")
    if token:
        payload = verify_session_token(token)
        if payload:
            conn = get_connection()
            try:
                row = conn.execute("SELECT * FROM employees WHERE id = ?", (payload["uid"],)).fetchone()
                if row:
                    log_audit(conn, "LOGOUT", row["name"], row["role"], row["nip_nik"] or row["username"],
                              f"Pengguna {row['name']} keluar dari sistem.", "INFO", get_client_ip(request))
            finally:
                conn.close()
    response.delete_cookie("buspm_session", path="/")
    return {"ok": True}

@app.get("/api/auth/me")
def api_me(user: Dict[str, Any] = Depends(get_current_user)):
    return {"user": user}

@app.post("/api/auth/change-password")
def api_change_password(body: ChangePasswordRequest, request: Request, user: Dict[str, Any] = Depends(get_current_user)):
    if len(body.newPassword) < 6:
        raise HTTPException(status_code=400, detail="Password baru minimal 6 karakter.")
    if len(body.newPassword) > 128:
        raise HTTPException(status_code=400, detail="Password terlalu panjang.")

    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM employees WHERE id = ?", (user["id"],)).fetchone()
        if not row or not verify_password(body.currentPassword, row["password_hash"], row["password_salt"]):
            raise HTTPException(status_code=400, detail="Password saat ini tidak sesuai.")

        new_hash, new_salt = hash_password(body.newPassword)
        conn.execute(
            "UPDATE employees SET password_hash = ?, password_salt = ?, must_change_password = 0, updated_at = ? WHERE id = ?",
            (new_hash, new_salt, now_iso(), user["id"]),
        )
        log_audit(conn, "PASSWORD_CHANGE", user["name"], user["role"], user["nipNik"] or user["username"],
                  "Pengguna mengubah password akun sendiri.", "INFO", get_client_ip(request))
        conn.commit()
        return {"ok": True, "message": "Password berhasil diperbarui."}
    finally:
        conn.close()

@app.put("/api/auth/profile")
def api_update_profile(body: ProfileUpdateRequest, user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        allowed_status = {"AKTIF", "CUTI", "DINAS_LUAR", "IZIN"}
        new_status = body.status if body.status in allowed_status else user["status"]
        new_email = sanitize_text(body.email, 120) if body.email is not None else user["email"]
        new_phone = sanitize_text(body.phone, 40) if body.phone is not None else user["phone"]
        conn.execute(
            "UPDATE employees SET email = ?, phone = ?, status = ?, updated_at = ? WHERE id = ?",
            (new_email, new_phone, new_status, now_iso(), user["id"]),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM employees WHERE id = ?", (user["id"],)).fetchone()
        return {"user": row_to_employee(row)}
    finally:
        conn.close()

# ---------------------------------------------------------------------------
# Bootstrap Data
# ---------------------------------------------------------------------------

def load_attachments_map(conn: sqlite3.Connection, module: str) -> Dict[str, List[Dict[str, Any]]]:
    rows = conn.execute("SELECT * FROM attachments WHERE module = ? ORDER BY created_at ASC", (module,)).fetchall()
    result: Dict[str, List[Dict[str, Any]]] = {}
    for r in rows:
        result.setdefault(r["entity_id"], []).append(row_to_attachment(r))
    return result

@app.get("/api/bootstrap")
def api_bootstrap(user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        employees = [
            row_to_employee(r)
            for r in conn.execute("SELECT * FROM employees ORDER BY CASE WHEN no_urut = 0 THEN 999 ELSE no_urut END, name ASC").fetchall()
        ]
        divisions = [
            {
                "id": r["id"],
                "code": r["code"],
                "name": r["name"],
                "description": r["description"],
                "headName": r["head_name"],
                "headNip": r["head_nip"],
                "dailyCapacity": r["daily_capacity"],
                "totalPersonnel": r["total_personnel"],
                "imageUrl": r["image_url"],
                "keyInstruments": json.loads(r["key_instruments_json"] or "[]"),
            }
            for r in conn.execute("SELECT * FROM divisions").fetchall()
        ]
        schedules = [
            {
                "id": r["id"],
                "title": r["title"],
                "dateStr": r["date_str"],
                "timeStr": r["time_str"],
                "fullDateTime": r["full_date_time"],
                "location": r["location"],
                "category": r["category"],
                "organizer": r["organizer"],
            }
            for r in conn.execute("SELECT * FROM schedules ORDER BY created_at DESC").fetchall()
        ]
        proj_atts = load_attachments_map(conn, "project")
        projects = [
            {
                "id": r["id"],
                "title": r["title"],
                "progressPercent": r["progress_percent"],
                "status": r["status"],
                "leader": r["leader"],
                "deadline": r["deadline"],
                "tasks": json.loads(r["tasks_json"] or "[]"),
                "attachments": proj_atts.get(r["id"], []),
            }
            for r in conn.execute("SELECT * FROM projects ORDER BY created_at DESC").fetchall()
        ]
        note_atts = load_attachments_map(conn, "catatan")
        notes = [
            {
                "id": r["id"],
                "title": r["title"],
                "content": r["content"],
                "category": r["category"],
                "author": r["author"],
                "authorId": r["author_id"],
                "updatedAt": r["updated_at"],
                "attachments": note_atts.get(r["id"], []),
            }
            for r in conn.execute("SELECT * FROM notes ORDER BY rowid DESC").fetchall()
        ]
        doc_atts_by_id = {
            r["id"]: row_to_attachment(r)
            for r in conn.execute("SELECT * FROM attachments WHERE module = 'docs'").fetchall()
        }
        documents = [
            {
                "id": r["id"],
                "code": r["code"],
                "title": r["title"],
                "category": r["category"],
                "format": r["format"],
                "fileSize": r["file_size"],
                "uploadedAt": r["uploaded_at"],
                "downloadUrl": f"/api/files/{r['attachment_id']}" if r["attachment_id"] else "",
                "attachmentId": r["attachment_id"] or "",
                "attachment": doc_atts_by_id.get(r["attachment_id"]) if r["attachment_id"] else None,
            }
            for r in conn.execute("SELECT * FROM documents ORDER BY rowid DESC").fetchall()
        ]
        announcements = [
            {
                "id": r["id"],
                "title": r["title"],
                "summary": r["summary"],
                "publishedAt": r["published_at"],
                "priority": r["priority"],
                "publisher": r["publisher"],
            }
            for r in conn.execute("SELECT * FROM announcements ORDER BY rowid DESC").fetchall()
        ]

        chat_atts_by_id = {
            r["id"]: row_to_attachment(r)
            for r in conn.execute("SELECT * FROM attachments WHERE module = 'chat'").fetchall()
        }
        channel_messages: Dict[str, List[Dict[str, Any]]] = {}
        direct_messages: Dict[str, List[Dict[str, Any]]] = {}
        for r in conn.execute("SELECT * FROM chat_messages ORDER BY created_at ASC").fetchall():
            msg = {
                "id": r["id"],
                "senderId": r["sender_id"],
                "senderName": r["sender_name"],
                "senderAvatar": r["sender_avatar"],
                "senderCategory": r["sender_category"],
                "text": r["text"],
                "timestamp": r["timestamp"],
                "isSelf": r["sender_id"] == user["id"],
                "attachment": chat_atts_by_id.get(r["attachment_id"]) if r["attachment_id"] else None,
            }
            if r["chat_type"] == "CHANNEL":
                channel_messages.setdefault(r["room_id"], []).append(msg)
            else:
                parts = r["room_id"].split("__")
                if user["id"] in parts:
                    other_id = parts[1] if parts[0] == user["id"] else parts[0]
                    direct_messages.setdefault(other_id, []).append(msg)

        settings_rows = conn.execute("SELECT key, value FROM system_settings").fetchall()
        settings = {r["key"]: r["value"] for r in settings_rows}

        return {
            "employees": employees,
            "divisions": divisions,
            "schedules": schedules,
            "projects": projects,
            "notes": notes,
            "documents": documents,
            "announcements": announcements,
            "channelMessages": channel_messages,
            "directMessages": direct_messages,
            "settings": settings,
        }
    finally:
        conn.close()

# ---------------------------------------------------------------------------
# Employee Management (SUPER_ADMIN & ADMIN_OPERASIONAL)
# ---------------------------------------------------------------------------

@app.post("/api/employees")
def api_create_employee(
    body: EmployeeCreateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    uname = sanitize_text(body.username, 60).lower().replace(" ", ".")
    name = sanitize_text(body.name, 140)
    if not uname or not name:
        raise HTTPException(status_code=400, detail="Username dan nama lengkap wajib diisi.")

    category = body.category if body.category in ALLOWED_EMPLOYEE_CATEGORIES else "ASN"
    requested_role = body.role if body.role in {"SUPER_ADMIN", "ADMIN_OPERASIONAL", "USER"} else "USER"
    if user["role"] != "SUPER_ADMIN" and requested_role != "USER":
        raise HTTPException(status_code=403, detail="Hanya Super Admin yang dapat membuat akun level Admin.")
    if category == "MAGANG":
        requested_role = "USER"

    nip = sanitize_text(body.nipNik, 40) or "-"
    nip_norm = normalize_nip(nip if nip != "-" else "")

    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM employees WHERE LOWER(username) = ?", (uname,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail=f"Username '{uname}' sudah digunakan.")

        max_no = conn.execute("SELECT COALESCE(MAX(no_urut), 0) FROM employees").fetchone()[0]
        new_id = f"emp-{uuid.uuid4().hex[:8]}"
        pw_hash, pw_salt = hash_password(DEFAULT_PASSWORD)
        ts = now_iso()

        conn.execute(
            """
            INSERT INTO employees (
                id, no_urut, nip_nik, nip_normalized, username, name, category, role,
                job_title, division_id, division_name, email, phone, status, avatar_url,
                verification_note, password_hash, password_salt, must_change_password,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_id, max_no + 1, nip, nip_norm, uname, name,
                category,
                requested_role,
                sanitize_text(body.jobTitle, 140),
                sanitize_text(body.divisionId, 40),
                sanitize_text(body.divisionName, 120),
                sanitize_text(body.email, 120) or f"{uname}@kkp.go.id",
                sanitize_text(body.phone, 40) or "-",
                body.status if body.status in {"AKTIF", "CUTI", "DINAS_LUAR", "IZIN"} else "AKTIF",
                "",
                sanitize_text(body.verificationNote, 120),
                pw_hash, pw_salt, 1, ts, ts,
            ),
        )
        log_audit(conn, "DATA_CREATE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menambahkan pegawai baru: {name} (@{uname}, role: {requested_role})", "WARNING", get_client_ip(request))
        conn.commit()
        row = conn.execute("SELECT * FROM employees WHERE id = ?", (new_id,)).fetchone()
        return {"employee": row_to_employee(row)}
    finally:
        conn.close()

@app.put("/api/employees/{emp_id}")
def api_update_employee(
    emp_id: str,
    body: EmployeeUpdateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    conn = get_connection()
    try:
        target = conn.execute("SELECT * FROM employees WHERE id = ?", (emp_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan.")

        if user["role"] != "SUPER_ADMIN" and target["role"] == "SUPER_ADMIN":
            raise HTTPException(status_code=403, detail="Admin Operasional tidak dapat mengubah akun Super Admin.")

        new_role = target["role"]
        if body.role in {"SUPER_ADMIN", "ADMIN_OPERASIONAL", "USER"}:
            if user["role"] != "SUPER_ADMIN" and body.role != target["role"]:
                raise HTTPException(status_code=403, detail="Hanya Super Admin yang dapat mengubah role akun.")
            new_role = body.role

        new_category = body.category if body.category in ALLOWED_EMPLOYEE_CATEGORIES else target["category"]
        if new_category == "MAGANG":
            new_role = "USER"

        new_nip = sanitize_text(body.nipNik, 40) if body.nipNik is not None else target["nip_nik"]
        new_nip_norm = normalize_nip(new_nip if new_nip != "-" else "")
        new_uname = sanitize_text(body.username, 60).lower().replace(" ", ".") if body.username is not None else target["username"]

        if new_uname != target["username"]:
            dup = conn.execute("SELECT id FROM employees WHERE LOWER(username) = ? AND id != ?", (new_uname, emp_id)).fetchone()
            if dup:
                raise HTTPException(status_code=409, detail=f"Username '{new_uname}' sudah dipakai.")

        conn.execute(
            """
            UPDATE employees SET
                nip_nik = ?, nip_normalized = ?, username = ?, name = ?, category = ?, role = ?,
                job_title = ?, division_id = ?, division_name = ?, email = ?, phone = ?,
                status = ?, verification_note = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                new_nip or "-",
                new_nip_norm,
                new_uname,
                sanitize_text(body.name, 140) if body.name is not None else target["name"],
                new_category,
                new_role,
                sanitize_text(body.jobTitle, 140) if body.jobTitle is not None else target["job_title"],
                sanitize_text(body.divisionId, 40) if body.divisionId is not None else target["division_id"],
                sanitize_text(body.divisionName, 120) if body.divisionName is not None else target["division_name"],
                sanitize_text(body.email, 120) if body.email is not None else target["email"],
                sanitize_text(body.phone, 40) if body.phone is not None else target["phone"],
                body.status if body.status in {"AKTIF", "CUTI", "DINAS_LUAR", "IZIN"} else target["status"],
                sanitize_text(body.verificationNote, 120) if body.verificationNote is not None else target["verification_note"],
                now_iso(),
                emp_id,
            ),
        )
        log_audit(conn, "DATA_UPDATE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Memperbarui data pegawai: {target['name']} (@{new_uname})", "INFO", get_client_ip(request))
        conn.commit()
        updated = conn.execute("SELECT * FROM employees WHERE id = ?", (emp_id,)).fetchone()
        return {"employee": row_to_employee(updated)}
    finally:
        conn.close()

@app.delete("/api/employees/{emp_id}")
def api_delete_employee(
    emp_id: str,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    if emp_id == user["id"]:
        raise HTTPException(status_code=400, detail="Anda tidak dapat menghapus akun Anda sendiri.")
    conn = get_connection()
    try:
        target = conn.execute("SELECT * FROM employees WHERE id = ?", (emp_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan.")
        if target["role"] == "SUPER_ADMIN" and user["role"] != "SUPER_ADMIN":
            raise HTTPException(status_code=403, detail="Admin Operasional tidak dapat menghapus akun Super Admin.")

        conn.execute("DELETE FROM employees WHERE id = ?", (emp_id,))
        log_audit(conn, "DATA_DELETE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menghapus pegawai: {target['name']} (@{target['username']})", "WARNING", get_client_ip(request))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

@app.post("/api/employees/{emp_id}/reset-password")
def api_reset_employee_password(
    emp_id: str,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    conn = get_connection()
    try:
        target = conn.execute("SELECT * FROM employees WHERE id = ?", (emp_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan.")
        if target["role"] == "SUPER_ADMIN" and user["role"] != "SUPER_ADMIN":
            raise HTTPException(status_code=403, detail="Tidak diizinkan mereset password Super Admin.")

        pw_hash, pw_salt = hash_password(DEFAULT_PASSWORD)
        conn.execute(
            "UPDATE employees SET password_hash = ?, password_salt = ?, must_change_password = 1, updated_at = ? WHERE id = ?",
            (pw_hash, pw_salt, now_iso(), emp_id),
        )
        log_audit(conn, "PASSWORD_RESET", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Mereset password ke default untuk: {target['name']}", "WARNING", get_client_ip(request))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

# ---------------------------------------------------------------------------
# File Upload & Secure Download (Max 10 MB)
# ---------------------------------------------------------------------------

@app.post("/api/upload")
async def api_upload_file(
    file: UploadFile = File(...),
    module: str = Form(...),
    entity_id: str = Form(""),
    user: Dict[str, Any] = Depends(get_current_user),
):
    if module not in {"chat", "project", "catatan", "docs"}:
        raise HTTPException(status_code=400, detail="Modul upload tidak valid.")

    orig_name = sanitize_filename(file.filename or "lampiran")
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Format file '{ext or 'tanpa ekstensi'}' tidak diizinkan. Gunakan PDF, Office, gambar (PNG/JPG), TXT, CSV, atau ZIP."
        )

    # Read in chunks and enforce strict 10 MB limit
    chunks: List[bytes] = []
    total_size = 0
    while True:
        chunk = await file.read(1024 * 256)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Ukuran file melebihi batas maksimal 10 MB."
            )
        chunks.append(chunk)

    if total_size == 0:
        raise HTTPException(status_code=400, detail="File kosong tidak dapat diunggah.")

    att_id = f"att-{uuid.uuid4().hex[:12]}"
    stored_name = f"{att_id}{ext}"
    dest_path = UPLOADS_DIR / stored_name
    dest_path.write_bytes(b"".join(chunks))

    safe_mime = SAFE_MIME_MAP.get(ext, "application/octet-stream")
    ts = now_iso()

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO attachments (id, module, entity_id, original_name, stored_name, mime_type, size_bytes, uploaded_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (att_id, module, sanitize_text(entity_id, 80), orig_name, stored_name, safe_mime, total_size, user["id"], ts),
        )
        log_audit(conn, "FILE_UPLOAD", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Mengunggah file '{orig_name}' ({round(total_size / 1024, 1)} KB) di modul {module}.", "INFO")
        conn.commit()
        row = conn.execute("SELECT * FROM attachments WHERE id = ?", (att_id,)).fetchone()
        return {"attachment": row_to_attachment(row)}
    finally:
        conn.close()

@app.get("/api/files/{att_id}")
def api_download_file(att_id: str, user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM attachments WHERE id = ?", (att_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="File tidak ditemukan.")
        file_path = (UPLOADS_DIR / row["stored_name"]).resolve()
        if not str(file_path).startswith(str(UPLOADS_DIR.resolve())) or not file_path.exists():
            raise HTTPException(status_code=404, detail="Berkas fisik tidak ditemukan di penyimpanan.")

        ext = file_path.suffix.lower()
        disposition = "inline" if ext in IMAGE_EXTENSIONS else "attachment"
        return FileResponse(
            path=str(file_path),
            media_type=row["mime_type"],
            filename=row["original_name"],
            headers={
                "Content-Disposition": f'{disposition}; filename="{row["original_name"]}"',
                "X-Content-Type-Options": "nosniff",
            },
        )
    finally:
        conn.close()

# ---------------------------------------------------------------------------
# Schedules, Projects, Notes, Documents, Announcements, Chat
# ---------------------------------------------------------------------------

@app.post("/api/schedules")
def api_add_schedule(body: ScheduleCreateRequest, request: Request, user: Dict[str, Any] = Depends(get_current_user)):
    sch_id = f"sch-{uuid.uuid4().hex[:8]}"
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO schedules (id, title, date_str, time_str, full_date_time, location, category, organizer, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (sch_id, sanitize_text(body.title, 200), sanitize_text(body.dateStr, 20), sanitize_text(body.timeStr, 20),
             sanitize_text(body.fullDateTime, 120), sanitize_text(body.location, 120), sanitize_text(body.category, 40),
             sanitize_text(body.organizer, 120), user["id"], now_iso()),
        )
        log_audit(conn, "DATA_CREATE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menambahkan agenda: {body.title}", "INFO", get_client_ip(request))
        conn.commit()
        return {"schedule": {"id": sch_id, **body.model_dump()}}
    finally:
        conn.close()

@app.delete("/api/schedules/{sch_id}")
def api_delete_schedule(sch_id: str, request: Request, user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM schedules WHERE id = ?", (sch_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Agenda tidak ditemukan.")
        conn.execute("DELETE FROM schedules WHERE id = ?", (sch_id,))
        log_audit(conn, "DATA_DELETE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menghapus agenda: {row['title']}", "INFO", get_client_ip(request))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

@app.post("/api/projects")
def api_add_project(body: ProjectCreateRequest, request: Request, user: Dict[str, Any] = Depends(get_current_user)):
    proj_id = f"proj-{uuid.uuid4().hex[:8]}"
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO projects (id, title, progress_percent, status, leader, deadline, tasks_json, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (proj_id, sanitize_text(body.title, 200), 0, body.status, sanitize_text(body.leader, 120),
             sanitize_text(body.deadline, 80), json.dumps(body.tasks), user["id"], now_iso()),
        )
        for att_id in body.attachmentIds:
            conn.execute("UPDATE attachments SET entity_id = ? WHERE id = ? AND module = 'project'", (proj_id, att_id))
        log_audit(conn, "DATA_CREATE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Membuat proyek: {body.title}", "INFO", get_client_ip(request))
        conn.commit()
        atts = [row_to_attachment(r) for r in conn.execute("SELECT * FROM attachments WHERE module = 'project' AND entity_id = ?", (proj_id,)).fetchall()]
        return {"project": {"id": proj_id, "title": body.title, "progressPercent": 0, "status": body.status, "leader": body.leader, "deadline": body.deadline, "tasks": body.tasks, "attachments": atts}}
    finally:
        conn.close()

@app.put("/api/projects/{proj_id}")
def api_update_project(proj_id: str, body: ProjectUpdateRequest, user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (proj_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Project tidak ditemukan.")
        tasks = body.tasks if body.tasks is not None else json.loads(row["tasks_json"] or "[]")
        progress = body.progressPercent if body.progressPercent is not None else row["progress_percent"]
        status = body.status if body.status is not None else row["status"]
        conn.execute(
            "UPDATE projects SET title = ?, progress_percent = ?, status = ?, leader = ?, deadline = ?, tasks_json = ? WHERE id = ?",
            (
                sanitize_text(body.title, 200) if body.title is not None else row["title"],
                max(0, min(100, progress)),
                status,
                sanitize_text(body.leader, 120) if body.leader is not None else row["leader"],
                sanitize_text(body.deadline, 80) if body.deadline is not None else row["deadline"],
                json.dumps(tasks),
                proj_id,
            ),
        )
        conn.commit()
        atts = [row_to_attachment(r) for r in conn.execute("SELECT * FROM attachments WHERE module = 'project' AND entity_id = ?", (proj_id,)).fetchall()]
        updated = conn.execute("SELECT * FROM projects WHERE id = ?", (proj_id,)).fetchone()
        return {
            "project": {
                "id": updated["id"],
                "title": updated["title"],
                "progressPercent": updated["progress_percent"],
                "status": updated["status"],
                "leader": updated["leader"],
                "deadline": updated["deadline"],
                "tasks": json.loads(updated["tasks_json"] or "[]"),
                "attachments": atts,
            }
        }
    finally:
        conn.close()

@app.post("/api/notes")
def api_add_note(body: NoteCreateRequest, user: Dict[str, Any] = Depends(get_current_user)):
    note_id = f"note-{uuid.uuid4().hex[:8]}"
    ts_str = now_id_str()
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO notes (id, title, content, category, author, author_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (note_id, sanitize_text(body.title, 200), sanitize_text(body.content, 5000),
             sanitize_text(body.category, 40), user["name"], user["id"], ts_str),
        )
        for att_id in body.attachmentIds:
            conn.execute("UPDATE attachments SET entity_id = ? WHERE id = ? AND module = 'catatan'", (note_id, att_id))
        conn.commit()
        atts = [row_to_attachment(r) for r in conn.execute("SELECT * FROM attachments WHERE module = 'catatan' AND entity_id = ?", (note_id,)).fetchall()]
        return {"note": {"id": note_id, "title": body.title, "content": body.content, "category": body.category, "author": user["name"], "authorId": user["id"], "updatedAt": ts_str, "attachments": atts}}
    finally:
        conn.close()

@app.put("/api/notes/{note_id}")
def api_update_note(note_id: str, body: NoteUpdateRequest, user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
        ts_str = now_id_str()
        conn.execute(
            "UPDATE notes SET title = ?, content = ?, category = ?, updated_at = ? WHERE id = ?",
            (sanitize_text(body.title, 200), sanitize_text(body.content, 5000), sanitize_text(body.category, 40), ts_str, note_id),
        )
        conn.commit()
        atts = [row_to_attachment(r) for r in conn.execute("SELECT * FROM attachments WHERE module = 'catatan' AND entity_id = ?", (note_id,)).fetchall()]
        return {"note": {"id": note_id, "title": body.title, "content": body.content, "category": body.category, "author": row["author"], "authorId": row["author_id"], "updatedAt": ts_str, "attachments": atts}}
    finally:
        conn.close()

@app.delete("/api/notes/{note_id}")
def api_delete_note(note_id: str, user: Dict[str, Any] = Depends(get_current_user)):
    conn = get_connection()
    try:
        conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

@app.post("/api/documents")
def api_add_document(body: DocumentCreateRequest, request: Request, user: Dict[str, Any] = Depends(get_current_user)):
    doc_id = f"doc-{uuid.uuid4().hex[:8]}"
    ts_str = datetime.now().strftime("%d %b %Y")
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO documents (id, code, title, category, format, file_size, uploaded_at, download_url, attachment_id, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (doc_id, sanitize_text(body.code, 60), sanitize_text(body.title, 200), sanitize_text(body.category, 40),
             sanitize_text(body.format, 20), sanitize_text(body.fileSize, 30), ts_str,
             f"/api/files/{body.attachmentId}" if body.attachmentId else "",
             sanitize_text(body.attachmentId, 80), user["id"]),
        )
        if body.attachmentId:
            conn.execute("UPDATE attachments SET entity_id = ? WHERE id = ? AND module = 'docs'", (doc_id, body.attachmentId))
        log_audit(conn, "DATA_CREATE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menambahkan dokumen: {body.title} ({body.code})", "INFO", get_client_ip(request))
        conn.commit()
        att_row = conn.execute("SELECT * FROM attachments WHERE id = ?", (body.attachmentId,)).fetchone() if body.attachmentId else None
        return {
            "document": {
                "id": doc_id,
                "code": body.code,
                "title": body.title,
                "category": body.category,
                "format": body.format,
                "fileSize": body.fileSize,
                "uploadedAt": ts_str,
                "downloadUrl": f"/api/files/{body.attachmentId}" if body.attachmentId else "",
                "attachmentId": body.attachmentId,
                "attachment": row_to_attachment(att_row) if att_row else None,
            }
        }
    finally:
        conn.close()

@app.delete("/api/documents/{doc_id}")
def api_delete_document(
    doc_id: str,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Dokumen tidak ditemukan.")
        conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        log_audit(conn, "DATA_DELETE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menghapus dokumen: {row['title']}", "WARNING", get_client_ip(request))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

@app.post("/api/announcements")
def api_add_announcement(
    body: AnnouncementCreateRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    ann_id = f"ann-{uuid.uuid4().hex[:8]}"
    pub_at = datetime.now().strftime("%d %b %Y")
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO announcements (id, title, summary, published_at, priority, publisher) VALUES (?, ?, ?, ?, ?, ?)",
            (ann_id, sanitize_text(body.title, 200), sanitize_text(body.summary, 2000), pub_at,
             body.priority if body.priority in {"SANGAT_PENTING", "UMUM", "INTERNAL"} else "UMUM", user["name"]),
        )
        log_audit(conn, "DATA_CREATE", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Menerbitkan pengumuman: {body.title}", "INFO", get_client_ip(request))
        conn.commit()
        return {"announcement": {"id": ann_id, "title": body.title, "summary": body.summary, "publishedAt": pub_at, "priority": body.priority, "publisher": user["name"]}}
    finally:
        conn.close()

@app.delete("/api/announcements/{ann_id}")
def api_delete_announcement(
    ann_id: str,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN", "ADMIN_OPERASIONAL"])),
):
    conn = get_connection()
    try:
        conn.execute("DELETE FROM announcements WHERE id = ?", (ann_id,))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

@app.post("/api/chat/send")
def api_send_chat(body: ChatSendRequest, user: Dict[str, Any] = Depends(get_current_user)):
    text = sanitize_text(body.text, 2000)
    if not text and not body.attachmentId:
        raise HTTPException(status_code=400, detail="Pesan atau lampiran tidak boleh kosong.")
    if body.chatType not in {"CHANNEL", "DIRECT"}:
        raise HTTPException(status_code=400, detail="Tipe chat tidak valid.")

    room_id = body.roomId
    if body.chatType == "DIRECT":
        pair = sorted([user["id"], body.roomId])
        room_id = f"{pair[0]}__{pair[1]}"

    msg_id = f"msg-{uuid.uuid4().hex[:10]}"
    ts_str = datetime.now().strftime("%H:%M")
    iso_ts = now_iso()

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO chat_messages (id, chat_type, room_id, sender_id, sender_name, sender_avatar, sender_category, text, timestamp, attachment_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (msg_id, body.chatType, room_id, user["id"], user["name"], user["avatarUrl"], user["category"],
             text, ts_str, sanitize_text(body.attachmentId, 80), iso_ts),
        )
        if body.attachmentId:
            conn.execute("UPDATE attachments SET entity_id = ? WHERE id = ? AND module = 'chat'", (msg_id, body.attachmentId))
        conn.commit()
        att_row = conn.execute("SELECT * FROM attachments WHERE id = ?", (body.attachmentId,)).fetchone() if body.attachmentId else None
        return {
            "message": {
                "id": msg_id,
                "senderId": user["id"],
                "senderName": user["name"],
                "senderAvatar": user["avatarUrl"],
                "senderCategory": user["category"],
                "text": text,
                "timestamp": ts_str,
                "isSelf": True,
                "attachment": row_to_attachment(att_row) if att_row else None,
            }
        }
    finally:
        conn.close()

# ---------------------------------------------------------------------------
# Super Admin Exclusive Endpoints (System Config, Database, Audit Logs)
# ---------------------------------------------------------------------------

@app.get("/api/admin/audit-logs")
def api_get_audit_logs(user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN"]))):
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM audit_logs ORDER BY iso_date DESC LIMIT 250").fetchall()
        logs = [
            {
                "id": r["id"],
                "timestamp": r["timestamp"],
                "isoDate": r["iso_date"],
                "eventType": r["event_type"],
                "actorName": r["actor_name"],
                "actorRole": r["actor_role"],
                "actorNip": r["actor_nip"],
                "details": r["details"],
                "severity": r["severity"],
                "ipAddress": r["ip_address"],
            }
            for r in rows
        ]
        return {"logs": logs}
    finally:
        conn.close()

@app.get("/api/admin/db/stats")
def api_db_stats(user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN"]))):
    conn = get_connection()
    try:
        tables = ["employees", "divisions", "schedules", "projects", "notes", "documents", "announcements", "chat_messages", "attachments", "audit_logs"]
        counts = {}
        for t in tables:
            counts[t] = conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        db_size_bytes = DB_PATH.stat().st_size if DB_PATH.exists() else 0
        upload_bytes = sum(f.stat().st_size for f in UPLOADS_DIR.glob("*") if f.is_file())
        settings_rows = conn.execute("SELECT key, value FROM system_settings").fetchall()
        return {
            "counts": counts,
            "dbSizeBytes": db_size_bytes,
            "uploadsSizeBytes": upload_bytes,
            "settings": {r["key"]: r["value"] for r in settings_rows},
        }
    finally:
        conn.close()

@app.get("/api/admin/db/download")
def api_db_download(request: Request, user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN"]))):
    if not DB_PATH.exists():
        raise HTTPException(status_code=404, detail="Database tidak ditemukan.")
    conn = get_connection()
    try:
        log_audit(conn, "DB_BACKUP", user["name"], user["role"], user["nipNik"] or user["username"],
                  "Super Admin mengunduh backup database SQLite (buspm.db).", "WARNING", get_client_ip(request))
    finally:
        conn.close()
    return FileResponse(
        path=str(DB_PATH),
        media_type="application/x-sqlite3",
        filename=f"buspm-backup-{datetime.now().strftime('%Y%m%d-%H%M')}.db",
    )

@app.put("/api/admin/settings")
def api_update_settings(
    body: Dict[str, str],
    request: Request,
    user: Dict[str, Any] = Depends(require_roles(["SUPER_ADMIN"])),
):
    conn = get_connection()
    try:
        ts = now_iso()
        for k, v in body.items():
            if k in {"max_upload_mb", "portal_name", "senior_friendly_default"}:
                conn.execute(
                    "INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                    (k, sanitize_text(v, 200), ts),
                )
        log_audit(conn, "SYSTEM_CONFIG", user["name"], user["role"], user["nipNik"] or user["username"],
                  f"Memperbarui konfigurasi sistem: {', '.join(body.keys())}", "WARNING", get_client_ip(request))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()

# ---------------------------------------------------------------------------
# Static Frontend Serving (Production Build)
# ---------------------------------------------------------------------------

DIST_DIR = Path(__file__).resolve().parent.parent / "dist"

@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Endpoint tidak ditemukan.")
    if DIST_DIR.exists():
        target = (DIST_DIR / full_path).resolve()
        if full_path and str(target).startswith(str(DIST_DIR.resolve())) and target.is_file():
            return FileResponse(str(target))
        index_file = DIST_DIR / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
    return JSONResponse({"status": "SIM-BUSPM API Running", "hint": "Jalankan npm run build untuk menghasilkan dist/."})

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=False)
