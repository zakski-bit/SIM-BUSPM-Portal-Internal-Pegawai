-- SIM-BUSPM Supabase Postgres Schema
-- Generated for Supabase Project: zczoqschljanxizlcjtx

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
    chat_type TEXT NOT NULL,
    room_id TEXT NOT NULL,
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
    module TEXT NOT NULL,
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

CREATE TABLE IF NOT EXISTS login_attempts (
    rate_key TEXT PRIMARY KEY,
    attempts_json TEXT NOT NULL DEFAULT '[]',
    locked_until BIGINT NOT NULL DEFAULT 0
);

-- Enable RLS so anon key cannot directly query password hashes; backend uses service_role key
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE divisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
