import React, { useState, useRef, useEffect } from 'react';
import {
  Sun,
  Moon,
  LogOut,
  Search,
  ChevronDown,
  X,
  FileText,
  Calendar,
  BookOpen,
  Target,
  FlaskConical,
  ShieldAlert,
  Database,
  KeyRound,
  Type,
  Users,
} from 'lucide-react';
import {
  Employee,
  isSuperAdmin,
  getRoleLabel,
  DocumentItem,
  ScheduleItem,
  NoteItem,
  ProjectItem,
  Division,
} from '../types';
import { ActiveTab } from './Sidebar';

interface NavbarProps {
  currentUser: Employee;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  isSeniorMode: boolean;
  onToggleSeniorMode: () => void;
  onLogout: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenAccountModal: () => void;
  onOpenAuditLog?: () => void;
  onOpenDatabaseModal?: () => void;
  employees?: Employee[];
  documents?: DocumentItem[];
  schedules?: ScheduleItem[];
  notes?: NoteItem[];
  projects?: ProjectItem[];
  divisions?: Division[];
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  isDarkMode,
  onToggleDarkMode,
  isSeniorMode,
  onToggleSeniorMode,
  onLogout,
  searchQuery,
  onSearchChange,
  onNavigateTab,
  onOpenAccountModal,
  onOpenAuditLog,
  onOpenDatabaseModal,
  employees = [],
  documents = [],
  schedules = [],
  notes = [],
  projects = [],
  divisions = [],
}) => {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const superAdmin = isSuperAdmin(currentUser.role);

  const query = searchQuery.trim().toLowerCase();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const matchedEmployees = query
    ? employees.filter(
        (e) =>
          e.name.toLowerCase().includes(query) ||
          e.jobTitle.toLowerCase().includes(query) ||
          e.nipNik.toLowerCase().includes(query) ||
          e.username.toLowerCase().includes(query) ||
          e.divisionName.toLowerCase().includes(query)
      )
    : [];

  const matchedDocs = query
    ? documents.filter(
        (d) =>
          d.title.toLowerCase().includes(query) ||
          d.code.toLowerCase().includes(query) ||
          d.category.toLowerCase().includes(query)
      )
    : [];

  const matchedSchedules = query
    ? schedules.filter(
        (s) =>
          s.title.toLowerCase().includes(query) ||
          s.location.toLowerCase().includes(query) ||
          s.organizer.toLowerCase().includes(query)
      )
    : [];

  const matchedNotes = query
    ? notes.filter(
        (n) =>
          n.title.toLowerCase().includes(query) ||
          n.content.toLowerCase().includes(query) ||
          n.author.toLowerCase().includes(query)
      )
    : [];

  const matchedProjects = query
    ? projects.filter(
        (p) =>
          p.title.toLowerCase().includes(query) ||
          p.leader.toLowerCase().includes(query)
      )
    : [];

  const matchedDivisions = query
    ? divisions.filter(
        (d) =>
          d.name.toLowerCase().includes(query) ||
          d.description.toLowerCase().includes(query)
      )
    : [];

  const totalMatches =
    matchedEmployees.length +
    matchedDocs.length +
    matchedSchedules.length +
    matchedNotes.length +
    matchedProjects.length +
    matchedDivisions.length;

  const handleSelectResult = (tab: ActiveTab) => {
    onNavigateTab(tab);
    setIsSearchFocused(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between min-h-[68px] py-2 gap-3">
          {/* Logo & Agency Identity */}
          <div
            onClick={() => onNavigateTab('dashboard')}
            className="flex items-center gap-3 shrink-0 cursor-pointer"
          >
            <img src="/logo-bppmhkp.png" alt="Logo Resmi BPP MHKP" className="h-11 w-auto object-contain" />
            <div className="hidden sm:block h-7 w-px bg-slate-200 dark:bg-slate-700" />
            <div className="hidden sm:flex flex-col">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <span className="text-bpp-marine dark:text-blue-400">SIM-BUSPM</span>
                <span className="text-[11px] font-bold px-2 py-0.5 bg-blue-50 dark:bg-blue-950 text-bpp-marine dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded">
                  BPP MHKP
                </span>
              </div>
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Balai Uji Standar PPMHKP Jakarta
              </span>
            </div>
          </div>

          {/* Global Search Bar */}
          <div ref={searchContainerRef} className="flex-1 max-w-md hidden md:block relative">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setIsSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setIsSearchFocused(false);
                }}
                placeholder="Cari nama pegawai, NIP, jadwal, dokumen..."
                className="w-full min-h-[42px] pl-10 pr-9 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white placeholder-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Hapus pencarian"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {isSearchFocused && query.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl z-50 max-h-[440px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/80 text-xs flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    Hasil untuk <strong>"{searchQuery}"</strong> ({totalMatches} ditemukan)
                  </span>
                  <span className="text-[11px] font-mono">Esc untuk tutup</span>
                </div>

                {totalMatches === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    Tidak ada hasil yang cocok dengan "{searchQuery}".
                  </div>
                ) : (
                  <div className="p-2.5 space-y-3 text-sm">
                    {matchedEmployees.length > 0 && (
                      <div>
                        <div className="text-xs font-bold text-slate-500 uppercase px-2 py-1 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" />
                          <span>Pegawai ({matchedEmployees.length})</span>
                        </div>
                        {matchedEmployees.slice(0, 5).map((e) => (
                          <button
                            key={e.id}
                            onClick={() => handleSelectResult('pegawai')}
                            className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{e.name}</span>
                            <span className="text-xs text-slate-500">{e.jobTitle}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {matchedDocs.length > 0 && (
                      <div>
                        <div className="text-xs font-bold text-slate-500 uppercase px-2 py-1 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" />
                          <span>Dokumen ({matchedDocs.length})</span>
                        </div>
                        {matchedDocs.slice(0, 4).map((d) => (
                          <button
                            key={d.id}
                            onClick={() => handleSelectResult('docs')}
                            className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 block cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{d.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {matchedSchedules.length > 0 && (
                      <div>
                        <div className="text-xs font-bold text-slate-500 uppercase px-2 py-1 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Jadwal ({matchedSchedules.length})</span>
                        </div>
                        {matchedSchedules.slice(0, 3).map((s) => (
                          <button
                            key={s.id}
                            onClick={() => handleSelectResult('jadwal')}
                            className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 block cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{s.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {matchedNotes.length > 0 && (
                      <div>
                        <div className="text-xs font-bold text-slate-500 uppercase px-2 py-1 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Catatan ({matchedNotes.length})</span>
                        </div>
                        {matchedNotes.slice(0, 3).map((n) => (
                          <button
                            key={n.id}
                            onClick={() => handleSelectResult('catatan')}
                            className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 block cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{n.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {matchedProjects.length > 0 && (
                      <div>
                        <div className="text-xs font-bold text-slate-500 uppercase px-2 py-1 flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5" />
                          <span>Project ({matchedProjects.length})</span>
                        </div>
                        {matchedProjects.slice(0, 3).map((p) => (
                          <button
                            key={p.id}
                            onClick={() => handleSelectResult('project')}
                            className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 block cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{p.title}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {matchedDivisions.length > 0 && (
                      <div>
                        <div className="text-xs font-bold text-slate-500 uppercase px-2 py-1 flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5" />
                          <span>Divisi / Lab ({matchedDivisions.length})</span>
                        </div>
                        {matchedDivisions.slice(0, 3).map((d) => (
                          <button
                            key={d.id}
                            onClick={() => handleSelectResult('divisi')}
                            className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 block cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">{d.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls: Senior Text Toggle, Theme Toggle, Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSeniorMode}
              title="Perbesar ukuran tulisan agar lebih mudah dibaca"
              className={`min-h-[42px] px-3 py-1.5 rounded-md text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                isSeniorMode
                  ? 'bg-bpp-marine text-white border-bpp-marine'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
              }`}
            >
              <Type className="w-4 h-4" />
              <span className="hidden lg:inline">{isSeniorMode ? 'Teks Besar' : 'Perbesar Teks'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Ubah mode tampilan terang atau gelap"
              className="min-h-[42px] min-w-[42px] p-2 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>

            {/* User Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setShowProfileMenu((prev) => !prev)}
                className="min-h-[42px] flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-md bg-bpp-marine text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                  {currentUser.avatarUrl ? (
                    <img src={currentUser.avatarUrl} alt={currentUser.name} className="w-full h-full object-cover" />
                  ) : (
                    <span>{currentUser.name.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-bold text-slate-900 dark:text-white max-w-[140px] truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-[11px] font-semibold text-bpp-marine dark:text-blue-400">
                    {getRoleLabel(currentUser.role)}
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl z-50 overflow-hidden">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{currentUser.name}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{currentUser.jobTitle}</p>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-bpp-marine text-white">
                        {getRoleLabel(currentUser.role)}
                      </span>
                      <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        @{currentUser.username}
                      </span>
                    </div>
                  </div>

                  <div className="p-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenAccountModal();
                      }}
                      className="w-full min-h-[42px] px-3 py-2 text-left text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md flex items-center gap-2.5 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-bpp-marine" />
                      <span>Akun Saya & Ubah Password</span>
                    </button>

                    {superAdmin && onOpenDatabaseModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenDatabaseModal();
                        }}
                        className="w-full min-h-[42px] px-3 py-2 text-left text-sm font-semibold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-md flex items-center gap-2.5 cursor-pointer"
                      >
                        <Database className="w-4 h-4" />
                        <span>Manajemen Database & Sistem</span>
                      </button>
                    )}

                    {superAdmin && onOpenAuditLog && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenAuditLog();
                        }}
                        className="w-full min-h-[42px] px-3 py-2 text-left text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md flex items-center gap-2.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4 text-rose-600" />
                        <span>Log Aktivitas Keamanan</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onLogout();
                      }}
                      className="w-full min-h-[42px] px-3 py-2 text-left text-sm font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar dari Portal</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
