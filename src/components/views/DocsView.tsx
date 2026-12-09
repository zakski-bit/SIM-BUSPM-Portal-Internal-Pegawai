import React, { useState, useRef } from 'react';
import {
  Download,
  Search,
  Plus,
  Trash2,
  FileText,
  Upload,
  AlertCircle,
  X,
  FolderPlus,
  Lock,
} from 'lucide-react';
import { AttachmentItem, DocumentItem, Employee, canManageContent } from '../../types';
import { api, formatFileSize } from '../../utils/api';

interface DocsViewProps {
  documents: DocumentItem[];
  documentCategories: { id: string; name: string }[];
  currentUser: Employee;
  onRefreshData: () => Promise<void>;
  searchFilter?: string;
}

export const DocsView: React.FC<DocsViewProps> = ({
  documents,
  documentCategories,
  currentUser,
  onRefreshData,
  searchFilter = '',
}) => {
  const canDelete = canManageContent(currentUser.role);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState(searchFilter);
  const [showAddModal, setShowAddModal] = useState(false);

  const [formCode, setFormCode] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('SOP_LAB');
  const [formPin, setFormPin] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showCategoryInput, setShowCategoryInput] = useState(false);
  const [uploadedAttachment, setUploadedAttachment] = useState<AttachmentItem | null>(null);
  const [uploadedAttachments, setUploadedAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const effectiveSearch = (searchQuery || searchFilter).toLowerCase();

  const filtered = documents.filter((doc) => {
    const matchesCat = selectedCategory === 'ALL' || doc.category === selectedCategory;
    const matchesSearch =
      !effectiveSearch ||
      doc.title.toLowerCase().includes(effectiveSearch) ||
      doc.code.toLowerCase().includes(effectiveSearch);
    return matchesCat && matchesSearch;
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadError(null);
    setUploading(true);
    try {
      const tooLarge = files.find((file) => file.size > 10 * 1024 * 1024);
      if (tooLarge) throw new Error(`${tooLarge.name} melebihi batas 10 MB. Pilih berkas lain.`);
      const attachments: AttachmentItem[] = [];
      for (const file of files) attachments.push(await api.uploadFile(file, 'docs'));
      setUploadedAttachments(attachments);
      setUploadedAttachment(attachments[0]);
      if (files.length === 1 && !formTitle) setFormTitle(files[0].name.replace(/\.[^/.]+$/, ''));
      if (files.length > 1) setFormTitle(`${files.length} berkas siap disimpan`);
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal mengunggah berkas.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!formTitle.trim() || !formCode.trim()) && !uploadedAttachments.length) return;
    setSaving(true);
    try {
      const attachments = uploadedAttachments.length ? uploadedAttachments : uploadedAttachment ? [uploadedAttachment] : [];
      if (attachments.length > 1) {
        for (const [index, attachment] of attachments.entries()) {
          const fileTitle = attachment.relativePath || attachment.originalName;
          const ext = (attachment.originalName.split('.').pop() || 'FILE').toUpperCase();
          await api.addDocument({ code: `${formCode.trim()}-${String(index + 1).padStart(3, '0')}`, title: fileTitle.replace(/\.[^/.]+$/, ''), category: formCategory, format: ext, fileSize: formatFileSize(attachment.sizeBytes), attachmentId: attachment.id, accessPin: formPin });
        }
      } else {
        const attachment = attachments[0];
        const ext = (attachment?.originalName.split('.').pop() || 'PDF').toUpperCase();
        await api.addDocument({ code: formCode.trim(), title: formTitle.trim(), category: formCategory, format: ext, fileSize: attachment ? formatFileSize(attachment.sizeBytes) : 'Tanpa berkas', attachmentId: attachment?.id || '', accessPin: formPin });
      }
      setShowAddModal(false);
      setFormCode('');
      setFormTitle('');
      setFormPin('');
      setUploadedAttachment(null);
      setUploadedAttachments([]);
      await onRefreshData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menambahkan dokumen.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (doc: DocumentItem) => {
    if (!confirm(`Hapus dokumen "${doc.title}"?`)) return;
    try {
      await api.deleteDocument(doc.id);
      await onRefreshData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus dokumen.');
    }
  };

  const handleAddCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const { category } = await api.addDocumentCategory(newCategoryName);
      setNewCategoryName('');
      setShowCategoryInput(false);
      setSelectedCategory(category.id);
      setFormCategory(category.id);
      await onRefreshData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menambahkan folder.');
    }
  };

  const handleDeleteCategory = async (category: { id: string; name: string }) => {
    if (!confirm(`Hapus folder "${category.name}"? Folder harus kosong.`)) return;
    try {
      await api.deleteDocumentCategory(category.id);
      if (selectedCategory === category.id) setSelectedCategory('ALL');
      if (formCategory === category.id) setFormCategory('SOP_LAB');
      await onRefreshData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus folder.');
    }
  };

  const categoryName = (id: string) => documentCategories.find((category) => category.id === id)?.name || id;

  const handleDownloadFallback = (doc: DocumentItem) => {
    if (doc.accessPin) {
      const input = window.prompt(`Dokumen ini dilindungi PIN. Masukkan PIN untuk mengunduh "${doc.title}":`);
      if (input === null) return;
      if (input.trim() !== doc.accessPin) {
        alert('PIN salah. Dokumen tidak dapat diakses.');
        return;
      }
    }
    if (doc.attachmentId || doc.downloadUrl) {
      const url = doc.downloadUrl || `/api/files/${doc.attachmentId}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.attachment?.originalName || `${doc.code}.${doc.format.toLowerCase()}`;
      a.click();
      return;
    }
    const text = `DOKUMEN RESMI SIM-BUSPM\nKode: ${doc.code}\nJudul: ${doc.title}\nKategori: ${doc.category}\nTanggal: ${doc.uploadedAt}\n`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.code}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Repositori Dokumen, SOP & ISO 17025
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Unggah satu berkas atau pilih folder untuk memasukkan banyak dokumen
          </p>
        </div>

        <button
          onClick={() => {
            setUploadError(null);
            setUploadedAttachment(null);
            setShowAddModal(true);
          }}
          className="min-h-[44px] px-4 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-sm font-bold rounded-md shadow-sm flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Unggah Dokumen / Folder</span>
        </button>
      </div>

      {/* Search & Categories */}
      <div className="space-y-3">
        <div className="relative w-full">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode atau judul dokumen..."
            className="w-full min-h-[44px] pl-11 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[{ id: 'ALL', name: 'Semua' }, ...documentCategories].map((cat) => (
            <div key={cat.id} className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden">
              <button
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[42px] px-3.5 py-1.5 text-xs sm:text-sm font-bold cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-bpp-marine text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {cat.name}
              </button>
              {canDelete && cat.id !== 'ALL' && (
                <button type="button" onClick={() => handleDeleteCategory(cat)} title={`Hapus folder ${cat.name}`} aria-label={`Hapus folder ${cat.name}`} className="min-h-[42px] px-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          {!showCategoryInput && (
            <button type="button" onClick={() => setShowCategoryInput(true)} className="min-h-[42px] px-3 py-1.5 rounded-md border border-dashed border-slate-400 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5">
              <FolderPlus className="w-4 h-4" /> Tambah folder
            </button>
          )}
          {showCategoryInput && (
            <form onSubmit={handleAddCategory} className="flex items-center gap-1.5">
              <input autoFocus value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} maxLength={40} required placeholder="Nama folder" className="min-h-[42px] w-40 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              <button className="min-h-[42px] px-3 rounded-md bg-bpp-marine text-white text-xs font-bold">Simpan</button>
              <button type="button" onClick={() => setShowCategoryInput(false)} className="min-h-[42px] px-2 text-xs">Batal</button>
            </form>
          )}
        </div>
      </div>

      {/* Document List */}
      <div className="space-y-3">
        {filtered.map((doc) => (
          <div
            key={doc.id}
            className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="p-2.5 bg-blue-50 dark:bg-blue-950/60 text-bpp-marine dark:text-blue-300 rounded-md border border-blue-200 dark:border-blue-800 shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                    {doc.code}
                  </span>
                  <span className="text-xs font-bold text-bpp-marine dark:text-blue-400">
                    {categoryName(doc.category)}
                  </span>
                  {doc.accessPin && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      <Lock className="h-3 w-3" /> PIN
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {doc.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Format: <strong>{doc.format}</strong> • Ukuran: <strong>{doc.fileSize}</strong> • Tanggal: {doc.uploadedAt}
                  {doc.attachment ? ` • Berkas Asli: ${doc.attachment.originalName}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadFallback(doc)}
                className="min-h-[42px] px-4 py-2 bg-bpp-marine hover:bg-bpp-marine-dark text-white text-sm font-bold rounded-md flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh</span>
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => handleDelete(doc)}
                  className="min-h-[42px] px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md cursor-pointer"
                  title="Hapus dokumen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Document Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Unggah Dokumen atau Folder</h2>
              <button onClick={() => setShowAddModal(false)} className="p-1.5 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold mb-1">Pilih berkas atau folder</label>
                {uploadError && (
                  <div className="mb-2 p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip"
                />
                <input ref={folderInputRef} type="file" multiple onChange={handleFileChange} className="hidden" {...({ webkitdirectory: '', directory: '' } as any)} />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-full min-h-[44px] px-4 py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-bpp-marine dark:text-blue-200 rounded-md text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? 'Menyiapkan berkas...' : uploadedAttachment ? `Berkas dipilih: ${uploadedAttachment.originalName}${uploadedAttachments.length > 1 ? ` + ${uploadedAttachments.length - 1} berkas` : ''}` : 'Pilih berkas'}</span>
                </button>
                <button type="button" onClick={() => folderInputRef.current?.click()} disabled={uploading} className="mt-2 w-full min-h-[44px] rounded-md border border-dashed border-bpp-marine px-4 text-sm font-bold text-bpp-marine dark:text-blue-300">
                  <FolderPlus className="mr-2 inline h-4 w-4" />Pilih Folder dari Komputer
                </button>
                <p className="mt-1 text-xs text-slate-500">Folder akan menjadi daftar dokumen. Mode demo menyimpan berkas sementara selama tab browser terbuka.</p>
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Kode Dokumen *</label>
                <input
                  type="text"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="Contoh: SOP-LAB-012"
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Judul Dokumen *</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Kategori</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as any)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  {documentCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">PIN akses (opsional)</label>
                <input
                  type="password"
                  value={formPin}
                  onChange={(e) => setFormPin(e.target.value)}
                  maxLength={32}
                  autoComplete="new-password"
                  placeholder="Kosongkan agar dokumen dapat diakses bebas"
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
                <p className="mt-1 text-xs text-slate-500">Bila diisi, pengguna harus memasukkan PIN ini untuk mengunduh dokumen.</p>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[42px] px-4 py-2 text-sm font-semibold bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="min-h-[42px] px-5 py-2 text-sm font-bold bg-bpp-marine text-white rounded-md cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Dokumen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
