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
import { AttachmentItem, Employee, NoteItem } from '../../types';
import { api, formatFileSize } from '../../utils/api';

interface CatatanViewProps {
  notes: NoteItem[];
  currentUser: Employee;
  onRefreshData: () => Promise<void>;
}

export const CatatanView: React.FC<CatatanViewProps> = ({
  notes,
  currentUser,
  onRefreshData,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<'NOTULENSI' | 'TEKNIS_LAB' | 'MEMO'>('TEKNIS_LAB');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = notes.filter(
    (n) => selectedCategory === 'ALL' || n.category === selectedCategory
  );

  const handleOpenAdd = () => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setCategory('TEKNIS_LAB');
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
    if (!title.trim() || !content.trim()) return;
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
    } catch (err: any) {
      alert(err?.message || 'Gagal menyimpan catatan.');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Hapus catatan: "${name}"?`)) return;
    try {
      await api.deleteNote(id);
      await onRefreshData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus catatan.');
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
          onClick={handleOpenAdd}
          className="min-h-[44px] px-4 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-sm font-bold rounded-md shadow-sm flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Tulis Catatan Baru</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'ALL', label: 'Semua Kategori' },
          { id: 'TEKNIS_LAB', label: 'Teknis Pengujian Lab' },
          { id: 'NOTULENSI', label: 'Notulensi Rapat' },
          { id: 'MEMO', label: 'Memo Kedinasan' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedCategory(tab.id)}
            className={`min-h-[42px] px-4 py-2 rounded-md text-xs sm:text-sm font-bold shrink-0 cursor-pointer transition-colors ${
              selectedCategory === tab.id
                ? 'bg-bpp-marine text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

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
                  {n.category}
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
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  <option value="TEKNIS_LAB">Teknis Pengujian Lab</option>
                  <option value="NOTULENSI">Notulensi Rapat</option>
                  <option value="MEMO">Memo Kedinasan</option>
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
