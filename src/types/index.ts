export type EmployeeStatus = 'AKTIF' | 'CUTI' | 'DINAS_LUAR' | 'IZIN';
export type EmployeeCategory = 'ASN' | 'NON_ASN' | 'MAGANG' | 'SATUAN_PENGAMAN';
export type UserRole = 'SUPER_ADMIN' | 'ADMIN_OPERASIONAL' | 'USER';

export interface AttachmentItem {
  id: string;
  module: 'chat' | 'project' | 'catatan' | 'docs';
  entityId: string;
  originalName: string;
  relativePath?: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
  url: string;
}

export interface Employee {
  id: string;
  noUrut?: number;
  nipNik: string;
  username: string;
  name: string;
  category: EmployeeCategory;
  role: UserRole;
  jobTitle: string;
  divisionId: string;
  divisionName: string;
  email: string;
  phone: string;
  status: EmployeeStatus;
  avatarUrl: string;
  birthDate?: string;
  nextSalaryReviewDate?: string;
  monthlySalary?: number;
  salaryNote?: string;
  verificationNote?: string;
  mustChangePassword?: boolean;
}

export interface Division {
  id: string;
  code: string;
  name: string;
  description: string;
  headName: string;
  headNip: string;
  dailyCapacity: number;
  totalPersonnel: number;
  imageUrl: string;
  keyInstruments: string[];
}

export interface ScheduleItem {
  id: string;
  title: string;
  dateStr: string;
  timeStr: string;
  fullDateTime: string;
  location: string;
  category: string;
  organizer: string;
}

export interface ProjectTask {
  id: string;
  text: string;
  completed: boolean;
  issue?: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  progressPercent: number;
  status: 'PERENCANAAN' | 'BERJALAN' | 'SELESAI';
  leader: string;
  deadline: string;
  tasks: ProjectTask[];
  attachments?: AttachmentItem[];
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  author: string;
  authorId?: string;
  updatedAt: string;
  attachments?: AttachmentItem[];
}

export interface ChatMessage {
  id: string;
  senderId?: string;
  senderName: string;
  senderAvatar: string;
  senderCategory: EmployeeCategory;
  text: string;
  timestamp: string;
  isSelf?: boolean;
  attachment?: AttachmentItem | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  summary: string;
  publishedAt: string;
  priority: 'SANGAT_PENTING' | 'UMUM' | 'INTERNAL';
  publisher: string;
}

export interface DocumentItem {
  id: string;
  code: string;
  title: string;
  category: string;
  format: 'PDF' | 'DOCX' | 'XLSX' | 'PNG' | 'JPG' | 'ZIP' | 'TXT';
  fileSize: string;
  uploadedAt: string;
  downloadUrl: string;
  attachmentId?: string;
  attachment?: AttachmentItem | null;
  accessPin?: string;
}

export interface DocumentCategory {
  id: string;
  name: string;
}

export interface InternalComplaint {
  id: string;
  title: string;
  category: string;
  details: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
}

// 3-Role Access Control Helpers
export const isSuperAdmin = (role: UserRole): boolean => role === 'SUPER_ADMIN';

export const canManageEmployees = (role: UserRole): boolean =>
  role === 'SUPER_ADMIN' || role === 'ADMIN_OPERASIONAL';

export const canManageContent = (role: UserRole): boolean =>
  role === 'SUPER_ADMIN' || role === 'ADMIN_OPERASIONAL';

export const getCategoryLabel = (category: EmployeeCategory): string => {
  switch (category) {
    case 'NON_ASN':
      return 'Non-ASN';
    case 'MAGANG':
      return 'Magang';
    case 'SATUAN_PENGAMAN':
      return 'Satuan Pengaman & Operasional';
    default:
      return 'ASN';
  }
};

export const getRoleLabel = (role: UserRole): string => {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin (IT)';
    case 'ADMIN_OPERASIONAL':
      return 'Admin Operasional';
    default:
      return 'User (Pegawai)';
  }
};
