import {
  AnnouncementItem,
  AttachmentItem,
  ChatMessage,
  Division,
  DocumentItem,
  DocumentCategory,
  InternalComplaint,
  Employee,
  NoteItem,
  ProjectItem,
  ScheduleItem,
  canManageContent,
} from '../types';
import { LOCAL_DEMO_SEED } from './localDemoSeed';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTS = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.zip',
];

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface BootstrapPayload {
  employees: Employee[];
  divisions: Division[];
  schedules: ScheduleItem[];
  scheduleCategories: DocumentCategory[];
  projects: ProjectItem[];
  notes: NoteItem[];
  noteCategories: DocumentCategory[];
  documents: DocumentItem[];
  documentCategories: DocumentCategory[];
  announcements: AnnouncementItem[];
  complaints: InternalComplaint[];
  channelMessages: Record<string, ChatMessage[]>;
  directMessages: Record<string, ChatMessage[]>;
  settings: Record<string, string>;
}

const STORAGE_KEY = 'sim_buspm_local_demo_v2';
const SESSION_KEY = 'sim_buspm_local_demo_uid';
const PASSWORDS_KEY = 'sim_buspm_local_demo_pw';
const DEFAULT_PASSWORD = 'buspm2026';
const REMOVED_DEMO_USERS = new Set(['tim.it', 'zaki.it']);
const REMOVED_DEMO_USER_IDS = new Set(['emp-sa-1', 'emp-sa-2']);

// In-memory Blob URLs for uploaded files during this browser session
const blobUrls = new Map<string, string>();
const attachmentsMap = new Map<string, AttachmentItem>();

interface DemoState extends BootstrapPayload {
  auditLogs: any[];
}

const DEFAULT_DOCUMENT_CATEGORIES: DocumentCategory[] = [
  { id: 'SOP_LAB', name: 'SOP Lab' },
  { id: 'ISO_17025', name: 'ISO 17025' },
  { id: 'SK_STRUKTURAL', name: 'SK Struktural' },
  { id: 'REGULASI_PNBP', name: 'Regulasi PNBP' },
];

const DEFAULT_NOTE_CATEGORIES: DocumentCategory[] = [
  { id: 'TEKNIS_LAB', name: 'Teknis Pengujian Lab' },
  { id: 'NOTULENSI', name: 'Notulensi Rapat' },
  { id: 'MEMO', name: 'Memo Kedinasan' },
];

const DEFAULT_SCHEDULE_CATEGORIES: DocumentCategory[] = [
  { id: 'RAPAT', name: 'Rapat' },
  { id: 'UJI_LAB', name: 'Uji Lab' },
  { id: 'AUDIT_ISO', name: 'Audit ISO' },
  { id: 'TOWN_HALL', name: 'Town Hall' },
];

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const state = JSON.parse(raw) as DemoState;
      state.documentCategories ||= [...DEFAULT_DOCUMENT_CATEGORIES];
      state.noteCategories ||= [...DEFAULT_NOTE_CATEGORIES];
      state.scheduleCategories ||= [...DEFAULT_SCHEDULE_CATEGORIES];
      state.complaints ||= [];
      return removeRetiredDemoAccounts(state);
    }
  } catch {
    // ignore corrupted storage
  }
  const initial: DemoState = {
    ...(JSON.parse(JSON.stringify(LOCAL_DEMO_SEED)) as BootstrapPayload),
    documentCategories: [...DEFAULT_DOCUMENT_CATEGORIES],
    noteCategories: [...DEFAULT_NOTE_CATEGORIES],
    scheduleCategories: [...DEFAULT_SCHEDULE_CATEGORIES],
    complaints: [],
    auditLogs: [
      {
        id: 'log-demo-1',
        timestamp: new Date().toLocaleString('id-ID'),
        isoDate: new Date().toISOString(),
        eventType: 'SYSTEM_INIT',
        actorName: 'Local Demo Mode',
        actorRole: 'SUPER_ADMIN',
        actorNip: '-',
        details: 'Mode Demo Lokal aktif (43 pegawai, tanpa database).',
        severity: 'INFO',
        ipAddress: '127.0.0.1',
      },
    ],
  };
  saveState(initial);
  return removeRetiredDemoAccounts(initial);
}

