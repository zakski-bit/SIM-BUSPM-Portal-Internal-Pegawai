import React, { useState, useRef } from 'react';
import {
  Plus,
  Clock,
  User,
  Edit2,
  Trash2,
  Paperclip,
  FileText,
  Download,
  X,
  AlertCircle,
} from 'lucide-react';
import { AttachmentItem, DocumentCategory, Employee, NoteItem, canManageContent } from '../../types';
import { api, formatFileSize } from '../../utils/api';

interface CatatanViewProps {
  notes: NoteItem[];
  noteCategories: DocumentCategory[];
  currentUser: Employee;
  onRefreshData: () => Promise<void>;
}

export const CatatanView: React.FC<CatatanViewProps> = ({
  notes,
  noteCategories,
  currentUser,
  onRefreshData,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('TEKNIS_LAB');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const canManageNotes = canManageContent(currentUser.role);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = notes.filter(
    (n) => selectedCategory === 'ALL' || n.category === selectedCategory
  );
  const categoryName = (id: string) => noteCategories.find((item) => item.id === id)?.name || id;

  const handleOpenAdd = () => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setCategory(noteCategories.find((item) => item.id === 'TEKNIS_LAB')?.id || noteCategories[0]?.id || '');
    setAttachments([]);
    setUploadError(null);
    setShowModal(true);
  };

  const handleOpenEdit = (n: NoteItem) => {
    setEditingNote(n);
    setTitle(n.title);
    setContent(n.content);
    setCategory(n.category);
    setAttachments(n.attachments || []);
    setUploadError(null);
    setShowModal(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const att = await api.uploadFile(file, 'catatan', editingNote?.id || '');
      setAttachments((prev) => [...prev, att]);
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal mengunggah lampiran.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || !category) return;
    setNotice(null);
    try {
      if (editingNote) {
        await api.updateNote(editingNote.id, { title: title.trim(), content: content.trim(), category });
      } else {
        await api.addNote({
          title: title.trim(),
          content: content.trim(),
          category,
          attachmentIds: attachments.map((a) => a.id),
        });
      }
      setShowModal(false);
      await onRefreshData();
      setNotice({ type: 'success', text: editingNote ? 'Catatan diperbarui.' : 'Catatan ditambahkan.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Gagal menyimpan catatan.' });
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Hapus catatan: "${name}"?`)) return;
    setNotice(null);
    try {
      await api.deleteNote(id);
      await onRefreshData();
      setNotice({ type: 'success', text: 'Catatan dihapus.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Gagal menghapus catatan.' });
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim() || savingCategory) return;
    setSavingCategory(true);
    setNotice(null);
    try {
      const { category: addedCategory } = await api.addNoteCategory(newCategoryName);
      await onRefreshData();
      setSelectedCategory(addedCategory.id);
      setCategory(addedCategory.id);
      setNewCategoryName('');
      setShowCategoryForm(false);
      setNotice({ type: 'success', text: `Kategori “${addedCategory.name}” ditambahkan.` });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Gagal menambahkan kategori.' });
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (noteCategory: DocumentCategory) => {
    if (!canManageNotes) return;
    if (!confirm(`Hapus kategori “${noteCategory.name}”? Catatan yang memakainya perlu dipindahkan terlebih dahulu.`)) return;
    setNotice(null);
    try {
      await api.deleteNoteCategory(noteCategory.id);
      if (selectedCategory === noteCategory.id) setSelectedCategory('ALL');
      await onRefreshData();
      setNotice({ type: 'success', text: `Kategori “${noteCategory.name}” dihapus.` });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Gagal menghapus kategori.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Catatan Teknis, Notulensi & Memo Balai
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Dokumentasi rapat, catatan laboratorium, dan lampiran berkas pendukung (Maks. 10 MB/file)
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="min-h-[44px] px-4 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-sm font-bold rounded-md shadow-sm flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Tulis Catatan Baru</span>
        </button>
      </div>

      {notice && (
        <div role={notice.type === 'error' ? 'alert' : 'status'} className={`${notice.type === 'error' ? 'alert-error' : 'alert-success'} flex items-start justify-between gap-3`}>
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup pesan" className="shrink-0">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          aria-pressed={selectedCategory === 'ALL'}
          onClick={() => setSelectedCategory('ALL')}
          className={`min-h-[42px] px-4 py-2 rounded-md text-xs sm:text-sm font-bold shrink-0 cursor-pointer transition-colors ${
            selectedCategory === 'ALL'
              ? 'bg-bpp-marine text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
          }`}
        >
          Semua Kategori
        </button>
        {noteCategories.map((noteCategory) => {
          const selected = selectedCategory === noteCategory.id;
          return (
            <div key={noteCategory.id} className={`inline-flex shrink-0 items-center rounded-md border ${selected ? 'border-bpp-marine bg-bpp-marine text-white shadow-sm' : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => setSelectedCategory(noteCategory.id)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-bold sm:text-sm"
              >
                {noteCategory.name}
              </button>
              {canManageNotes && (
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(noteCategory)}
                  aria-label={`Hapus kategori ${noteCategory.name}`}
                  title="Hapus kategori"
                  className={`mr-1 inline-flex h-8 w-8 items-center justify-center rounded ${selected ? 'text-white/80 hover:bg-white/15 hover:text-white' : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400'}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
        {canManageNotes && (
          <button
            type="button"
            onClick={() => {
              setShowCategoryForm((open) => !open);
              setNewCategoryName('');
              setNotice(null);
            }}
            aria-label="Tambah kategori catatan"
            title="Tambah kategori"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-bpp-marine hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300 dark:hover:bg-slate-700"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {showCategoryForm && canManageNotes && (
        <form onSubmit={handleAddCategory} className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center">
          <div className="field min-w-0 flex-1">
            <label htmlFor="new-note-category" className="field-label field-label--required">Nama kategori</label>
            <input
              id="new-note-category"
              name="noteCategory"
              value={newCategoryName}
              onChange={(event) => setNewCategoryName(event.target.value)}
              maxLength={40}
              required
              autoComplete="off"
              placeholder="Contoh: Laporan Kegiatan…"
              className="field-input"
            />
          </div>
          <div className="flex gap-2 sm:pt-6">
            <button type="button" onClick={() => setShowCategoryForm(false)} disabled={savingCategory} className="btn-secondary">Batal</button>
            <button type="submit" disabled={savingCategory || !newCategoryName.trim()} className="btn-primary">
              {savingCategory ? 'Menyimpan…' : 'Simpan Kategori'}
            </button>
          </div>
        </form>
      )}

      {/* Notes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((n) => (
          <div
            key={n.id}
            className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-0.5 text-xs font-bold rounded bg-blue-50 text-bpp-marine border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                  {categoryName(n.category)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEdit(n)}
                    className="p-1.5 text-slate-500 hover:text-bpp-marine cursor-pointer"
                    title="Ubah catatan"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(n.id, n.title)}
                    className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                    title="Hapus catatan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <h3 className="text-base font-bold text-slate-900 dark:text-white">{n.title}</h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 mt-2 whitespace-pre-wrap leading-relaxed">
                {n.content}
              </p>

              {n.attachments && n.attachments.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs font-bold text-slate-500">Lampiran:</div>
                  {n.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.url}
                      download={att.originalName}
                      className="flex items-center justify-between gap-2 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-semibold text-bpp-marine dark:text-blue-300 hover:border-bpp-marine"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{att.originalName}</span>
                        <span className="text-slate-500">({formatFileSize(att.sizeBytes)})</span>
                      </span>
                      <Download className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                <span>{n.author || currentUser.name}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>{n.updatedAt}</span>
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editingNote ? 'Ubah Catatan' : 'Tulis Catatan Baru'}</h2>
              <button onClick={() => setShowModal(false)} className="p-1.5 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold mb-1">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  {noteCategories.map((noteCategory) => (
                    <option key={noteCategory.id} value={noteCategory.id}>{noteCategory.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Judul Catatan *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Isi Catatan *</label>
                <textarea
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Lampiran File (Maks. 10 MB)</label>
                {uploadError && (
                  <div className="mb-2 p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileUpload}
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="min-h-[40px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                  <span>{uploading ? 'Mengunggah...' : 'Unggah File Lampiran (Max 10MB)'}</span>
                </button>
                {attachments.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {attachments.map((a) => (
                      <li key={a.id}>• {a.originalName} ({formatFileSize(a.sizeBytes)})</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="min-h-[42px] px-4 py-2 text-sm font-semibold bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-bpp-marine text-white rounded-md cursor-pointer"
                >
                  Simpan Catatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
