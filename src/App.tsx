import React, { useState, useEffect, useCallback } from 'react';
import {
  Employee,
  ScheduleItem,
  NoteItem,
  ProjectItem,
  DocumentItem,
  InternalComplaint,
  AnnouncementItem,
  ChatMessage,
  Division,
  isSuperAdmin,
} from './types';
import { api } from './utils/api';
import { startPresenceHeartbeat, clearPresence } from './utils/presence';
import { LoginGateway } from './components/LoginGateway';
import { Navbar } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/views/DashboardView';
import { PegawaiView } from './components/views/PegawaiView';
import { StrukturalView } from './components/views/StrukturalView';
import { DivisiView } from './components/views/DivisiView';
import { ChatView } from './components/views/ChatView';
import { JadwalView } from './components/views/JadwalView';
import { CatatanView } from './components/views/CatatanView';
import { ProjectView } from './components/views/ProjectView';
import { DocsView } from './components/views/DocsView';
import { PengumumanView } from './components/views/PengumumanView';
import { PengaduanView } from './components/views/PengaduanView';
import { MobileNav } from './components/MobileNav';
import { AuditLogModal } from './components/AuditLogModal';
import { AccountModal } from './components/AccountModal';
import { SystemDatabaseModal } from './components/SystemDatabaseModal';
import { KeyRound, RefreshCw } from 'lucide-react';

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<Employee | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(
    () => localStorage.getItem('buspm_theme') === 'dark'
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showDatabaseModal, setShowDatabaseModal] = useState(false);
  const [actionError, setActionError] = useState('');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [noteCategories, setNoteCategories] = useState<{ id: string; name: string }[]>([]);
  const [scheduleCategories, setScheduleCategories] = useState<{ id: string; name: string }[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [documentCategories, setDocumentCategories] = useState<{ id: string; name: string }[]>([]);
  const [complaints, setComplaints] = useState<InternalComplaint[]>([]);
  const [channelMessages, setChannelMessages] = useState<Record<string, ChatMessage[]>>({});
  const [directMessages, setDirectMessages] = useState<Record<string, ChatMessage[]>>({});

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('buspm_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('buspm_theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    document.documentElement.classList.remove('senior-mode');
    localStorage.removeItem('buspm_senior_mode');
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  const loadBootstrapData = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setEmployees(data.employees);
      setDivisions(data.divisions);
      setSchedules(data.schedules);
      setScheduleCategories(data.scheduleCategories);
      setProjects(data.projects);
      setNotes(data.notes);
      setNoteCategories(data.noteCategories);
      setDocuments(data.documents);
      setDocumentCategories(data.documentCategories);
      setAnnouncements(data.announcements);
      setComplaints(data.complaints);
      setChannelMessages(data.channelMessages);
      setDirectMessages(data.directMessages);
    } catch (e) {
      console.error('Gagal memuat data portal:', e);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { user } = await api.me();
        if (mounted) {
          setCurrentUser(user);
          await loadBootstrapData();
        }
      } catch {
        if (mounted) setCurrentUser(null);
      } finally {
        if (mounted) setAuthChecking(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadBootstrapData]);

  // Presence ("Hadir"): heartbeat while a user is logged in with the portal open.
  useEffect(() => {
    if (!currentUser) return;
    const stop = startPresenceHeartbeat(currentUser.id);
    return () => {
      stop();
    };
  }, [currentUser]);

  const handleLoginSuccess = async (user: Employee) => {
    setCurrentUser(user);
    await loadBootstrapData();
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    if (currentUser) clearPresence(currentUser.id);
    setCurrentUser(null);
    setActiveTab('dashboard');
    setActionError('');
  };

  const handleAddSchedule = async (item: ScheduleItem) => {
    try {
      await api.addSchedule({
        title: item.title,
        dateStr: item.dateStr,
        timeStr: item.timeStr,
        fullDateTime: item.fullDateTime,
        location: item.location,
        category: item.category,
        organizer: item.organizer,
      });
      await loadBootstrapData();
      setActionError('');
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menambah jadwal.');
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      await api.deleteSchedule(id);
      await loadBootstrapData();
      setActionError('');
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menghapus jadwal.');
    }
  };

  const handleAddScheduleCategory = async (name: string) => {
    await api.addScheduleCategory(name);
    await loadBootstrapData();
  };

  const handleDeleteScheduleCategory = async (id: string) => {
    await api.deleteScheduleCategory(id);
    await loadBootstrapData();
  };

  const handleAddAnnouncement = async (item: AnnouncementItem) => {
    try {
      await api.addAnnouncement({
        title: item.title,
        summary: item.summary,
        priority: item.priority,
      });
      await loadBootstrapData();
      setActionError('');
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menerbitkan pengumuman.');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await api.deleteAnnouncement(id);
      await loadBootstrapData();
      setActionError('');
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menghapus pengumuman.');
    }
  };

  const handleChatMessageSent = (chatType: 'CHANNEL' | 'DIRECT', roomId: string, msg: ChatMessage) => {
    if (chatType === 'CHANNEL') {
      setChannelMessages((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] || []), msg],
      }));
    } else {
      setDirectMessages((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] || []), msg],
      }));
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] text-slate-700 dark:text-slate-200 gap-2 text-base font-semibold">
        <RefreshCw className="w-5 h-5 animate-spin text-bpp-marine" />
        <span>Memuat Portal SIM-BUSPM...</span>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginGateway onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <Navbar
        currentUser={currentUser}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode((p) => !p)}
        onLogout={handleLogout}
        searchQuery={globalSearch}
        onSearchChange={setGlobalSearch}
        onNavigateTab={setActiveTab}
        onOpenAccountModal={() => setShowAccountModal(true)}
        onOpenAuditLog={() => setShowAuditModal(true)}
        onOpenDatabaseModal={() => setShowDatabaseModal(true)}
        employees={employees}
        documents={documents}
        schedules={schedules}
        notes={notes}
        projects={projects}
        divisions={divisions}
      />

      {/* Default password reminder banner */}
      {currentUser.mustChangePassword && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2 font-medium">
              <KeyRound className="w-4 h-4 text-bpp-amber shrink-0" />
              <span>
                Anda masih memakai password awal. Segera ganti password Anda.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              className="px-3 py-1.5 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-xs font-bold rounded-md self-start sm:self-auto cursor-pointer"
            >
              Ubah Password Sekarang
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <div className="hidden md:flex">
          <Sidebar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            currentUser={currentUser}
            unreadChatCount={0}
          />
        </div>

        <main className="flex-1 min-w-0 bg-white dark:bg-[#0B1120] p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 overflow-y-auto transition-colors">
          {actionError && (
            <div role="alert" className="alert-error mb-4 flex items-start justify-between gap-3">
              <span>{actionError}</span>
              <button type="button" onClick={() => setActionError('')} className="font-semibold underline underline-offset-2">
                Tutup
              </button>
            </div>
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              currentUser={currentUser}
              employees={employees}
              schedules={schedules}
              projects={projects}
              announcements={announcements}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'pegawai' && (
            <PegawaiView
              employees={employees}
              currentUser={currentUser}
              onRefreshData={loadBootstrapData}
              searchFilter={globalSearch}
            />
          )}

          {activeTab === 'struktural' && <StrukturalView />}

          {activeTab === 'divisi' && <DivisiView divisions={divisions} />}

          {activeTab === 'chat' && (
            <ChatView
              currentUser={currentUser}
              employees={employees}
              channelMessages={channelMessages}
              directMessages={directMessages}
              onMessageSent={handleChatMessageSent}
            />
          )}

          {activeTab === 'jadwal' && (
            <JadwalView
              schedules={schedules}
              scheduleCategories={scheduleCategories}
              onAddSchedule={handleAddSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onAddScheduleCategory={handleAddScheduleCategory}
              onDeleteScheduleCategory={handleDeleteScheduleCategory}
            />
          )}

          {activeTab === 'catatan' && (
            <CatatanView
              notes={notes}
              noteCategories={noteCategories}
              currentUser={currentUser}
              onRefreshData={loadBootstrapData}
            />
          )}

          {activeTab === 'project' && (
            <ProjectView
              projects={projects}
              currentUser={currentUser}
              onRefreshData={loadBootstrapData}
            />
          )}

          {activeTab === 'docs' && (
            <DocsView
              documents={documents}
              documentCategories={documentCategories}
              currentUser={currentUser}
              onRefreshData={loadBootstrapData}
              searchFilter={globalSearch}
            />
          )}

          {activeTab === 'pengumuman' && (
            <PengumumanView
              announcements={announcements}
              currentUser={currentUser}
              onAddAnnouncement={handleAddAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
            />
          )}

          {activeTab === 'pengaduan' && (
            <PengaduanView complaints={complaints} currentUser={currentUser} onRefreshData={loadBootstrapData} />
          )}
        </main>
      </div>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-xs py-4 px-6 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <img src="/logo-bppmhkp.png" alt="Logo" className="h-5 w-auto" />
            <span className="font-bold text-slate-800 dark:text-slate-200">SIM-BUSPM</span> • Balai Uji Standar Pengendalian dan Pengawasan Mutu Hasil Kelautan dan Perikanan
          </div>
          <div>Kementerian Kelautan dan Perikanan RI • Cipayung, Jakarta Timur</div>
        </div>
      </footer>

      <MobileNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        unreadChatCount={0}
      />

      <AccountModal
        isOpen={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        currentUser={currentUser}
        onUserUpdated={(updated) => {
          setCurrentUser(updated);
          loadBootstrapData();
        }}
      />

      {isSuperAdmin(currentUser.role) && (
        <>
          <AuditLogModal
            isOpen={showAuditModal}
            onClose={() => setShowAuditModal(false)}
          />
          <SystemDatabaseModal
            isOpen={showDatabaseModal}
            onClose={() => setShowDatabaseModal(false)}
          />
        </>
      )}
    </div>
  );
};
