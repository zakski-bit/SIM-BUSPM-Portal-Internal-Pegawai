import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import path from 'path';

const DEFAULT_PASSWORD = 'buspm2026';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'simbuspm-files';
const ALLOWED_EMPLOYEE_CATEGORIES = new Set(['ASN', 'NON_ASN', 'MAGANG']);

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.zip',
]);

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const SAFE_MIME_MAP: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.zip': 'application/zip',
};

function getSupabase(): SupabaseClient {
  const url = process.env.SUPABASE_URL || 'https://zczoqschljanxizlcjtx.supabase.co';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di Environment Variables.');
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getSecretKey(): Buffer {
  const envKey = process.env.BUSPM_SECRET_KEY;
  if (envKey) return Buffer.from(envKey, 'utf-8');
  const srk = process.env.SUPABASE_SERVICE_ROLE_KEY || 'buspm-local-fallback-secret';
  return crypto.createHash('sha256').update(`buspm:${srk}`).digest();
}

function nowIso(): string {
  return new Date().toISOString();
}

function nowIdStr(): string {
  const d = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = months[d.getMonth()];
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd} ${mm} ${yyyy}, ${hh}:${min}`;
}

function nowDateStr(): string {
  const d = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function sanitizeText(val: unknown, maxLen = 2000): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeNip(val: unknown): string {
  if (!val) return '';
  return String(val).replace(/\s+/g, '').trim();
}

function sanitizeFilename(filename: string): string {
  const base = path.basename(filename || 'lampiran');
  return base.replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim().slice(0, 120) || 'lampiran';
}

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const dk = crypto.pbkdf2Sync(password, Buffer.from(salt, 'hex'), 100000, 32, 'sha256');
  return { hash: dk.toString('hex'), salt };
}

function verifyPassword(password: string, storedHash: string, saltHex: string): boolean {
  if (!password || !storedHash || !saltHex) return false;
  const { hash } = hashPassword(password, saltHex);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createSessionToken(userId: string, role: string, ttlSeconds = 86400 * 7): string {
  const payload = {
    uid: userId,
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecretKey()).update(payloadB64).digest('hex');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token: string): { uid: string; role: string; exp: number } | null {
  if (!token || !token.includes('.')) return null;
  try {
    const [payloadB64, sig] = token.split('.', 2);
    const expectedSig = crypto.createHmac('sha256', getSecretKey()).update(payloadB64).digest('hex');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(req: VercelRequest): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getClientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function rowToEmployee(row: any) {
  return {
    id: row.id,
    noUrut: row.no_urut || 0,
    nipNik: row.nip_nik || '-',
    username: row.username,
    name: row.name,
    category: row.category,
    role: row.role,
    jobTitle: row.job_title,
    divisionId: row.division_id,
    divisionName: row.division_name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    avatarUrl: row.avatar_url || '',
    verificationNote: row.verification_note || '',
    mustChangePassword: Boolean(row.must_change_password),
  };
}

function rowToAttachment(row: any) {
  return {
    id: row.id,
    module: row.module,
    entityId: row.entity_id,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    url: `/api/files/${row.id}`,
  };
}

async function logAudit(
  sb: SupabaseClient,
  eventType: string,
  actorName: string,
  actorRole: string,
  actorNip: string,
  details: string,
  severity = 'INFO',
  ipAddress = ''
) {
  await sb.from('audit_logs').insert({
    id: `log-${crypto.randomBytes(5).toString('hex')}`,
    timestamp: nowIdStr(),
    iso_date: nowIso(),
    event_type: eventType,
    actor_name: sanitizeText(actorName, 120),
    actor_role: sanitizeText(actorRole, 40),
    actor_nip: sanitizeText(actorNip, 40),
    details: sanitizeText(details, 500),
    severity,
    ip_address: ipAddress,
  });
}

async function requireUser(req: VercelRequest, sb: SupabaseClient) {
  const cookies = parseCookies(req);
  let token = cookies['buspm_session'] || '';
  if (!token) {
    const auth = req.headers.authorization || '';
    if (auth.toLowerCase().startsWith('bearer ')) token = auth.slice(7).trim();
  }
  if (!token) throw { status: 401, detail: 'Sesi tidak ditemukan. Silakan login kembali.' };
  const payload = verifySessionToken(token);
  if (!payload) throw { status: 401, detail: 'Sesi telah berakhir. Silakan login kembali.' };
  const { data, error } = await sb.from('employees').select('*').eq('id', payload.uid).maybeSingle();
  if (error || !data) throw { status: 401, detail: 'Akun tidak ditemukan.' };
  return rowToEmployee(data);
}

function requireRole(user: ReturnType<typeof rowToEmployee>, allowed: string[]) {
  if (!allowed.includes(user.role)) {
    throw { status: 403, detail: 'Anda tidak memiliki hak akses untuk fitur ini.' };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const urlPath = (req.url || '/').split('?')[0];
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (urlPath === '/api/health') {
      return res.status(200).json({ ok: true, backend: 'supabase-vercel' });
    }

    const sb = getSupabase();
    const ip = getClientIp(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const isHttps = req.headers['x-forwarded-proto'] === 'https';
    const secureFlag = isHttps ? '; Secure' : '';

    // -----------------------------------------------------------------------
    // Auth
    // -----------------------------------------------------------------------
    if (urlPath === '/api/auth/login' && method === 'POST') {
      const ident = sanitizeText(body.identifier, 80);
      const identLower = ident.toLowerCase();
      const identNip = normalizeNip(ident);
      const rateKey = `${ip}:${identLower}`;
      const nowSec = Math.floor(Date.now() / 1000);

      const { data: rlRow } = await sb.from('login_attempts').select('*').eq('rate_key', rateKey).maybeSingle();
      if (rlRow && rlRow.locked_until > nowSec) {
        const rem = Number(rlRow.locked_until) - nowSec;
        return res.status(429).json({ detail: `Terlalu banyak percobaan gagal. Silakan tunggu ${rem} detik.` });
      }

      let empRow: any = null;
      const { data: byUser } = await sb.from('employees').select('*').ilike('username', identLower).limit(1).maybeSingle();
      empRow = byUser;
      if (!empRow && identNip) {
        const { data: byNip } = await sb.from('employees').select('*').eq('nip_normalized', identNip).limit(1).maybeSingle();
        empRow = byNip;
      }

      if (!empRow || !verifyPassword(String(body.password || ''), empRow.password_hash, empRow.password_salt)) {
        const prevAttempts: number[] = rlRow ? JSON.parse(rlRow.attempts_json || '[]') : [];
        const recent = prevAttempts.filter((t) => nowSec - t < 120);
        recent.push(nowSec);
        const lockedUntil = recent.length >= 5 ? nowSec + 30 : 0;
        await sb.from('login_attempts').upsert({
          rate_key: rateKey,
          attempts_json: JSON.stringify(recent),
          locked_until: lockedUntil,
        });
        if (lockedUntil > 0) {
          await logAudit(sb, 'RATE_LIMITED', ident, 'ANONYMOUS', ident, 'Rate limit aktif 30s akibat 5x gagal login.', 'CRITICAL', ip);
          return res.status(429).json({ detail: 'Terlalu banyak percobaan gagal. Akses dikunci 30 detik.' });
        }
        await logAudit(sb, 'LOGIN_FAILED', ident, 'ANONYMOUS', ident, `Gagal login untuk kredensial: ${ident}`, 'WARNING', ip);
        return res.status(401).json({ detail: 'NIP/Username atau password yang Anda masukkan salah.' });
      }

      await sb.from('login_attempts').delete().eq('rate_key', rateKey);
      const emp = rowToEmployee(empRow);
      const token = createSessionToken(emp.id, emp.role);
      await logAudit(sb, 'LOGIN_SUCCESS', emp.name, emp.role, emp.nipNik || emp.username, `Login berhasil (${emp.username}).`, 'INFO', ip);

      res.setHeader('Set-Cookie', `buspm_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${86400 * 7}${secureFlag}`);
      return res.status(200).json({ user: emp });
    }

    if (urlPath === '/api/auth/logout' && method === 'POST') {
      const cookies = parseCookies(req);
      const payload = verifySessionToken(cookies['buspm_session'] || '');
      if (payload) {
        const { data: row } = await sb.from('employees').select('*').eq('id', payload.uid).maybeSingle();
        if (row) {
          await logAudit(sb, 'LOGOUT', row.name, row.role, row.nip_nik || row.username, `Pengguna ${row.name} keluar dari sistem.`, 'INFO', ip);
        }
      }
      res.setHeader('Set-Cookie', `buspm_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`);
      return res.status(200).json({ ok: true });
    }

    if (urlPath === '/api/auth/me' && method === 'GET') {
      const user = await requireUser(req, sb);
      return res.status(200).json({ user });
    }

    if (urlPath === '/api/auth/change-password' && method === 'POST') {
      const user = await requireUser(req, sb);
      const newPw = String(body.newPassword || '');
      if (newPw.length < 6) return res.status(400).json({ detail: 'Password baru minimal 6 karakter.' });
      if (newPw.length > 128) return res.status(400).json({ detail: 'Password terlalu panjang.' });

      const { data: row } = await sb.from('employees').select('*').eq('id', user.id).single();
      if (!row || !verifyPassword(String(body.currentPassword || ''), row.password_hash, row.password_salt)) {
        return res.status(400).json({ detail: 'Password saat ini tidak sesuai.' });
      }
      const { hash, salt } = hashPassword(newPw);
      await sb.from('employees').update({
        password_hash: hash,
        password_salt: salt,
        must_change_password: 0,
        updated_at: nowIso(),
      }).eq('id', user.id);
      await logAudit(sb, 'PASSWORD_CHANGE', user.name, user.role, user.nipNik || user.username, 'Pengguna mengubah password akun sendiri.', 'INFO', ip);
      return res.status(200).json({ ok: true, message: 'Password berhasil diperbarui.' });
    }

    if (urlPath === '/api/auth/profile' && method === 'PUT') {
      const user = await requireUser(req, sb);
      const allowedStatus = new Set(['AKTIF', 'CUTI', 'DINAS_LUAR', 'IZIN']);
      const newStatus = allowedStatus.has(body.status) ? body.status : user.status;
      const newEmail = body.email !== undefined ? sanitizeText(body.email, 120) : user.email;
      const newPhone = body.phone !== undefined ? sanitizeText(body.phone, 40) : user.phone;
      const { data: updated } = await sb.from('employees').update({
        email: newEmail,
        phone: newPhone,
        status: newStatus,
        updated_at: nowIso(),
      }).eq('id', user.id).select('*').single();
      return res.status(200).json({ user: rowToEmployee(updated) });
    }

    // -----------------------------------------------------------------------
    // Bootstrap
    // -----------------------------------------------------------------------
    if (urlPath === '/api/bootstrap' && method === 'GET') {
      const user = await requireUser(req, sb);
      const [
        empRes, divRes, schRes, projRes, noteRes, docRes, annRes, chatRes, attRes, setRes,
      ] = await Promise.all([
        sb.from('employees').select('*'),
        sb.from('divisions').select('*'),
        sb.from('schedules').select('*').order('created_at', { ascending: false }),
        sb.from('projects').select('*').order('created_at', { ascending: false }),
        sb.from('notes').select('*').order('updated_at', { ascending: false }),
        sb.from('documents').select('*').order('uploaded_at', { ascending: false }),
        sb.from('announcements').select('*').order('published_at', { ascending: false }),
        sb.from('chat_messages').select('*').order('created_at', { ascending: true }),
        sb.from('attachments').select('*').order('created_at', { ascending: true }),
        sb.from('system_settings').select('*'),
      ]);

      const employees = (empRes.data || [])
        .sort((a: any, b: any) => ((a.no_urut || 999) - (b.no_urut || 999)) || String(a.name).localeCompare(String(b.name)))
        .map(rowToEmployee);

      const divisions = (divRes.data || []).map((r: any) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        headName: r.head_name,
        headNip: r.head_nip,
        dailyCapacity: r.daily_capacity,
        totalPersonnel: r.total_personnel,
        imageUrl: r.image_url,
        keyInstruments: JSON.parse(r.key_instruments_json || '[]'),
      }));

      const allAtts = attRes.data || [];
      const attsByModuleEntity: Record<string, Record<string, any[]>> = {};
      const attsById: Record<string, any> = {};
      for (const a of allAtts) {
        const mapped = rowToAttachment(a);
        attsById[a.id] = mapped;
        if (!attsByModuleEntity[a.module]) attsByModuleEntity[a.module] = {};
        if (!attsByModuleEntity[a.module][a.entity_id]) attsByModuleEntity[a.module][a.entity_id] = [];
        attsByModuleEntity[a.module][a.entity_id].push(mapped);
      }

      const schedules = (schRes.data || []).map((r: any) => ({
        id: r.id,
        title: r.title,
        dateStr: r.date_str,
        timeStr: r.time_str,
        fullDateTime: r.full_date_time,
        location: r.location,
        category: r.category,
        organizer: r.organizer,
      }));

      const projects = (projRes.data || []).map((r: any) => ({
        id: r.id,
        title: r.title,
        progressPercent: r.progress_percent,
        status: r.status,
        leader: r.leader,
        deadline: r.deadline,
        tasks: JSON.parse(r.tasks_json || '[]'),
        attachments: (attsByModuleEntity['project'] || {})[r.id] || [],
      }));

      const notes = (noteRes.data || []).map((r: any) => ({
        id: r.id,
        title: r.title,
        content: r.content,
        category: r.category,
        author: r.author,
        authorId: r.author_id,
        updatedAt: r.updated_at,
        attachments: (attsByModuleEntity['catatan'] || {})[r.id] || [],
      }));

      const documents = (docRes.data || []).map((r: any) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        category: r.category,
        format: r.format,
        fileSize: r.file_size,
        uploadedAt: r.uploaded_at,
        downloadUrl: r.attachment_id ? `/api/files/${r.attachment_id}` : '',
        attachmentId: r.attachment_id || '',
        attachment: r.attachment_id ? attsById[r.attachment_id] || null : null,
      }));

      const announcements = (annRes.data || []).map((r: any) => ({
        id: r.id,
        title: r.title,
        summary: r.summary,
        publishedAt: r.published_at,
        priority: r.priority,
        publisher: r.publisher,
      }));

      const channelMessages: Record<string, any[]> = {};
      const directMessages: Record<string, any[]> = {};
      for (const r of chatRes.data || []) {
        const msg = {
          id: r.id,
          senderId: r.sender_id,
          senderName: r.sender_name,
          senderAvatar: r.sender_avatar,
          senderCategory: r.sender_category,
          text: r.text,
          timestamp: r.timestamp,
          isSelf: r.sender_id === user.id,
          attachment: r.attachment_id ? attsById[r.attachment_id] || null : null,
        };
        if (r.chat_type === 'CHANNEL') {
          if (!channelMessages[r.room_id]) channelMessages[r.room_id] = [];
          channelMessages[r.room_id].push(msg);
        } else {
          const parts = String(r.room_id || '').split('__');
          if (parts.includes(user.id)) {
            const otherId = parts[0] === user.id ? parts[1] : parts[0];
            if (!directMessages[otherId]) directMessages[otherId] = [];
            directMessages[otherId].push(msg);
          }
        }
      }

      const settings: Record<string, string> = {};
      for (const s of setRes.data || []) settings[s.key] = s.value;

      return res.status(200).json({
        employees,
        divisions,
        schedules,
        projects,
        notes,
        documents,
        announcements,
        channelMessages,
        directMessages,
        settings,
      });
    }

    // -----------------------------------------------------------------------
    // Employees (SUPER_ADMIN & ADMIN_OPERASIONAL)
    // -----------------------------------------------------------------------
    if (urlPath === '/api/employees' && method === 'POST') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      const uname = sanitizeText(body.username, 60).toLowerCase().replace(/\s+/g, '.');
      const name = sanitizeText(body.name, 140);
      if (!uname || !name) return res.status(400).json({ detail: 'Username dan nama lengkap wajib diisi.' });

      const category = ALLOWED_EMPLOYEE_CATEGORIES.has(body.category) ? body.category : 'ASN';
      const requestedRole = ['SUPER_ADMIN', 'ADMIN_OPERASIONAL', 'USER'].includes(body.role) ? body.role : 'USER';
      if (user.role !== 'SUPER_ADMIN' && requestedRole !== 'USER') {
        return res.status(403).json({ detail: 'Hanya Super Admin yang dapat membuat akun level Admin.' });
      }
      const effectiveRole = category === 'MAGANG' ? 'USER' : requestedRole;
      const { data: dup } = await sb.from('employees').select('id').ilike('username', uname).maybeSingle();
      if (dup) return res.status(409).json({ detail: `Username '${uname}' sudah digunakan.` });

      const { data: maxRows } = await sb.from('employees').select('no_urut').order('no_urut', { ascending: false }).limit(1);
      const maxNo = maxRows && maxRows[0] ? Number(maxRows[0].no_urut || 0) : 0;
      const nip = sanitizeText(body.nipNik, 40) || '-';
      const nipNorm = normalizeNip(nip === '-' ? '' : nip);
      const newId = `emp-${crypto.randomBytes(4).toString('hex')}`;
      const { hash, salt } = hashPassword(DEFAULT_PASSWORD);
      const ts = nowIso();

      const { data: inserted, error } = await sb.from('employees').insert({
        id: newId,
        no_urut: maxNo + 1,
        nip_nik: nip,
        nip_normalized: nipNorm,
        username: uname,
        name,
        category,
        role: effectiveRole,
        job_title: sanitizeText(body.jobTitle, 140),
        division_id: sanitizeText(body.divisionId, 40) || 'div-tu',
        division_name: sanitizeText(body.divisionName, 120) || 'Subbagian Tata Usaha',
        email: sanitizeText(body.email, 120) || `${uname}@kkp.go.id`,
        phone: sanitizeText(body.phone, 40) || '-',
        status: ['AKTIF', 'CUTI', 'DINAS_LUAR', 'IZIN'].includes(body.status) ? body.status : 'AKTIF',
        avatar_url: '',
        verification_note: sanitizeText(body.verificationNote, 120) || '✓',
        password_hash: hash,
        password_salt: salt,
        must_change_password: 1,
        created_at: ts,
        updated_at: ts,
      }).select('*').single();

      if (error) return res.status(400).json({ detail: error.message });
      await logAudit(sb, 'DATA_CREATE', user.name, user.role, user.nipNik || user.username, `Menambahkan pegawai baru: ${name} (@${uname}, role: ${effectiveRole})`, 'WARNING', ip);
      return res.status(200).json({ employee: rowToEmployee(inserted) });
    }

    const empResetMatch = urlPath.match(/^\/api\/employees\/([^/]+)\/reset-password$/);
    if (empResetMatch && method === 'POST') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      const empId = empResetMatch[1];
      const { data: target } = await sb.from('employees').select('*').eq('id', empId).maybeSingle();
      if (!target) return res.status(404).json({ detail: 'Pegawai tidak ditemukan.' });
      if (target.role === 'SUPER_ADMIN' && user.role !== 'SUPER_ADMIN') {
        return res.status(403).json({ detail: 'Tidak diizinkan mereset password Super Admin.' });
      }
      const { hash, salt } = hashPassword(DEFAULT_PASSWORD);
      await sb.from('employees').update({
        password_hash: hash,
        password_salt: salt,
        must_change_password: 1,
        updated_at: nowIso(),
      }).eq('id', empId);
      await logAudit(sb, 'PASSWORD_RESET', user.name, user.role, user.nipNik || user.username, `Mereset password ke default untuk: ${target.name}`, 'WARNING', ip);
      return res.status(200).json({ ok: true });
    }

    const empMatch = urlPath.match(/^\/api\/employees\/([^/]+)$/);
    if (empMatch && method === 'PUT') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      const empId = empMatch[1];
      const { data: target } = await sb.from('employees').select('*').eq('id', empId).maybeSingle();
      if (!target) return res.status(404).json({ detail: 'Pegawai tidak ditemukan.' });
      if (user.role !== 'SUPER_ADMIN' && target.role === 'SUPER_ADMIN') {
        return res.status(403).json({ detail: 'Admin Operasional tidak dapat mengubah akun Super Admin.' });
      }
      let newRole = target.role;
      if (['SUPER_ADMIN', 'ADMIN_OPERASIONAL', 'USER'].includes(body.role)) {
        if (user.role !== 'SUPER_ADMIN' && body.role !== target.role) {
          return res.status(403).json({ detail: 'Hanya Super Admin yang dapat mengubah role akun.' });
        }
        newRole = body.role;
      }
      const newCategory = ALLOWED_EMPLOYEE_CATEGORIES.has(body.category) ? body.category : target.category;
      if (newCategory === 'MAGANG') newRole = 'USER';
      const newNip = body.nipNik !== undefined ? sanitizeText(body.nipNik, 40) : target.nip_nik;
      const newNipNorm = normalizeNip(newNip === '-' ? '' : newNip);
      const newUname = body.username !== undefined ? sanitizeText(body.username, 60).toLowerCase().replace(/\s+/g, '.') : target.username;
      if (newUname !== target.username) {
        const { data: dup } = await sb.from('employees').select('id').ilike('username', newUname).neq('id', empId).maybeSingle();
        if (dup) return res.status(409).json({ detail: `Username '${newUname}' sudah dipakai.` });
      }
      const { data: updated, error } = await sb.from('employees').update({
        nip_nik: newNip || '-',
        nip_normalized: newNipNorm,
        username: newUname,
        name: body.name !== undefined ? sanitizeText(body.name, 140) : target.name,
        category: newCategory,
        role: newRole,
        job_title: body.jobTitle !== undefined ? sanitizeText(body.jobTitle, 140) : target.job_title,
        division_id: body.divisionId !== undefined ? sanitizeText(body.divisionId, 40) : target.division_id,
        division_name: body.divisionName !== undefined ? sanitizeText(body.divisionName, 120) : target.division_name,
        email: body.email !== undefined ? sanitizeText(body.email, 120) : target.email,
        phone: body.phone !== undefined ? sanitizeText(body.phone, 40) : target.phone,
        status: ['AKTIF', 'CUTI', 'DINAS_LUAR', 'IZIN'].includes(body.status) ? body.status : target.status,
        verification_note: body.verificationNote !== undefined ? sanitizeText(body.verificationNote, 120) : target.verification_note,
        updated_at: nowIso(),
      }).eq('id', empId).select('*').single();

      if (error) return res.status(400).json({ detail: error.message });
      await logAudit(sb, 'DATA_UPDATE', user.name, user.role, user.nipNik || user.username, `Memperbarui data pegawai: ${target.name} (@${newUname})`, 'INFO', ip);
      return res.status(200).json({ employee: rowToEmployee(updated) });
    }

    if (empMatch && method === 'DELETE') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      const empId = empMatch[1];
      if (empId === user.id) return res.status(400).json({ detail: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      const { data: target } = await sb.from('employees').select('*').eq('id', empId).maybeSingle();
      if (!target) return res.status(404).json({ detail: 'Pegawai tidak ditemukan.' });
      if (target.role === 'SUPER_ADMIN' && user.role !== 'SUPER_ADMIN') {
        return res.status(403).json({ detail: 'Admin Operasional tidak dapat menghapus akun Super Admin.' });
      }
      await sb.from('employees').delete().eq('id', empId);
      await logAudit(sb, 'DATA_DELETE', user.name, user.role, user.nipNik || user.username, `Menghapus pegawai: ${target.name} (@${target.username})`, 'WARNING', ip);
      return res.status(200).json({ ok: true });
    }

    // -----------------------------------------------------------------------
    // File Upload (10 MB via Supabase Storage Signed Upload) & Download
    // -----------------------------------------------------------------------
    if (urlPath === '/api/upload/sign' && method === 'POST') {
      await requireUser(req, sb);
      const mod = String(body.module || '');
      if (!['chat', 'project', 'catatan', 'docs'].includes(mod)) {
        return res.status(400).json({ detail: 'Modul upload tidak valid.' });
      }
      const origName = sanitizeFilename(String(body.filename || 'lampiran'));
      const ext = path.extname(origName).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return res.status(400).json({
          detail: `Format file '${ext || 'tanpa ekstensi'}' tidak diizinkan. Gunakan PDF, Office, gambar (PNG/JPG), TXT, CSV, atau ZIP.`,
        });
      }
      const sizeBytes = Number(body.sizeBytes || 0);
      if (sizeBytes <= 0) return res.status(400).json({ detail: 'File kosong tidak dapat diunggah.' });
      if (sizeBytes > MAX_UPLOAD_BYTES) return res.status(413).json({ detail: 'Ukuran file melebihi batas maksimal 10 MB.' });

      const attId = `att-${crypto.randomBytes(6).toString('hex')}`;
      const storedName = `${mod}/${attId}${ext}`;
      const { data, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUploadUrl(storedName);
      if (error || !data) {
        return res.status(500).json({ detail: `Gagal menyiapkan upload Storage: ${error?.message || 'unknown'}` });
      }
      return res.status(200).json({
        mode: 'signed',
        attId,
        storedName,
        originalName: origName,
        mimeType: SAFE_MIME_MAP[ext] || 'application/octet-stream',
        signedUrl: data.signedUrl,
        token: data.token,
      });
    }

    if (urlPath === '/api/upload/complete' && method === 'POST') {
      const user = await requireUser(req, sb);
      const attId = sanitizeText(body.attId, 40);
      const mod = sanitizeText(body.module, 20);
      const entityId = sanitizeText(body.entityId, 80);
      const origName = sanitizeFilename(String(body.originalName || 'lampiran'));
      const storedName = sanitizeText(body.storedName, 200);
      const ext = path.extname(origName).toLowerCase();
      const sizeBytes = Number(body.sizeBytes || 0);
      if (!attId || !storedName || !ALLOWED_EXTENSIONS.has(ext) || sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ detail: 'Metadata lampiran tidak valid.' });
      }

      const safeMime = SAFE_MIME_MAP[ext] || 'application/octet-stream';
      const { data: inserted, error } = await sb.from('attachments').insert({
        id: attId,
        module: mod,
        entity_id: entityId,
        original_name: origName,
        stored_name: storedName,
        mime_type: safeMime,
        size_bytes: sizeBytes,
        uploaded_by: user.id,
        created_at: nowIso(),
      }).select('*').single();

      if (error) return res.status(400).json({ detail: error.message });
      await logAudit(sb, 'FILE_UPLOAD', user.name, user.role, user.nipNik || user.username, `Mengunggah file '${origName}' (${(sizeBytes / 1024).toFixed(1)} KB) di modul ${mod}.`, 'INFO', ip);
      return res.status(200).json({ attachment: rowToAttachment(inserted) });
    }

    const fileMatch = urlPath.match(/^\/api\/files\/([^/]+)$/);
    if (fileMatch && method === 'GET') {
      await requireUser(req, sb);
      const attId = fileMatch[1];
      const { data: row } = await sb.from('attachments').select('*').eq('id', attId).maybeSingle();
      if (!row) return res.status(404).json({ detail: 'File tidak ditemukan.' });

      const ext = path.extname(row.original_name || '').toLowerCase();
      const opts = IMAGE_EXTENSIONS.has(ext) ? undefined : { download: row.original_name };
      const { data: signed, error } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(row.stored_name, 120, opts);
      if (error || !signed?.signedUrl) {
        return res.status(404).json({ detail: 'Berkas fisik tidak ditemukan di penyimpanan.' });
      }
      res.setHeader('Location', signed.signedUrl);
      return res.status(302).end();
    }

    // -----------------------------------------------------------------------
    // Schedules, Projects, Notes, Documents, Announcements, Chat
    // -----------------------------------------------------------------------
    if (urlPath === '/api/schedules' && method === 'POST') {
      const user = await requireUser(req, sb);
      const schId = `sch-${crypto.randomBytes(4).toString('hex')}`;
      await sb.from('schedules').insert({
        id: schId,
        title: sanitizeText(body.title, 200),
        date_str: sanitizeText(body.dateStr, 20),
        time_str: sanitizeText(body.timeStr, 20),
        full_date_time: sanitizeText(body.fullDateTime, 120),
        location: sanitizeText(body.location, 120),
        category: sanitizeText(body.category, 40),
        organizer: sanitizeText(body.organizer, 120),
        created_by: user.id,
        created_at: nowIso(),
      });
      await logAudit(sb, 'DATA_CREATE', user.name, user.role, user.nipNik || user.username, `Menambahkan agenda: ${body.title}`, 'INFO', ip);
      return res.status(200).json({ schedule: { id: schId, ...body } });
    }

    const schMatch = urlPath.match(/^\/api\/schedules\/([^/]+)$/);
    if (schMatch && method === 'DELETE') {
      const user = await requireUser(req, sb);
      const schId = schMatch[1];
      const { data: row } = await sb.from('schedules').select('title').eq('id', schId).maybeSingle();
      if (!row) return res.status(404).json({ detail: 'Agenda tidak ditemukan.' });
      await sb.from('schedules').delete().eq('id', schId);
      await logAudit(sb, 'DATA_DELETE', user.name, user.role, user.nipNik || user.username, `Menghapus agenda: ${row.title}`, 'INFO', ip);
      return res.status(200).json({ ok: true });
    }

    if (urlPath === '/api/projects' && method === 'POST') {
      const user = await requireUser(req, sb);
      const projId = `proj-${crypto.randomBytes(4).toString('hex')}`;
      const tasks = Array.isArray(body.tasks) ? body.tasks : [];
      await sb.from('projects').insert({
        id: projId,
        title: sanitizeText(body.title, 200),
        progress_percent: 0,
        status: body.status || 'BERJALAN',
        leader: sanitizeText(body.leader, 120),
        deadline: sanitizeText(body.deadline, 80),
        tasks_json: JSON.stringify(tasks),
        created_by: user.id,
        created_at: nowIso(),
      });
      if (Array.isArray(body.attachmentIds) && body.attachmentIds.length > 0) {
        await sb.from('attachments').update({ entity_id: projId }).in('id', body.attachmentIds).eq('module', 'project');
      }
      await logAudit(sb, 'DATA_CREATE', user.name, user.role, user.nipNik || user.username, `Membuat proyek: ${body.title}`, 'INFO', ip);
      const { data: atts } = await sb.from('attachments').select('*').eq('module', 'project').eq('entity_id', projId);
      return res.status(200).json({
        project: {
          id: projId,
          title: body.title,
          progressPercent: 0,
          status: body.status || 'BERJALAN',
          leader: body.leader,
          deadline: body.deadline,
          tasks,
          attachments: (atts || []).map(rowToAttachment),
        },
      });
    }

    const projMatch = urlPath.match(/^\/api\/projects\/([^/]+)$/);
    if (projMatch && method === 'PUT') {
      await requireUser(req, sb);
      const projId = projMatch[1];
      const { data: row } = await sb.from('projects').select('*').eq('id', projId).maybeSingle();
      if (!row) return res.status(404).json({ detail: 'Project tidak ditemukan.' });
      const tasks = body.tasks !== undefined ? body.tasks : JSON.parse(row.tasks_json || '[]');
      const progress = body.progressPercent !== undefined ? Math.max(0, Math.min(100, Number(body.progressPercent))) : row.progress_percent;
      const { data: updated } = await sb.from('projects').update({
        title: body.title !== undefined ? sanitizeText(body.title, 200) : row.title,
        progress_percent: progress,
        status: body.status !== undefined ? body.status : row.status,
        leader: body.leader !== undefined ? sanitizeText(body.leader, 120) : row.leader,
        deadline: body.deadline !== undefined ? sanitizeText(body.deadline, 80) : row.deadline,
        tasks_json: JSON.stringify(tasks),
      }).eq('id', projId).select('*').single();
      const { data: atts } = await sb.from('attachments').select('*').eq('module', 'project').eq('entity_id', projId);
      return res.status(200).json({
        project: {
          id: updated.id,
          title: updated.title,
          progressPercent: updated.progress_percent,
          status: updated.status,
          leader: updated.leader,
          deadline: updated.deadline,
          tasks: JSON.parse(updated.tasks_json || '[]'),
          attachments: (atts || []).map(rowToAttachment),
        },
      });
    }

    if (urlPath === '/api/notes' && method === 'POST') {
      const user = await requireUser(req, sb);
      const noteId = `note-${crypto.randomBytes(4).toString('hex')}`;
      const tsStr = nowIdStr();
      await sb.from('notes').insert({
        id: noteId,
        title: sanitizeText(body.title, 200),
        content: sanitizeText(body.content, 5000),
        category: sanitizeText(body.category, 40) || 'TEKNIS_LAB',
        author: user.name,
        author_id: user.id,
        updated_at: tsStr,
      });
      if (Array.isArray(body.attachmentIds) && body.attachmentIds.length > 0) {
        await sb.from('attachments').update({ entity_id: noteId }).in('id', body.attachmentIds).eq('module', 'catatan');
      }
      const { data: atts } = await sb.from('attachments').select('*').eq('module', 'catatan').eq('entity_id', noteId);
      return res.status(200).json({
        note: {
          id: noteId,
          title: body.title,
          content: body.content,
          category: body.category || 'TEKNIS_LAB',
          author: user.name,
          authorId: user.id,
          updatedAt: tsStr,
          attachments: (atts || []).map(rowToAttachment),
        },
      });
    }

    const noteMatch = urlPath.match(/^\/api\/notes\/([^/]+)$/);
    if (noteMatch && method === 'PUT') {
      await requireUser(req, sb);
      const noteId = noteMatch[1];
      const { data: row } = await sb.from('notes').select('*').eq('id', noteId).maybeSingle();
      if (!row) return res.status(404).json({ detail: 'Catatan tidak ditemukan.' });
      const tsStr = nowIdStr();
      await sb.from('notes').update({
        title: sanitizeText(body.title, 200),
        content: sanitizeText(body.content, 5000),
        category: sanitizeText(body.category, 40),
        updated_at: tsStr,
      }).eq('id', noteId);
      const { data: atts } = await sb.from('attachments').select('*').eq('module', 'catatan').eq('entity_id', noteId);
      return res.status(200).json({
        note: {
          id: noteId,
          title: body.title,
          content: body.content,
          category: body.category,
          author: row.author,
          authorId: row.author_id,
          updatedAt: tsStr,
          attachments: (atts || []).map(rowToAttachment),
        },
      });
    }

    if (noteMatch && method === 'DELETE') {
      await requireUser(req, sb);
      await sb.from('notes').delete().eq('id', noteMatch[1]);
      return res.status(200).json({ ok: true });
    }

    if (urlPath === '/api/documents' && method === 'POST') {
      const user = await requireUser(req, sb);
      const docId = `doc-${crypto.randomBytes(4).toString('hex')}`;
      const tsStr = nowDateStr();
      const attId = sanitizeText(body.attachmentId, 80);
      await sb.from('documents').insert({
        id: docId,
        code: sanitizeText(body.code, 60),
        title: sanitizeText(body.title, 200),
        category: sanitizeText(body.category, 40),
        format: sanitizeText(body.format, 20) || 'PDF',
        file_size: sanitizeText(body.fileSize, 30) || '1.0 MB',
        uploaded_at: tsStr,
        download_url: attId ? `/api/files/${attId}` : '',
        attachment_id: attId,
        uploaded_by: user.id,
      });
      if (attId) {
        await sb.from('attachments').update({ entity_id: docId }).eq('id', attId).eq('module', 'docs');
      }
      await logAudit(sb, 'DATA_CREATE', user.name, user.role, user.nipNik || user.username, `Menambahkan dokumen: ${body.title} (${body.code})`, 'INFO', ip);
      const { data: attRow } = attId ? await sb.from('attachments').select('*').eq('id', attId).maybeSingle() : { data: null };
      return res.status(200).json({
        document: {
          id: docId,
          code: body.code,
          title: body.title,
          category: body.category,
          format: body.format || 'PDF',
          fileSize: body.fileSize || '1.0 MB',
          uploadedAt: tsStr,
          downloadUrl: attId ? `/api/files/${attId}` : '',
          attachmentId: attId,
          attachment: attRow ? rowToAttachment(attRow) : null,
        },
      });
    }

    const docMatch = urlPath.match(/^\/api\/documents\/([^/]+)$/);
    if (docMatch && method === 'DELETE') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      const docId = docMatch[1];
      const { data: row } = await sb.from('documents').select('title').eq('id', docId).maybeSingle();
      if (!row) return res.status(404).json({ detail: 'Dokumen tidak ditemukan.' });
      await sb.from('documents').delete().eq('id', docId);
      await logAudit(sb, 'DATA_DELETE', user.name, user.role, user.nipNik || user.username, `Menghapus dokumen: ${row.title}`, 'WARNING', ip);
      return res.status(200).json({ ok: true });
    }

    if (urlPath === '/api/announcements' && method === 'POST') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      const annId = `ann-${crypto.randomBytes(4).toString('hex')}`;
      const pubAt = nowDateStr();
      const prio = ['SANGAT_PENTING', 'UMUM', 'INTERNAL'].includes(body.priority) ? body.priority : 'UMUM';
      await sb.from('announcements').insert({
        id: annId,
        title: sanitizeText(body.title, 200),
        summary: sanitizeText(body.summary, 2000),
        published_at: pubAt,
        priority: prio,
        publisher: user.name,
      });
      await logAudit(sb, 'DATA_CREATE', user.name, user.role, user.nipNik || user.username, `Menerbitkan pengumuman: ${body.title}`, 'INFO', ip);
      return res.status(200).json({
        announcement: { id: annId, title: body.title, summary: body.summary, publishedAt: pubAt, priority: prio, publisher: user.name },
      });
    }

    const annMatch = urlPath.match(/^\/api\/announcements\/([^/]+)$/);
    if (annMatch && method === 'DELETE') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_OPERASIONAL']);
      await sb.from('announcements').delete().eq('id', annMatch[1]);
      return res.status(200).json({ ok: true });
    }

    if (urlPath === '/api/chat/send' && method === 'POST') {
      const user = await requireUser(req, sb);
      const text = sanitizeText(body.text, 2000);
      const attId = sanitizeText(body.attachmentId, 80);
      if (!text && !attId) return res.status(400).json({ detail: 'Pesan atau lampiran tidak boleh kosong.' });
      if (!['CHANNEL', 'DIRECT'].includes(body.chatType)) return res.status(400).json({ detail: 'Tipe chat tidak valid.' });

      const roomId = body.chatType === 'DIRECT' ? [user.id, String(body.roomId)].sort().join('__') : String(body.roomId);
      const msgId = `msg-${crypto.randomBytes(5).toString('hex')}`;
      const tsStr = nowTimeStr();
      await sb.from('chat_messages').insert({
        id: msgId,
        chat_type: body.chatType,
        room_id: roomId,
        sender_id: user.id,
        sender_name: user.name,
        sender_avatar: user.avatarUrl,
        sender_category: user.category,
        text,
        timestamp: tsStr,
        attachment_id: attId,
        created_at: nowIso(),
      });
      if (attId) {
        await sb.from('attachments').update({ entity_id: msgId }).eq('id', attId).eq('module', 'chat');
      }
      const { data: attRow } = attId ? await sb.from('attachments').select('*').eq('id', attId).maybeSingle() : { data: null };
      return res.status(200).json({
        message: {
          id: msgId,
          senderId: user.id,
          senderName: user.name,
          senderAvatar: user.avatarUrl,
          senderCategory: user.category,
          text,
          timestamp: tsStr,
          isSelf: true,
          attachment: attRow ? rowToAttachment(attRow) : null,
        },
      });
    }

    // -----------------------------------------------------------------------
    // Super Admin Exclusive Endpoints
    // -----------------------------------------------------------------------
    if (urlPath === '/api/admin/audit-logs' && method === 'GET') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN']);
      const { data: rows } = await sb.from('audit_logs').select('*').order('iso_date', { ascending: false }).limit(250);
      return res.status(200).json({
        logs: (rows || []).map((r: any) => ({
          id: r.id,
          timestamp: r.timestamp,
          isoDate: r.iso_date,
          eventType: r.event_type,
          actorName: r.actor_name,
          actorRole: r.actor_role,
          actorNip: r.actor_nip,
          details: r.details,
          severity: r.severity,
          ipAddress: r.ip_address,
        })),
      });
    }

    if (urlPath === '/api/admin/db/stats' && method === 'GET') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN']);
      const tables = ['employees', 'divisions', 'schedules', 'projects', 'notes', 'documents', 'announcements', 'chat_messages', 'attachments', 'audit_logs'];
      const counts: Record<string, number> = {};
      await Promise.all(
        tables.map(async (t) => {
          const { count } = await sb.from(t).select('*', { count: 'exact', head: true });
          counts[t] = count || 0;
        })
      );
      const { data: attSizes } = await sb.from('attachments').select('size_bytes');
      const uploadsSizeBytes = (attSizes || []).reduce((acc: number, r: any) => acc + Number(r.size_bytes || 0), 0);
      const { data: settingsRows } = await sb.from('system_settings').select('key, value');
      const settings: Record<string, string> = {};
      for (const s of settingsRows || []) settings[s.key] = s.value;

      return res.status(200).json({
        counts,
        dbSizeBytes: 0,
        uploadsSizeBytes,
        settings,
      });
    }

    if (urlPath === '/api/admin/db/download' && method === 'GET') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN']);
      const tables = ['employees', 'divisions', 'schedules', 'projects', 'notes', 'documents', 'announcements', 'chat_messages', 'attachments', 'audit_logs', 'system_settings'];
      const dump: Record<string, any[]> = {};
      await Promise.all(
        tables.map(async (t) => {
          const { data } = await sb.from(t).select('*');
          dump[t] = data || [];
        })
      );
      await logAudit(sb, 'DB_BACKUP', user.name, user.role, user.nipNik || user.username, 'Super Admin mengunduh backup JSON database Supabase.', 'WARNING', ip);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="buspm-supabase-backup-${new Date().toISOString().slice(0, 10)}.json"`);
      return res.status(200).send(JSON.stringify(dump, null, 2));
    }

    if (urlPath === '/api/admin/settings' && method === 'PUT') {
      const user = await requireUser(req, sb);
      requireRole(user, ['SUPER_ADMIN']);
      const ts = nowIso();
      for (const [k, v] of Object.entries(body || {})) {
        if (['max_upload_mb', 'portal_name', 'senior_friendly_default'].includes(k)) {
          await sb.from('system_settings').upsert({ key: k, value: sanitizeText(v, 200), updated_at: ts });
        }
      }
      await logAudit(sb, 'SYSTEM_CONFIG', user.name, user.role, user.nipNik || user.username, `Memperbarui konfigurasi sistem: ${Object.keys(body || {}).join(', ')}`, 'WARNING', ip);
      return res.status(200).json({ ok: true });
    }

    return res.status(404).json({ detail: 'Endpoint tidak ditemukan.' });
  } catch (err: any) {
    if (err && typeof err.status === 'number') {
      return res.status(err.status).json({ detail: err.detail || 'Terjadi kesalahan.' });
    }
    return res.status(500).json({ detail: err?.message || 'Internal Server Error' });
  }
}
