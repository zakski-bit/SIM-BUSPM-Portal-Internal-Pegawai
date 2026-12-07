import React from 'react';
import {
  LayoutDashboard,
  Users,
  GitFork,
  FlaskConical,
  MessageSquare,
  Calendar,
  FileText,
  Target,
  FolderOpen,
  Megaphone,
  ExternalLink,
  ShieldCheck,
  MessageSquareWarning,
} from 'lucide-react';
import { Employee, canManageEmployees, isSuperAdmin } from '../types';

export type ActiveTab =
  | 'dashboard'
  | 'pegawai'
  | 'struktural'
  | 'divisi'
  | 'chat'
  | 'jadwal'
  | 'catatan'
  | 'project'
  | 'docs'
  | 'pengumuman'
  | 'pengaduan';

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  currentUser: Employee;
  unreadChatCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  currentUser,
  unreadChatCount = 0,
}) => {
  const canManage = canManageEmployees(currentUser.role);
  const superAdmin = isSuperAdmin(currentUser.role);

  const menuItems = [
    { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
    { id: 'pegawai', label: 'Data Pegawai', icon: Users, adminOnlyBadge: canManage ? 'Kelola' : undefined },
    { id: 'struktural', label: 'Struktur Organisasi', icon: GitFork },
    { id: 'divisi', label: 'Divisi / Lab', icon: FlaskConical },
    { id: 'chat', label: 'Chat & Diskusi', icon: MessageSquare, badge: unreadChatCount },
    { id: 'jadwal', label: 'Jadwal Kegiatan', icon: Calendar },
    { id: 'catatan', label: 'Catatan & Memo', icon: FileText },
    { id: 'project', label: 'Project Balai', icon: Target },
    { id: 'docs', label: 'Dokumen & SOP', icon: FolderOpen },
    { id: 'pengumuman', label: 'Pengumuman', icon: Megaphone },
    { id: 'pengaduan', label: 'Pengaduan Internal', icon: MessageSquareWarning },
  ];

  return (
    <aside className="w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between py-4 select-none transition-colors">
      <div className="px-3 space-y-1.5">
        <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>Menu Utama</span>
          {superAdmin ? (
            <span className="text-[11px] text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Super Admin</span>
            </span>
          ) : canManage ? (
            <span className="text-[11px] text-bpp-marine dark:text-blue-300 font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Ops</span>
            </span>
          ) : null}
        </div>

        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id as ActiveTab)}
              className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                isActive
                  ? 'bg-bpp-marine text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`} />
                <span>{item.label}</span>
              </div>

              <div className="flex items-center gap-1">
                {item.adminOnlyBadge && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded font-mono ${
                      isActive ? 'bg-white/20 text-white' : 'bg-blue-50 text-bpp-marine dark:bg-blue-950 dark:text-blue-300'
                    }`}
                  >
                    {item.adminOnlyBadge}
                  </span>
                )}
                {item.badge && item.badge > 0 ? (
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-white text-bpp-marine' : 'bg-bpp-amber text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      <div className="px-3 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-md">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-0.5">
            Balai Uji Standar PPMHKP
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
            Jl. Raya Setu No. 1, Cipayung, Jakarta Timur 13880
          </p>
          <a
            href="https://kkp.go.id"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-bpp-marine dark:text-blue-400 hover:underline"
          >
            <span>Portal Resmi KKP RI</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </aside>
  );
};