function removeRetiredDemoAccounts(state: DemoState): DemoState {
  const before = state.employees.length;
  state.employees = state.employees.filter(
    (employee) => !REMOVED_DEMO_USERS.has(employee.username.toLowerCase()) && !REMOVED_DEMO_USER_IDS.has(employee.id)
  );

  if (state.employees.length !== before) saveState(state);

  const passwordMap = loadPasswords();
  let passwordMapChanged = false;
  for (const id of REMOVED_DEMO_USER_IDS) {
    if (Object.prototype.hasOwnProperty.call(passwordMap, id)) {
      delete passwordMap[id];
      passwordMapChanged = true;
    }
  }
  if (passwordMapChanged) savePasswords(passwordMap);

  if (REMOVED_DEMO_USER_IDS.has(localStorage.getItem(SESSION_KEY) || '')) {
    localStorage.removeItem(SESSION_KEY);
  }
  try {
    const legacyUser = JSON.parse(localStorage.getItem('buspm_session_user') || 'null') as Partial<Employee> | null;
    if (legacyUser && (
      REMOVED_DEMO_USERS.has((legacyUser.username || '').toLowerCase()) ||
      REMOVED_DEMO_USER_IDS.has(legacyUser.id || '')
    )) {
      localStorage.removeItem('buspm_session_user');
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    localStorage.removeItem('buspm_session_user');
  }

  return state;
}

function saveState(state: DemoState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function loadPasswords(): Record<string, string> {
  try {
    const raw = localStorage.getItem(PASSWORDS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {
    // ignore
  }
  return {};
}

function savePasswords(map: Record<string, string>): void {
  try {
    localStorage.setItem(PASSWORDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function normalizeNip(val: string): string {
  return val.replace(/\s+/g, '').trim();
}

function resolveLegacyDemoUser(state: DemoState): Employee | undefined {
  try {
    const raw = localStorage.getItem('buspm_session_user');
    if (!raw) return undefined;
    const legacy = JSON.parse(raw) as Partial<Employee>;
    const legNip = normalizeNip(legacy.nipNik || '');
    const legName = (legacy.name || '').toLowerCase();
    const matched =
      (legacy.username && state.employees.find((e) => e.username.toLowerCase() === legacy.username?.toLowerCase())) ||
      (legNip && state.employees.find((e) => normalizeNip(e.nipNik) === legNip)) ||
      (legName && state.employees.find((e) => e.name.toLowerCase().includes(legName.split(',')[0].trim()))) ||
      (legacy.id && state.employees.find((e) => e.id === legacy.id));
    if (matched) {
      localStorage.setItem(SESSION_KEY, matched.id);
      return matched;
    }
  } catch {
    // ignore malformed legacy session
  }
  return undefined;
}

function getCurrentUserOrThrow(state: DemoState): Employee {
  const uid = localStorage.getItem(SESSION_KEY);
  const emp = (uid ? state.employees.find((e) => e.id === uid) : undefined) || resolveLegacyDemoUser(state);
  if (!emp) throw new Error('Sesi tidak ditemukan. Silakan login kembali.');
  return emp;
}

export const api = {
  login: async (identifier: string, password: string): Promise<{ user: Employee }> => {
    const state = loadState();
    const ident = identifier.trim();
    const identLower = ident.toLowerCase();
    const identNip = normalizeNip(ident);

    const emp = state.employees.find(
      (e) =>
        e.username.toLowerCase() === identLower ||
        (identNip && normalizeNip(e.nipNik) === identNip)
    );
    const pwMap = loadPasswords();
    const expectedPw = emp ? pwMap[emp.id] || DEFAULT_PASSWORD : '';
    if (!emp || password !== expectedPw) {
      throw new Error('NIP/Username atau password yang Anda masukkan salah.');
    }
    localStorage.setItem(SESSION_KEY, emp.id);
    return { user: emp };
  },

  logout: async (): Promise<{ ok: boolean }> => {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('buspm_session_user');
    return { ok: true };
  },

  me: async (): Promise<{ user: Employee }> => {
    const state = loadState();
    return { user: getCurrentUserOrThrow(state) };
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    const pwMap = loadPasswords();
    const currentExpected = pwMap[user.id] || DEFAULT_PASSWORD;
    if (currentPassword !== currentExpected) {
      throw new Error('Password saat ini tidak sesuai.');
    }
    if (newPassword.length < 6) {
      throw new Error('Password baru minimal 6 karakter.');
    }
    pwMap[user.id] = newPassword;
    savePasswords(pwMap);
    user.mustChangePassword = false;
    saveState(state);
    return { ok: true };
  },

  updateProfile: async (data: { email?: string; phone?: string; status?: string }): Promise<{ user: Employee }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    if (data.email !== undefined) user.email = data.email;
    if (data.phone !== undefined) user.phone = data.phone;
    if (data.status !== undefined) user.status = data.status as Employee['status'];
    saveState(state);
    return { user };
  },

  bootstrap: async (): Promise<BootstrapPayload> => {
    const state = loadState();
    getCurrentUserOrThrow(state);
    return {
      employees: state.employees,
      divisions: state.divisions,
      schedules: state.schedules,
      scheduleCategories: state.scheduleCategories,
      projects: state.projects,
      notes: state.notes,
      noteCategories: state.noteCategories,
      documents: state.documents,
      documentCategories: state.documentCategories,
      announcements: state.announcements,
      complaints: state.complaints,
      channelMessages: state.channelMessages,
      directMessages: state.directMessages,
      settings: state.settings,
    };
  },

  createEmployee: async (data: Partial<Employee>): Promise<{ employee: Employee }> => {
    const state = loadState();
    const uname = (data.username || '').trim().toLowerCase().replace(/\s+/g, '.');
    if (!uname || !data.name?.trim()) {
      throw new Error('Username dan nama lengkap wajib diisi.');
    }
    if (state.employees.some((e) => e.username.toLowerCase() === uname)) {
      throw new Error(`Username '${uname}' sudah digunakan.`);
    }
    const category =
      data.category === 'NON_ASN' || data.category === 'MAGANG' || data.category === 'SATUAN_PENGAMAN'
        ? data.category
        : 'ASN';
    const role = category === 'MAGANG' ? 'USER' : data.role || 'USER';
    const newEmp: Employee = {
      id: `emp-${Date.now().toString(36)}`,
      noUrut: state.employees.length + 1,
      nipNik: data.nipNik || '-',
      username: uname,
      name: data.name.trim(),
      category,
      role,
      jobTitle: data.jobTitle || '-',
      divisionId: data.divisionId || 'div-tu',
      divisionName: data.divisionName || 'Subbagian Tata Usaha',
      email: data.email || `${uname}@kkp.go.id`,
      phone: data.phone || '-',
      status: data.status || 'AKTIF',
      avatarUrl: data.avatarUrl || '',
      birthDate: data.birthDate || '',
      nextSalaryReviewDate: data.nextSalaryReviewDate || '',
      monthlySalary: typeof data.monthlySalary === 'number' ? data.monthlySalary : undefined,
      salaryNote: data.salaryNote || '',
      verificationNote: data.verificationNote || '✓',
      mustChangePassword: true,
    };
    state.employees.push(newEmp);
    saveState(state);
    return { employee: newEmp };
  },

  updateEmployee: async (id: string, data: Partial<Employee>): Promise<{ employee: Employee }> => {
    const state = loadState();
    const target = state.employees.find((e) => e.id === id);
    if (!target) throw new Error('Pegawai tidak ditemukan.');
    const nextCategory = data.category || target.category;
    Object.assign(target, data, {
      category: nextCategory,
      role: nextCategory === 'MAGANG' ? 'USER' : data.role || target.role,
    });
    saveState(state);
    return { employee: target };
  },

  deleteEmployee: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    state.employees = state.employees.filter((e) => e.id !== id);
    saveState(state);
    return { ok: true };
  },

  resetEmployeePassword: async (id: string): Promise<{ ok: boolean }> => {
    const pwMap = loadPasswords();
    delete pwMap[id];
    savePasswords(pwMap);
    return { ok: true };
  },

  uploadFile: async (
    file: File,
    module: 'chat' | 'project' | 'catatan' | 'docs',
    entityId = ''
  ): Promise<AttachmentItem> => {
    const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXTS.includes(ext)) {
      throw new Error(
        `Format file "${ext}" tidak diizinkan. Gunakan PDF, Word, Excel, PowerPoint, PNG/JPG, TXT, CSV, atau ZIP.`
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error(`Ukuran file (${formatFileSize(file.size)}) melebihi batas maksimal 10 MB.`);
    }
    if (file.size === 0) {
      throw new Error('File kosong tidak dapat diunggah.');
    }

    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    const id = `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const url = URL.createObjectURL(file);
    blobUrls.set(id, url);

    const attachment: AttachmentItem = {
      id,
      module,
      entityId,
      originalName: file.name,
      relativePath: file.webkitRelativePath || file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      uploadedBy: user.name,
      createdAt: new Date().toISOString(),
      url,
    };
    attachmentsMap.set(id, attachment);
    return attachment;
  },

  addSchedule: async (data: Omit<ScheduleItem, 'id'>): Promise<{ schedule: ScheduleItem }> => {
    const state = loadState();
    const schedule: ScheduleItem = { ...data, id: `sch-${Date.now().toString(36)}` };
    state.schedules.unshift(schedule);
    saveState(state);
    return { schedule };
  },

  deleteSchedule: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    state.schedules = state.schedules.filter((s) => s.id !== id);
    saveState(state);
    return { ok: true };
  },

  addScheduleCategory: async (name: string): Promise<{ category: DocumentCategory }> => {
    const state = loadState();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Nama kategori wajib diisi.');
    if (state.scheduleCategories.some((category) => category.name.toLocaleLowerCase('id') === cleanName.toLocaleLowerCase('id'))) {
      throw new Error('Nama kategori sudah digunakan.');
    }
    const category = { id: `sched-cat-${Date.now().toString(36)}`, name: cleanName };
    state.scheduleCategories.push(category);
    saveState(state);
    return { category };
  },

  deleteScheduleCategory: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    if (state.schedules.some((schedule) => schedule.category === id)) {
      throw new Error('Kategori masih dipakai jadwal. Hapus atau ubah jadwalnya terlebih dahulu.');
    }
    state.scheduleCategories = state.scheduleCategories.filter((category) => category.id !== id);
    saveState(state);
    return { ok: true };
  },

  addProject: async (data: {
    title: string;
    leader: string;
    deadline: string;
    status?: string;
    tasks?: any[];
    attachmentIds?: string[];
  }): Promise<{ project: ProjectItem }> => {
    const state = loadState();
    const tasks = data.tasks || [];
    const done = tasks.filter((t: any) => t.completed).length;
    const progressPercent = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
    const attachments = (data.attachmentIds || [])
      .map((id) => attachmentsMap.get(id))
      .filter((a): a is AttachmentItem => Boolean(a));
    const project: ProjectItem = {
      id: `proj-${Date.now().toString(36)}`,
      title: data.title,
      leader: data.leader,
      deadline: data.deadline,
      status: (data.status as ProjectItem['status']) || 'BERJALAN',
      progressPercent,
      tasks,
      attachments,
    };
    state.projects.unshift(project);
    saveState(state);
    return { project };
  },

  deleteProject: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    if (!state.projects.some((project) => project.id === id)) throw new Error('Proyek tidak ditemukan.');
    state.projects = state.projects.filter((project) => project.id !== id);
    saveState(state);
    return { ok: true };
  },

  updateProject: async (id: string, data: Partial<ProjectItem>): Promise<{ project: ProjectItem }> => {
    const state = loadState();
    const target = state.projects.find((p) => p.id === id);
    if (!target) throw new Error('Proyek tidak ditemukan.');
    Object.assign(target, data);
    saveState(state);
    return { project: target };
  },

  addNote: async (data: {
    title: string;
    content: string;
    category: string;
    attachmentIds?: string[];
  }): Promise<{ note: NoteItem }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    if (!state.noteCategories.some((noteCategory) => noteCategory.id === data.category)) {
      throw new Error('Pilih kategori catatan yang tersedia.');
    }
    const attachments = (data.attachmentIds || [])
      .map((id) => attachmentsMap.get(id))
      .filter((a): a is AttachmentItem => Boolean(a));
    const note: NoteItem = {
      id: `note-${Date.now().toString(36)}`,
      title: data.title,
      content: data.content,
      category: data.category,
      author: user.name,
      updatedAt: 'Baru saja',
      attachments,
    };
    state.notes.unshift(note);
    saveState(state);
    return { note };
  },

  updateNote: async (id: string, data: { title: string; content: string; category: string }): Promise<{ note: NoteItem }> => {
    const state = loadState();
    const target = state.notes.find((n) => n.id === id);
    if (!target) throw new Error('Catatan tidak ditemukan.');
    if (!state.noteCategories.some((noteCategory) => noteCategory.id === data.category)) {
      throw new Error('Pilih kategori catatan yang tersedia.');
    }
    target.title = data.title;
    target.content = data.content;
    target.category = data.category;
    target.updatedAt = 'Baru saja';
    saveState(state);
    return { note: target };
  },

  deleteNote: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    state.notes = state.notes.filter((n) => n.id !== id);
    saveState(state);
    return { ok: true };
  },

  addNoteCategory: async (name: string): Promise<{ category: DocumentCategory }> => {
    const state = loadState();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Nama kategori wajib diisi.');
    if (cleanName.length > 40) throw new Error('Nama kategori maksimal 40 karakter.');
    if (state.noteCategories.some((category) => category.name.toLocaleLowerCase('id') === cleanName.toLocaleLowerCase('id'))) {
      throw new Error('Nama kategori sudah digunakan.');
    }
    const category = {
      id: `note-cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
    };
    state.noteCategories.push(category);
    saveState(state);
    return { category };
  },

  deleteNoteCategory: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    if (!state.noteCategories.some((category) => category.id === id)) throw new Error('Kategori tidak ditemukan.');
    if (state.notes.some((note) => note.category === id)) {
      throw new Error('Kategori masih dipakai catatan. Pindahkan catatannya terlebih dahulu.');
    }
    state.noteCategories = state.noteCategories.filter((category) => category.id !== id);
    saveState(state);
    return { ok: true };
  },

  addDocument: async (data: {
    code: string;
    title: string;
    category: string;
    format: string;
    fileSize: string;
    attachmentId?: string;
    accessPin?: string;
  }): Promise<{ document: DocumentItem }> => {
    const state = loadState();
    const att = data.attachmentId ? attachmentsMap.get(data.attachmentId) || null : null;
    const doc: DocumentItem = {
      id: `doc-${Date.now().toString(36)}`,
      code: data.code,
      title: data.title,
      category: data.category as DocumentItem['category'],
      format: data.format as DocumentItem['format'],
      fileSize: data.fileSize,
      uploadedAt: 'Hari ini',
      downloadUrl: att ? att.url : '',
      attachmentId: data.attachmentId || '',
      attachment: att,
      accessPin: (data.accessPin || '').trim() || undefined,
    };
    state.documents.unshift(doc);
    saveState(state);
    return { document: doc };
  },

  deleteDocument: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    state.documents = state.documents.filter((d) => d.id !== id);
    saveState(state);
    return { ok: true };
  },

  addDocumentCategory: async (name: string): Promise<{ category: DocumentCategory }> => {
    const state = loadState();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Nama folder wajib diisi.');
    if (state.documentCategories.some((category) => category.name.toLocaleLowerCase('id') === cleanName.toLocaleLowerCase('id'))) {
      throw new Error('Nama folder sudah digunakan.');
    }
    const category = { id: `folder-${Date.now().toString(36)}`, name: cleanName };
    state.documentCategories.push(category);
    saveState(state);
    return { category };
  },

  deleteDocumentCategory: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    if (state.documents.some((document) => document.category === id)) {
      throw new Error('Folder masih berisi dokumen. Hapus atau pindahkan dokumen terlebih dahulu.');
    }
    state.documentCategories = state.documentCategories.filter((category) => category.id !== id);
    saveState(state);
    return { ok: true };
  },

  addComplaint: async (data: { title: string; category: string; details: string; attachmentDataUrl?: string; attachmentName?: string }): Promise<{ complaint: InternalComplaint }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    const complaint: InternalComplaint = {
      id: `complaint-${Date.now().toString(36)}`,
      title: data.title.trim(),
      category: data.category,
      details: data.details.trim(),
      authorId: user.id,
      authorName: user.name,
      createdAt: new Date().toLocaleString('id-ID'),
      attachmentDataUrl: data.attachmentDataUrl,
      attachmentName: data.attachmentName,
    };
    if (!complaint.title || !complaint.details) throw new Error('Judul dan kronologi wajib diisi.');
    state.complaints.unshift(complaint);
    saveState(state);
    return { complaint };
  },

  deleteComplaint: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    const target = state.complaints.find((complaint) => complaint.id === id);
    if (!target) throw new Error('Pengaduan tidak ditemukan.');
    if (!canManageContent(user.role) && target.authorId !== user.id) {
      throw new Error('Anda tidak berhak menghapus pengaduan ini.');
    }
    state.complaints = state.complaints.filter((complaint) => complaint.id !== id);
    saveState(state);
    return { ok: true };
  },

  addAnnouncement: async (data: {
    title: string;
    summary: string;
    priority: string;
  }): Promise<{ announcement: AnnouncementItem }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    const announcement: AnnouncementItem = {
      id: `ann-${Date.now().toString(36)}`,
      title: data.title,
      summary: data.summary,
      priority: data.priority as AnnouncementItem['priority'],
      publishedAt: 'Hari ini',
      publisher: user.name,
    };
    state.announcements.unshift(announcement);
    saveState(state);
    return { announcement };
  },

  deleteAnnouncement: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadState();
    state.announcements = state.announcements.filter((a) => a.id !== id);
    saveState(state);
    return { ok: true };
  },

  sendChat: async (data: {
    chatType: 'CHANNEL' | 'DIRECT';
    roomId: string;
    text: string;
    attachmentId?: string;
  }): Promise<{ message: ChatMessage }> => {
    const state = loadState();
    const user = getCurrentUserOrThrow(state);
    const att = data.attachmentId ? attachmentsMap.get(data.attachmentId) || null : null;
    const message: ChatMessage = {
      id: `msg-${Date.now().toString(36)}`,
      senderId: user.id,
      senderName: user.name,
      senderAvatar: user.avatarUrl,
      senderCategory: user.category,
      text: data.text,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      isSelf: true,
      attachment: att,
    };
    if (data.chatType === 'CHANNEL') {
      state.channelMessages[data.roomId] = state.channelMessages[data.roomId] || [];
      state.channelMessages[data.roomId].push(message);
    } else {
      state.directMessages[data.roomId] = state.directMessages[data.roomId] || [];
      state.directMessages[data.roomId].push(message);
    }
    saveState(state);
    return { message };
  },

  getAuditLogs: async (): Promise<{ logs: any[] }> => {
    const state = loadState();
    return { logs: state.auditLogs };
  },

  getDbStats: async () => {
    const state = loadState();
    return {
      counts: {
        employees: state.employees.length,
        divisions: state.divisions.length,
        schedules: state.schedules.length,
        projects: state.projects.length,
        notes: state.notes.length,
        documents: state.documents.length,
        announcements: state.announcements.length,
        audit_logs: state.auditLogs.length,
      },
      dbSizeBytes: 0,
      uploadsSizeBytes: Array.from(attachmentsMap.values()).reduce((s, a) => s + a.sizeBytes, 0),
      settings: state.settings,
    };
  },

  updateSettings: async (settings: Record<string, string>): Promise<{ ok: boolean }> => {
    const state = loadState();
    Object.assign(state.settings, settings);
    saveState(state);
    return { ok: true };
  },
};
