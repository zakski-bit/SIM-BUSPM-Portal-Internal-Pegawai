import React, { useState } from 'react';
import { AlertTriangle, Plus, Send, Trash2 } from 'lucide-react';
import { canManageContent, Employee, InternalComplaint } from '../../types';
import { api } from '../../utils/api';

interface PengaduanViewProps {
  complaints: InternalComplaint[];
  currentUser: Employee;
  onRefreshData: () => Promise<void>;
}

const CATEGORIES = ['Fasilitas kerja', 'Proses kerja', 'Perilaku', 'Keselamatan', 'Lainnya'];

export const PengaduanView: React.FC<PengaduanViewProps> = ({ complaints, currentUser, onRefreshData }) => {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [attachment, setAttachment] = useState<{ name: string; dataUrl: string; type: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const visibleComplaints = canManageContent(currentUser.role)
    ? complaints
    : complaints.filter((complaint) => complaint.authorId === currentUser.id);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.addComplaint({ title, category, details, attachmentDataUrl: attachment?.dataUrl, attachmentName: attachment?.name });
      setTitle('');
      setDetails('');
      setAttachment(null);
      await onRefreshData();
    } catch (error: any) {
      alert(error?.message || 'Pengaduan gagal disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (complaint: InternalComplaint) => {
    if (!window.confirm(`Hapus laporan "${complaint.title}"?`)) return;
    setDeletingId(complaint.id);
    try {
      await api.deleteComplaint(complaint.id);
      await onRefreshData();
    } catch (error: any) {
      alert(error?.message || 'Pengaduan gagal dihapus.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <header className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2 text-bpp-marine dark:text-blue-300">
          <AlertTriangle className="w-5 h-5" />
          <span className="text-xs font-bold uppercase tracking-wide">Layanan internal</span>
        </div>
        <h1 className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Pengaduan Internal</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Sampaikan kendala fasilitas, proses, atau hal lain di lingkungan kerja.</p>
      </header>

      <div className="border-l-4 border-bpp-amber bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
        <strong>Mode demo:</strong> laporan hanya disimpan di localStorage browser ini. Laporan tidak terkirim ke petugas dan tidak bersifat rahasia. Jangan masukkan data pribadi atau informasi sensitif.
      </div>

      <form onSubmit={submit} className="space-y-4 rounded-lg border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><Plus className="w-4 h-4" /> Buat laporan</div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-semibold sm:col-span-2">Judul
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} required className="mt-1 min-h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-normal" placeholder="Ringkas masalah yang ingin disampaikan" />
          </label>
          <label className="text-sm font-semibold">Kategori
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-normal">
              {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm font-semibold">Kronologi / keterangan
          <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={2000} required rows={4} className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 font-normal" placeholder="Jelaskan situasi dan waktu kejadian secara singkat." />
        </label>
        <label className="block text-sm font-semibold">Foto atau video (opsional)
          <input type="file" accept="image/*,video/*" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 10 * 1024 * 1024) { alert('Lampiran maksimal 10 MB.'); event.currentTarget.value = ''; return; }
            const reader = new FileReader();
            reader.onload = () => setAttachment({ name: file.name, dataUrl: String(reader.result), type: file.type });
            reader.readAsDataURL(file);
          }} className="mt-1 block w-full text-sm" />
          {attachment && <span className="mt-1 block text-xs text-slate-500">Terpilih: {attachment.name}</span>}
        </label>
        <div className="flex justify-end">
          <button disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-bpp-marine px-4 text-sm font-bold text-white disabled:opacity-60"><Send className="w-4 h-4" />{saving ? 'Menyimpan...' : 'Simpan laporan demo'}</button>
        </div>
      </form>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-bold text-slate-900 dark:text-white">{canManageContent(currentUser.role) ? 'Laporan pada browser ini' : 'Laporan saya'}</h2>
          <span className="text-xs text-slate-500">{visibleComplaints.length} laporan</span>
        </div>
        {visibleComplaints.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500">Belum ada laporan.</p>
        ) : visibleComplaints.map((complaint) => (
          <article key={complaint.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-bpp-marine dark:text-blue-300">{complaint.category}</span>
                <h3 className="mt-1 font-bold text-slate-900 dark:text-white">{complaint.title}</h3>
              </div>
              <div className="flex items-start gap-3">
                <time className="text-xs text-slate-500">{complaint.createdAt}</time>
                {(canManageContent(currentUser.role) || complaint.authorId === currentUser.id) && (
                  <button
                    type="button"
                    onClick={() => handleDelete(complaint)}
                    disabled={deletingId === complaint.id}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    aria-label={`Hapus laporan ${complaint.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingId === complaint.id ? 'Menghapus...' : 'Hapus'}
                  </button>
                )}
              </div>
            </div>
            {canManageContent(currentUser.role) && <p className="mt-2 text-xs text-slate-500">Pelapor: {complaint.authorName}</p>}
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">{complaint.details}</p>
            {complaint.attachmentDataUrl && (complaint.attachmentName?.match(/\.(mp4|webm|mov)$/i)
              ? <video controls className="mt-3 max-h-64 max-w-full" src={complaint.attachmentDataUrl} />
              : <img className="mt-3 max-h-64 rounded-md" src={complaint.attachmentDataUrl} alt={complaint.attachmentName || 'Lampiran pengaduan'} />)}
          </article>
        ))}
      </section>
    </div>
  );
};
