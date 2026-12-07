"""Regression tests for MAGANG employee category and USER role enforcement."""

import os
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import db  # noqa: E402
import server  # noqa: E402


class MagangEmployeeTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.orig_db_path = db.DB_PATH
        db.DB_PATH = Path(self.tmpdir.name) / "test_buspm.db"
        db.init_db()
        self.client = TestClient(server.app)

        # Create a test super admin directly in DB to authenticate without touching production data
        pw_hash, pw_salt = db.hash_password("AdminTest123!")
        conn = db.get_connection()
        try:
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
                    "emp-test-admin",
                    1,
                    "199001012020011001",
                    "199001012020011001",
                    "admin.test",
                    "Admin Test",
                    "ASN",
                    "SUPER_ADMIN",
                    "Super Admin",
                    "div-tu",
                    "Subbagian Tata Usaha",
                    "admin@kkp.go.id",
                    "-",
                    "AKTIF",
                    "",
                    "✓",
                    pw_hash,
                    pw_salt,
                    0,
                    db.now_iso(),
                    db.now_iso(),
                ),
            )
            conn.commit()
        finally:
            conn.close()

        login_res = self.client.post(
            "/api/auth/login",
            json={"identifier": "admin.test", "password": "AdminTest123!"},
        )
        self.assertEqual(login_res.status_code, 200, login_res.text)

    def tearDown(self) -> None:
        db.DB_PATH = self.orig_db_path
        self.tmpdir.cleanup()

    def test_create_and_update_magang_forces_user_role_and_allows_login(self) -> None:
        create_res = self.client.post(
            "/api/employees",
            json={
                "username": "andi.magang",
                "name": "Andi Mahasiswa",
                "nipNik": "-",
                "category": "MAGANG",
                "role": "ADMIN_OPERASIONAL",
                "jobTitle": "Peserta Magang Lab Kimia",
                "divisionId": "div-kimia",
                "divisionName": "Kelompok Laboratorium Kimia",
                "email": "andi.magang@kkp.go.id",
                "phone": "08123456789",
                "status": "AKTIF",
                "verificationNote": "✓",
            },
        )
        self.assertEqual(create_res.status_code, 200, create_res.text)
        emp = create_res.json()["employee"]
        self.assertEqual(emp["category"], "MAGANG")
        self.assertEqual(emp["role"], "USER")

        # Update an ASN user to MAGANG and verify role stays/becomes USER
        update_res = self.client.put(
            f"/api/employees/{emp['id']}",
            json={
                "category": "MAGANG",
                "role": "SUPER_ADMIN",
                "jobTitle": "Peserta Magang / PKL",
            },
        )
        self.assertEqual(update_res.status_code, 200, update_res.text)
        updated = update_res.json()["employee"]
        self.assertEqual(updated["category"], "MAGANG")
        self.assertEqual(updated["role"], "USER")

        # Verify created MAGANG user can log in with default password
        self.client.post("/api/auth/logout")
        user_login = self.client.post(
            "/api/auth/login",
            json={"identifier": "andi.magang", "password": db.DEFAULT_PASSWORD},
        )
        self.assertEqual(user_login.status_code, 200, user_login.text)
        self.assertEqual(user_login.json()["user"]["category"], "MAGANG")
        self.assertEqual(user_login.json()["user"]["role"], "USER")


if __name__ == "__main__":
    unittest.main()
