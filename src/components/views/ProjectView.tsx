import React, { useState, useRef, useEffect } from 'react';
import {
  Target,
  CheckSquare,
  Square,
  AlertCircle,
  Plus,
  Send,
  Calendar,
  Trash2,
  Paperclip,
  Download,
  FileText,
  X,
} from 'lucide-react';
import { AttachmentItem, Employee, ProjectItem, canManageContent } from '../../types';
import { api, formatFileSize } from '../../utils/api';

interface ProjectViewProps {
  projects: ProjectItem[];
  currentUser: Employee;
  onRefreshData: () => Promise<void>;
}

export const ProjectView: React.FC<ProjectViewProps> = ({
  projects: initialProjects,
  currentUser,
  onRefreshData,
}) => {
  const [projects, setProjects] = useState<ProjectItem[]>(initialProjects);
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(initialProjects[0] || null);

  const [newQuestionText, setNewQuestionText] = useState('');
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjLeader, setNewProjLeader] = useState(currentUser.name);
  const [newProjDeadline, setNewProjDeadline] = useState('31 Desember 2026');
  const [newProjAttachments, setNewProjAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const canManageProjects = canManageContent(currentUser.role);

  const modalFileRef = useRef<HTMLInputElement>(null);
  const detailFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProjects(initialProjects);
    if (initialProjects.length > 0) {
      const match = activeProject ? initialProjects.find((p) => p.id === activeProject.id) : null;
      setActiveProject(match || initialProjects[0]);
    } else {
      setActiveProject(null);
    }
  }, [initialProjects]);

  const persistProjectTasks = async (proj: ProjectItem, updatedTasks: ProjectItem['tasks']) => {
    const completedCount = updatedTasks.filter((t) => t.completed).length;
    const newPercent = updatedTasks.length > 0 ? Math.round((completedCount / updatedTasks.length) * 100) : 0;
    const newStatus: ProjectItem['status'] =
      newPercent === 100 && updatedTasks.length > 0 ? 'SELESAI' : 'BERJALAN';

    const optimistic: ProjectItem = {
      ...proj,
      tasks: updatedTasks,
      progressPercent: newPercent,
      status: newStatus,
    };
    setActiveProject(optimistic);
    setProjects((prev) => prev.map((p) => (p.id === proj.id ? optimistic : p)));

    try {
      await api.updateProject(proj.id, {
        tasks: updatedTasks,
        progressPercent: newPercent,
        status: newStatus,
      });
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menyimpan pembaruan proyek.');
      await onRefreshData();
    }
  };

  const handleToggleTask = async (taskId: string) => {
    if (!activeProject) return;
    const updatedTasks = activeProject.tasks.map((t) =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    await persistProjectTasks(activeProject, updatedTasks);
  };

  const handleDeleteTask = async (e: React.MouseEvent, taskId: string) => {
    e.stopPropagation();
    if (!activeProject) return;
    const updatedTasks = activeProject.tasks.filter((t) => t.id !== taskId);
    await persistProjectTasks(activeProject, updatedTasks);
  };

  const handleAddQuestionIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newQuestionText.trim()) return;
    const newTask = {
      id: `t-${Date.now()}`,
      text: newQuestionText.trim(),
      completed: false,
      issue: 'Menunggu tindak lanjut',
    };
    setNewQuestionText('');
    await persistProjectTasks(activeProject, [...activeProject.tasks, newTask]);
  };

  const handleUploadForDetail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeProject) return;
    setUploadError(null);
    setUploading(true);
    try {
      await api.uploadFile(file, 'project', activeProject.id);
      await onRefreshData();
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal mengunggah lampiran.');
    } finally {
      setUploading(false);
      if (detailFileRef.current) detailFileRef.current.value = '';
    }
  };

  const handleUploadForModal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const att = await api.uploadFile(file, 'project');
      setNewProjAttachments((prev) => [...prev, att]);
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal mengunggah lampiran.');
    } finally {
      setUploading(false);
      if (modalFileRef.current) modalFileRef.current.value = '';
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjTitle.trim()) return;
    try {
      const { project } = await api.addProject({
        title: newProjTitle.trim(),
        leader: newProjLeader.trim() || currentUser.name,
        deadline: newProjDeadline.trim(),
        status: 'BERJALAN',
        tasks: [{ id: `t-${Date.now()}`, text: 'Inisiasi & penyusunan dokumen awal', completed: false }],
        attachmentIds: newProjAttachments.map((a) => a.id),
      });
      setNewProjTitle('');
      setNewProjAttachments([]);
      setShowAddProjectModal(false);
      await onRefreshData();
      setActiveProject(project);
      setActionError(null);
    } catch (err: any) {
      setActionError(err?.message || 'Gagal membuat proyek baru.');
    }
  };

  const handleDeleteProject = async (project: ProjectItem) => {
    if (!canManageProjects) return;
    if (!confirm(`Hapus proyek “${project.title}”? Daftar tugas, progres, dan lampiran proyek ini juga akan dihapus.`)) return;

    setActionError(null);
    try {
      await api.deleteProject(project.id);
      const remainingProjects = projects.filter((item) => item.id !== project.id);
      setProjects(remainingProjects);
      if (activeProject?.id === project.id) setActiveProject(remainingProjects[0] || null);
      await onRefreshData();
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menghapus proyek.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Project & Capaian Kinerja Balai
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Pemantauan target kerja, daftar tugas, dan lampiran berkas proyek (Maksimal 10 MB/file)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setUploadError(null);
            setShowAddProjectModal(true);
          }}
          className="min-h-[44px] px-4 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-sm font-bold rounded-md shadow-sm flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Buat Project Baru</span>
        </button>
      </div>

      {uploadError && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium rounded-md flex items-center justify-between">
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError(null)} aria-label="Tutup pesan" className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="alert-error flex items-start justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} aria-label="Tutup pesan" className="shrink-0">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Project List */}
        <div className="lg:col-span-5 space-y-3">
          {projects.map((p) => {
            const isSelected = activeProject?.id === p.id;
            return (
              <div
                key={p.id}
                className={`rounded-lg border transition-colors ${
                  isSelected
                    ? 'bg-blue-50/70 dark:bg-blue-950/30 border-bpp-marine shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <button type="button" onClick={() => setActiveProject(p)} className="w-full rounded-lg p-4 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 text-base font-bold text-slate-900 dark:text-white">{p.title}</h3>
                    <span className="px-2 py-0.5 text-xs font-bold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      {p.progressPercent}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Ketua: <strong>{p.leader}</strong>
                  </p>
                  <div className="mt-2.5 w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-bpp-marine h-full transition-all duration-300"
                      style={{ width: `${p.progressPercent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      {p.deadline}
                    </span>
                    <span>{p.tasks.length} Tugas • {p.attachments?.length || 0} Lampiran</span>
                  </div>
                </button>
                {canManageProjects && (
                  <div className="flex justify-end px-3 pb-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(p)}
                      aria-label={`Hapus proyek ${p.title}`}
                      title="Hapus proyek"
                      className="btn-icon h-9 w-9 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {projects.length === 0 && (
            <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
              Belum ada proyek. Gunakan tombol “Buat Project Baru” untuk menambahkan.
            </p>
          )}
        </div>

        {/* Active Project Detail */}
        <div className="lg:col-span-7">
          {activeProject ? (
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-bpp-marine dark:text-blue-400 uppercase">
                    <Target className="w-4 h-4" />
                    <span>{activeProject.status}</span>
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                    {activeProject.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Penanggung Jawab: <strong>{activeProject.leader}</strong> • Target: {activeProject.deadline}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-extrabold text-bpp-marine dark:text-blue-400">
                    {activeProject.progressPercent}%
                  </div>
                  <div className="text-xs text-slate-500">Selesai</div>
                </div>
              </div>
              <label className="block text-sm font-semibold">Progres project: {activeProject.progressPercent}%
                <input aria-label="Progres project dalam persen" type="range" min="0" max="100" step="5" value={activeProject.progressPercent} onChange={async (event) => {
                  const progressPercent = Number(event.target.value);
                  const updated = { ...activeProject, progressPercent, status: progressPercent === 100 ? 'SELESAI' as const : 'BERJALAN' as const };
                  setActiveProject(updated); setProjects(prev => prev.map(project => project.id === updated.id ? updated : project));
                  await api.updateProject(updated.id, { progressPercent: updated.progressPercent, status: updated.status });
                }} className="mt-2 block w-full accent-[#0066B3]" />
              </label>

              {/* Tasks List */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Daftar Tugas & Tindak Lanjut
                </h3>
                {activeProject.tasks.length === 0 ? (
                  <p className="text-sm text-slate-500 py-2">Belum ada daftar tugas.</p>
                ) : (
                  activeProject.tasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => handleToggleTask(task.id)}
                      className="p-3 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-start gap-2.5">
                        {task.completed ? (
                          <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p
                            className={`text-sm font-medium ${
                              task.completed
                                ? 'line-through text-slate-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {task.text}
                          </p>
                          {task.issue && !task.completed && (
                            <span className="inline-flex items-center gap-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded mt-1">
                              <AlertCircle className="w-3 h-3" />
                              {task.issue}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteTask(e, task.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Hapus tugas"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Add Task */}
              <form onSubmit={handleAddQuestionIssue} className="flex gap-2">
                <input
                  type="text"
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="Tambah tugas atau catatan kendala baru..."
                  className="flex-1 min-h-[42px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 bg-bpp-marine hover:bg-bpp-marine-dark text-white text-sm font-bold rounded-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Tambah</span>
                </button>
              </form>

              {/* Project Attachments (Max 10 MB) */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Lampiran Berkas Project (Maks. 10 MB)
                  </h3>
                  <input
                    ref={detailFileRef}
                    type="file"
                    onChange={handleUploadForDetail}
                    className="hidden"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip"
                  />
                  <button
                    type="button"
                    onClick={() => detailFileRef.current?.click()}
                    disabled={uploading}
                    className="min-h-[40px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4" />
                    <span>{uploading ? 'Mengunggah...' : 'Unggah File (Max 10MB)'}</span>
                  </button>
                </div>

                {(!activeProject.attachments || activeProject.attachments.length === 0) ? (
                  <p className="text-xs text-slate-500">Belum ada file terlampir pada project ini.</p>
                ) : (
                  <div className="space-y-2">
                    {activeProject.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.url}
                        download={att.originalName}
                        className="p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md flex items-center justify-between gap-2 text-sm hover:border-bpp-marine"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-bpp-marine shrink-0" />
                          <span className="font-semibold truncate">{att.originalName}</span>
                          <span className="text-xs text-slate-500 shrink-0">({formatFileSize(att.sizeBytes)})</span>
                        </div>
                        <Download className="w-4 h-4 text-bpp-marine shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-slate-500 border border-dashed border-slate-300 rounded-lg">
              Pilih atau buat project baru untuk melihat detailnya.
            </div>
          )}
        </div>
      </div>

      {/* Add Project Modal */}
      {showAddProjectModal && (
        <div className="modal-backdrop backdrop-blur-sm">
          <div className="modal-panel max-w-md">
            <div className="modal-header">
              <h2 className="min-w-0 truncate text-lg font-bold">Buat Project Baru</h2>
              <button
                type="button"
                onClick={() => setShowAddProjectModal(false)}
                aria-label="Tutup buat project"
                className="btn-icon h-11 w-11 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="flex min-h-0 flex-1 flex-col">
              <div className="modal-body space-y-4">
              <div>
                <label className="block text-sm font-bold mb-1">Nama Project *</label>
                <input
                  type="text"
                  value={newProjTitle}
                  onChange={(e) => setNewProjTitle(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Penanggung Jawab</label>
                <input
                  type="text"
                  value={newProjLeader}
                  onChange={(e) => setNewProjLeader(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-bold mb-1">Target Selesai</label>
                <input
                  type="text"
                  value={newProjDeadline}
                  onChange={(e) => setNewProjDeadline(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Lampiran File (Opsional, Maks. 10 MB)</label>
                <input
                  ref={modalFileRef}
                  type="file"
                  onChange={handleUploadForModal}
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip"
                />
                <button
                  type="button"
                  onClick={() => modalFileRef.current?.click()}
                  disabled={uploading}
                  className="min-h-[40px] px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                  <span>{uploading ? 'Mengunggah...' : 'Pilih File (Max 10MB)'}</span>
                </button>
                {newProjAttachments.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {newProjAttachments.map((a) => (
                      <li key={a.id}>• {a.originalName} ({formatFileSize(a.sizeBytes)})</li>
                    ))}
                  </ul>
                )}
              </div>

              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setShowAddProjectModal(false)}
                  className="btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" className="btn-primary">
                  Simpan Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
