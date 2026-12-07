import {
  AnnouncementItem,
  AttachmentItem,
  ChatMessage,
  Division,
  DocumentItem,
  Employee,
  NoteItem,
  ProjectItem,
  ScheduleItem,
} from '../types';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTS = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.csv', '.png', '.jpg', '.jpeg', '.webp', '.zip'
];

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let msg = `Terjadi kesalahan (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = data.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}

export interface BootstrapPayload {
  employees: Employee[];
  divisions: Division[];
  schedules: ScheduleItem[];
  projects: ProjectItem[];
  notes: NoteItem[];
  documents: DocumentItem[];
  announcements: AnnouncementItem[];
  channelMessages: Record<string, ChatMessage[]>;
  directMessages: Record<string, ChatMessage[]>;
  settings: Record<string, string>;
}

export const api = {
  login: (identifier: string, password: string) =>
    request<{ user: Employee }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () =>
    request<{ user: Employee }>('/api/auth/me'),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  updateProfile: (data: { email?: string; phone?: string; status?: string }) =>
    request<{ user: Employee }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  bootstrap: () => request<BootstrapPayload>('/api/bootstrap'),

  createEmployee: (data: Partial<Employee>) =>
    request<{ employee: Employee }>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateEmployee: (id: string, data: Partial<Employee>) =>
    request<{ employee: Employee }>(`/api/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteEmployee: (id: string) =>
    request<{ ok: boolean }>(`/api/employees/${id}`, { method: 'DELETE' }),

  resetEmployeePassword: (id: string) =>
    request<{ ok: boolean }>(`/api/employees/${id}/reset-password`, { method: 'POST' }),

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
      throw new Error(
        `Ukuran file (${formatFileSize(file.size)}) melebihi batas maksimal 10 MB.`
      );
    }
    if (file.size === 0) {
      throw new Error('File kosong tidak dapat diunggah.');
    }

    // Prefer signed Supabase Storage upload (supports up to 10 MB on Vercel),
    // falling back seamlessly to multipart /api/upload for local FastAPI server.
    const signRes = await fetch('/api/upload/sign', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        sizeBytes: file.size,
        module,
        entityId,
      }),
    });
    if (signRes.ok) {
      const signed = await signRes.json();
      const putRes = await fetch(signed.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': signed.mimeType || file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Gagal mengunggah berkas ke penyimpanan Supabase.');
      }
      const compRes = await request<{ attachment: AttachmentItem }>('/api/upload/complete', {
        method: 'POST',
        body: JSON.stringify({
          attId: signed.attId,
          module,
          entityId,
          originalName: signed.originalName,
          storedName: signed.storedName,
          sizeBytes: file.size,
        }),
      });
      return compRes.attachment;
    }
    if (signRes.status !== 404 && signRes.status !== 405) {
      let msg = `Gagal menyiapkan upload (${signRes.status})`;
      try {
        const d = await signRes.json();
        if (d?.detail) msg = d.detail;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('module', module);
    formData.append('entity_id', entityId);

    const res = await request<{ attachment: AttachmentItem }>('/api/upload', {
      method: 'POST',
      body: formData,
    });
    return res.attachment;
  },

  addSchedule: (data: Omit<ScheduleItem, 'id'>) =>
    request<{ schedule: ScheduleItem }>('/api/schedules', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteSchedule: (id: string) =>
    request<{ ok: boolean }>(`/api/schedules/${id}`, { method: 'DELETE' }),

  addProject: (data: {
    title: string;
    leader: string;
    deadline: string;
    status?: string;
    tasks?: any[];
    attachmentIds?: string[];
  }) =>
    request<{ project: ProjectItem }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProject: (id: string, data: Partial<ProjectItem>) =>
    request<{ project: ProjectItem }>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  addNote: (data: {
    title: string;
    content: string;
    category: string;
    attachmentIds?: string[];
  }) =>
    request<{ note: NoteItem }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateNote: (id: string, data: { title: string; content: string; category: string }) =>
    request<{ note: NoteItem }>(`/api/notes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteNote: (id: string) =>
    request<{ ok: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),

  addDocument: (data: {
    code: string;
    title: string;
    category: string;
    format: string;
    fileSize: string;
    attachmentId?: string;
  }) =>
    request<{ document: DocumentItem }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/documents/${id}`, { method: 'DELETE' }),

  addAnnouncement: (data: { title: string; summary: string; priority: string }) =>
    request<{ announcement: AnnouncementItem }>('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteAnnouncement: (id: string) =>
    request<{ ok: boolean }>(`/api/announcements/${id}`, { method: 'DELETE' }),

  sendChat: (data: {
    chatType: 'CHANNEL' | 'DIRECT';
    roomId: string;
    text: string;
    attachmentId?: string;
  }) =>
    request<{ message: ChatMessage }>('/api/chat/send', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Super Admin Only
  getAuditLogs: () => request<{ logs: any[] }>('/api/admin/audit-logs'),
  getDbStats: () =>
    request<{
      counts: Record<string, number>;
      dbSizeBytes: number;
      uploadsSizeBytes: number;
      settings: Record<string, string>;
    }>('/api/admin/db/stats'),
  updateSettings: (settings: Record<string, string>) =>
    request<{ ok: boolean }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
};
