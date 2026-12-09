import React, { useEffect, useId, useRef, useState } from 'react';
import { Search, Send, Plus, Pencil, Trash2, ShieldCheck, KeyRound, X } from 'lucide-react';
import {
  Employee,
  EmployeeCategory,
  EmployeeStatus,
  UserRole,
  canManageEmployees,
  isSuperAdmin,
  getCategoryLabel,
} from '../../types';
import { api } from '../../utils/api';
import { isPresentNow } from '../../utils/presence';

interface PegawaiViewProps {
  employees: Employee[];
  currentUser: Employee;
  onRefreshData: () => Promise<void>;
  searchFilter?: string;
}

const DIVISION_OPTIONS = [
  { id: 'div-tu', name: 'Pimpinan Balai' },
  { id: 'div-tu', name: 'Subbagian Tata Usaha' },
  { id: 'div-kimia', name: 'Lab Kimia & Residu Cemaran' },
  { id: 'div-mikro', name: 'Lab Mikrobiologi & Biomolekuler' },
  { id: 'div-patologi', name: 'Lab Patologi & Kesehatan Ikan' },
  { id: 'div-standar', name: 'Kelompok Jabatan Fungsional & Standar Mutu' },
];

const DIVISION_FILTERS = [
  { id: 'ALL', name: 'Semua Unit' },
  { id: 'Pimpinan Balai', name: 'Pimpinan' },
  { id: 'Tata Usaha', name: 'Tata Usaha' },
  { id: 'Lab Kimia', name: 'Lab Kimia' },
  { id: 'Lab Mikrobiologi', name: 'Lab Mikrobiologi' },
  { id: 'Lab Patologi', name: 'Lab Patologi' },
];

const STATUS_LABEL: Record<EmployeeStatus, string> = {
  AKTIF: 'Aktif',
  CUTI: 'Cuti',
  DINAS_LUAR: 'Dinas Luar',
  IZIN: 'Izin',
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_SIZE = 256;

interface EmployeeForm {
  name: string;
  username: string;
  nipNik: string;
  category: EmployeeCategory;
  role: UserRole;
  jobTitle: string;
  divisionName: string;
  email: string;
  status: EmployeeStatus;
  avatarUrl: string;
  birthDate: string;
  nextSalaryReviewDate: string;
  monthlySalary: string;
  salaryNote: string;
}

const EMPTY_FORM: EmployeeForm = {
  name: '',
  username: '',
  nipNik: '',
  category: 'ASN',
  role: 'USER',
  jobTitle: '',
  divisionName: 'Subbagian Tata Usaha',
  email: '',
  status: 'AKTIF',
  avatarUrl: '',
  birthDate: '',
  nextSalaryReviewDate: '',
  monthlySalary: '',
  salaryNote: '',
};

/** Resize and re-encode the photo in the browser so the stored image stays small. */
const toSquareJpeg = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = PHOTO_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Foto tidak dapat diproses.'));
        return;
      }
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File bukan gambar yang valid.'));
    };
    img.src = url;
  });

const StatusBadge: React.FC<{ status: EmployeeStatus; present: boolean }> = ({ status, present }) => {
  // Live presence wins: "Hadir" only while the portal heartbeat is fresh.
  if (present) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200">
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
        Hadir
      </span>
    );
  }
  if (status === 'AKTIF') {
    return (
      <span className="inline-block rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
        Tidak hadir
      </span>
    );
  }
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
        status === 'DINAS_LUAR'
          ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/40 dark:bg-blue-950/60 dark:text-blue-300'
          : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/60 dark:text-amber-300'
      }`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
};

const Avatar: React.FC<{ src?: string; size: 'sm' | 'lg' }> = ({ src, size }) => {
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-16 w-16';
  return src ? (
    <img src={src} alt="" width={64} height={64} loading="lazy" decoding="async" className={`${dim} shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700`} />
  ) : (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`${dim} shrink-0 text-bpp-marine dark:text-blue-400`}>
      <circle cx="16" cy="16" r="15" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeOpacity="0.2" />
      <circle cx="16" cy="12" r="4.5" fill="currentColor" fillOpacity="0.75" />
      <path d="M8.5 24.5c1.5-3.5 4.2-5 7.5-5s6 1.5 7.5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.75" />
    </svg>
  );
};

export const PegawaiView: React.FC<PegawaiViewProps> = ({ employees, currentUser, onRefreshData, searchFilter = '' }) => {
  const [selectedDivision, setSelectedDivision] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState(searchFilter);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Correction request
  const [correction, setCorrection] = useState('');
  const [sendingCorrection, setSendingCorrection] = useState(false);

  // Add / edit dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const id = (field: string) => `${uid}-${field}`;

  const canManage = canManageEmployees(currentUser.role);
  const superAdmin = isSuperAdmin(currentUser.role);

  // The global navbar search drives this field; keep them in sync.
  useEffect(() => setSearchQuery(searchFilter), [searchFilter]);

  // Re-render periodically so "Hadir" flips back to "Tidak hadir" after heartbeats expire.
  const [, setPresenceTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setPresenceTick((v) => v + 1), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  const closeDialog = () => {
    if (!saving) setDialogOpen(false);
  };

  // Dialog behaviour: Escape closes, page behind does not scroll, focus lands on the first field.
  useEffect(() => {
    if (!dialogOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDialog();
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    nameRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogOpen, saving]);

  const setField = <K extends keyof EmployeeForm>(key: K, value: EmployeeForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      name: emp.name,
      username: emp.username,
      nipNik: emp.nipNik === '-' ? '' : emp.nipNik,
      category: emp.category,
      role: emp.role,
      jobTitle: emp.jobTitle === '-' ? '' : emp.jobTitle,
      divisionName: emp.divisionName,
      email: emp.email,
      status: emp.status,
      avatarUrl: emp.avatarUrl || '',
      birthDate: emp.birthDate || '',
      nextSalaryReviewDate: emp.nextSalaryReviewDate || '',
      monthlySalary:
        typeof emp.monthlySalary === 'number' && emp.monthlySalary > 0 ? String(emp.monthlySalary) : '',
      salaryNote: emp.salaryNote || '',
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const handleCategoryChange = (category: EmployeeCategory) => {
    setForm((prev) => ({
      ...prev,
      category,
      role: category === 'MAGANG' ? 'USER' : prev.role,
      jobTitle: category === 'MAGANG' && !editing && !prev.jobTitle.trim() ? 'Peserta Magang' : prev.jobTitle,
    }));
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setFormError('Foto harus berformat JPG, PNG, atau WebP.');
    } else if (file.size > MAX_PHOTO_BYTES) {
      setFormError('Ukuran foto maksimal 5 MB.');
    } else {
      setPhotoBusy(true);
      try {
        setField('avatarUrl', await toSquareJpeg(file));
      } catch (err: any) {
        setFormError(err?.message || 'Foto tidak dapat diproses.');
      } finally {
        setPhotoBusy(false);
      }
    }
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || photoBusy) return;
    setFormError(null);

    const name = form.name.trim();
    const username = form.username.trim();
    if (!name || !username) {
      setFormError('Nama lengkap dan username wajib diisi.');
      return;
    }
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setFormError('Format email tidak valid.');
      return;
    }

    const division = DIVISION_OPTIONS.find((d) => d.name === form.divisionName) ?? DIVISION_OPTIONS[1];
    const salaryDigits = form.monthlySalary.replace(/[^\d]/g, '');
    const monthlySalary = salaryDigits ? Number(salaryDigits) : undefined;
    if (salaryDigits && (!Number.isFinite(monthlySalary) || (monthlySalary as number) < 0)) {
      setFormError('Nominal gaji harus berupa angka yang valid.');
      return;
    }
    const payload: Partial<Employee> = {
      name,
      username,
      nipNik: form.nipNik.trim() || '-',
      category: form.category,
      role: form.category === 'MAGANG' ? 'USER' : superAdmin ? form.role : editing?.role ?? 'USER',
      jobTitle: form.jobTitle.trim() || '-',
      divisionId: division.id,
      divisionName: division.name,
      email: form.email.trim() || `${username}@kkp.go.id`,
      status: form.status,
      avatarUrl: form.avatarUrl,
      birthDate: form.birthDate,
      nextSalaryReviewDate: form.nextSalaryReviewDate,
      monthlySalary,
      salaryNote: form.salaryNote.trim(),
    };

    setSaving(true);
    try {
      if (editing) await api.updateEmployee(editing.id, payload);
      else await api.createEmployee(payload);
      await onRefreshData();
      setDialogOpen(false);
      setNotice({ type: 'success', text: editing ? 'Data pegawai diperbarui.' : 'Pegawai ditambahkan.' });
    } catch (err: any) {
      setFormError(err?.message || 'Data pegawai gagal disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (emp: Employee) => {
    if (!confirm(`Hapus data pegawai "${emp.name}"?`)) return;
    try {
      await api.deleteEmployee(emp.id);
      await onRefreshData();
      setNotice({ type: 'success', text: `${emp.name} dihapus.` });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Pegawai gagal dihapus.' });
    }
  };

  const handleResetPassword = async (emp: Employee) => {
    if (!confirm(`Reset password "${emp.name}"?`)) return;
    try {
      await api.resetEmployeePassword(emp.id);
      setNotice({ type: 'success', text: `Password ${emp.name} direset.` });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Password gagal direset.' });
    }
  };

  const handleSendCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const details = correction.trim();
    if (!details || sendingCorrection) return;
    setSendingCorrection(true);
    try {
      await api.addComplaint({ title: 'Koreksi data pegawai', category: 'Lainnya', details });
      setCorrection('');
      await onRefreshData();
      setNotice({ type: 'success', text: 'Koreksi terkirim.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Koreksi gagal dikirim.' });
    } finally {
      setSendingCorrection(false);
    }
  };

  const query = searchQuery.trim().toLowerCase();
  const filtered = employees.filter((emp) => {
    const inDivision = selectedDivision === 'ALL' || emp.divisionName.includes(selectedDivision);
    const inSearch =
      !query ||
      [emp.name, emp.nipNik, emp.username, emp.jobTitle, emp.divisionName].some((v) => (v || '').toLowerCase().includes(query));
    return inDivision && inSearch;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800 sm:flex-row sm:items-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Direktori Pegawai ({employees.length})</h1>
        {canManage && (
          <button type="button" onClick={openAdd} className="btn-accent self-start sm:self-auto">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Pegawai
          </button>
        )}
      </div>

      {notice && (
        <div role={notice.type === 'error' ? 'alert' : 'status'} className={`${notice.type === 'error' ? 'alert-error' : 'alert-success'} flex items-start justify-between gap-3`}>
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup pesan" className="shrink-0">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            name="employeeSearch"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, NIP, atau unit"
            aria-label="Cari pegawai"
            className="field-input pl-9"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Filter unit">
          {DIVISION_FILTERS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setSelectedDivision(d.id)}
              aria-pressed={selectedDivision === d.id}
              className={`min-h-[40px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                selectedDivision === d.id
                  ? 'bg-bpp-marine text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Daftar pegawai</caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400">
                <th scope="col" className="px-3.5 py-2.5">Pegawai</th>
                <th scope="col" className="hidden px-3.5 py-2.5 md:table-cell">Jabatan &amp; Unit</th>
                <th scope="col" className="hidden px-3.5 py-2.5 lg:table-cell">Kategori</th>
                <th scope="col" className="hidden px-3.5 py-2.5 xl:table-cell">Gaji Bulanan</th>
                <th scope="col" className="px-3.5 py-2.5">Status</th>
                {canManage && <th scope="col" className="px-3.5 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((emp) => {
                const canEdit = canManage && (superAdmin || emp.role !== 'SUPER_ADMIN');
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={emp.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900 dark:text-white">{emp.name}</div>
                          <div className="truncate text-xs text-slate-500 dark:text-slate-400 md:hidden">{emp.jobTitle !== '-' ? emp.jobTitle : emp.divisionName}</div>
                          <div className="hidden truncate font-mono text-xs text-slate-500 dark:text-slate-400 md:block">
                            @{emp.username}
                            {emp.nipNik && emp.nipNik !== '-' ? ` · ${emp.nipNik}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3.5 py-2.5 md:table-cell">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{emp.jobTitle !== '-' ? emp.jobTitle : '—'}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{emp.divisionName}</div>
                    </td>
                    <td className="hidden px-3.5 py-2.5 lg:table-cell">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-block rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {getCategoryLabel(emp.category)}
                        </span>
                        {emp.role !== 'USER' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-bpp-marine dark:text-blue-300">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            {emp.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="hidden px-3.5 py-2.5 xl:table-cell">
                      {typeof emp.monthlySalary === 'number' && emp.monthlySalary > 0 ? (
                        <div>
                          <div className="font-medium text-slate-800 dark:text-slate-200">{formatRupiah(emp.monthlySalary)}</div>
                          {emp.salaryNote && <div className="text-xs text-slate-500 dark:text-slate-400">{emp.salaryNote}</div>}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <StatusBadge status={emp.status} present={isPresentNow(emp.id)} />
                    </td>
                    {canManage && (
                      <td className="px-3.5 py-2.5 text-right">
                        {canEdit && (
                          <div className="inline-flex items-center">
                            <button type="button" onClick={() => handleResetPassword(emp)} aria-label={`Reset password ${emp.name}`} title="Reset password" className="btn-icon">
                              <KeyRound className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button type="button" onClick={() => openEdit(emp)} aria-label={`Ubah ${emp.name}`} title="Ubah" className="btn-icon">
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {emp.id !== currentUser.id && (
                              <button type="button" onClick={() => handleDelete(emp)} aria-label={`Hapus ${emp.name}`} title="Hapus" className="btn-icon text-rose-600 dark:text-rose-400">
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className="px-3.5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {employees.length === 0 ? 'Belum ada data pegawai.' : 'Pegawai tidak ditemukan.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={handleSendCorrection} className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
        <label htmlFor={id('correction')} className="field-label">Koreksi data pegawai</label>
        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
          <input
            id={id('correction')}
            name="correction"
            type="text"
            value={correction}
            onChange={(e) => setCorrection(e.target.value)}
            maxLength={500}
            placeholder="Nama, NIP, atau jabatan yang perlu dikoreksi…"
            className="field-input flex-1"
          />
          <button type="submit" disabled={sendingCorrection || !correction.trim()} className="btn-primary">
            <Send className="h-4 w-4" aria-hidden="true" />
            {sendingCorrection ? 'Mengirim…' : 'Kirim'}
          </button>
        </div>
      </form>

      {dialogOpen && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeDialog()}>
          <form className="modal-panel" role="dialog" aria-modal="true" aria-labelledby={id('title')} onSubmit={handleSave} noValidate>
            <div className="modal-header">
              <h2 id={id('title')} className="text-lg font-bold text-slate-900 dark:text-white">
                {editing ? 'Ubah Data Pegawai' : 'Tambah Pegawai'}
              </h2>
              <button type="button" onClick={closeDialog} aria-label="Tutup" className="btn-icon">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="modal-body">
              <div className="field">
                <label htmlFor={id('name')} className="field-label field-label--required">Nama lengkap &amp; gelar</label>
                <input ref={nameRef} id={id('name')} name="name" value={form.name} onChange={(e) => setField('name', e.target.value)} autoComplete="off" required className="field-input" />
              </div>

              <div className="flex items-center gap-4">
                <Avatar src={form.avatarUrl} size="lg" />
                <div className="field min-w-0 flex-1">
                  <label htmlFor={id('photo')} className="field-label">Foto</label>
                  <input ref={fileRef} id={id('photo')} name="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhoto} disabled={photoBusy} className="field-file" />
                  {form.avatarUrl && (
                    <button type="button" onClick={() => setField('avatarUrl', '')} className="self-start text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400">
                      Hapus foto
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="field">
                  <label htmlFor={id('birth')} className="field-label">Tanggal lahir</label>
                  <input id={id('birth')} name="birthDate" type="date" value={form.birthDate} onChange={(e) => setField('birthDate', e.target.value)} max={new Date().toISOString().slice(0, 10)} className="field-input" />
                </div>
                <div className="field">
                  <label htmlFor={id('kgb')} className="field-label">KGB berikutnya</label>
                  <input id={id('kgb')} name="nextSalaryReviewDate" type="date" value={form.nextSalaryReviewDate} onChange={(e) => setField('nextSalaryReviewDate', e.target.value)} className="field-input" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="field">
                  <label htmlFor={id('username')} className="field-label field-label--required">Username</label>
                  <input
                    id={id('username')}
                    name="username"
                    value={form.username}
                    onChange={(e) => setField('username', e.target.value.toLowerCase().replace(/\s+/g, '.'))}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    className="field-input font-mono"
                  />
                </div>
                <div className="field">
                  <label htmlFor={id('nip')} className="field-label">NIP</label>
                  <input id={id('nip')} name="nipNik" value={form.nipNik} onChange={(e) => setField('nipNik', e.target.value)} inputMode="numeric" autoComplete="off" className="field-input font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="field">
                  <label htmlFor={id('category')} className="field-label">Kategori</label>
                  <select id={id('category')} name="category" value={form.category} onChange={(e) => handleCategoryChange(e.target.value as EmployeeCategory)} className="field-input">
                    <option value="ASN">ASN / PPPK</option>
                    <option value="NON_ASN">Non-ASN / PPNPN</option>
                    <option value="MAGANG">Magang / PKL</option>
                    <option value="SATUAN_PENGAMAN">Satuan Pengaman &amp; Operasional</option>
                  </select>
                </div>
                {superAdmin && form.category !== 'MAGANG' && (
                  <div className="field">
                    <label htmlFor={id('role')} className="field-label">Hak akses</label>
                    <select id={id('role')} name="role" value={form.role} onChange={(e) => setField('role', e.target.value as UserRole)} className="field-input">
                      <option value="USER">Pegawai</option>
                      <option value="ADMIN_OPERASIONAL">Admin Operasional</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor={id('job')} className="field-label">Jabatan</label>
                <input id={id('job')} name="jobTitle" value={form.jobTitle} onChange={(e) => setField('jobTitle', e.target.value)} autoComplete="off" className="field-input" />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="field">
                  <label htmlFor={id('division')} className="field-label">Unit</label>
                  <select id={id('division')} name="divisionName" value={form.divisionName} onChange={(e) => setField('divisionName', e.target.value)} className="field-input">
                    {DIVISION_OPTIONS.map((d) => (
                      <option key={d.name} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={id('status')} className="field-label">Status</label>
                  <select id={id('status')} name="status" value={form.status} onChange={(e) => setField('status', e.target.value as EmployeeStatus)} className="field-input">
                    {(Object.keys(STATUS_LABEL) as EmployeeStatus[]).map((s) => (
                      <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="field">
                  <label htmlFor={id('salary')} className="field-label">Nominal gaji bulanan (Rp)</label>
                  <input
                    id={id('salary')}
                    name="monthlySalary"
                    value={form.monthlySalary}
                    onChange={(e) => setField('monthlySalary', e.target.value.replace(/[^\d]/g, ''))}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Kosongkan bila belum diisi"
                    className="field-input font-mono"
                  />
                </div>
                <div className="field">
                  <label htmlFor={id('salaryNote')} className="field-label">Catatan gaji</label>
                  <input
                    id={id('salaryNote')}
                    name="salaryNote"
                    value={form.salaryNote}
                    onChange={(e) => setField('salaryNote', e.target.value)}
                    maxLength={80}
                    autoComplete="off"
                    placeholder="Opsional, mis. gaji pokok + tunjangan"
                    className="field-input"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor={id('email')} className="field-label">Email</label>
                <input id={id('email')} name="email" type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} autoComplete="off" spellCheck={false} className="field-input" />
              </div>
            </div>

            <div className="modal-footer">
              {formError && <p role="alert" className="alert-error sm:mr-auto sm:self-center">{formError}</p>}
              <button type="button" onClick={closeDialog} disabled={saving} className="btn-secondary">Batal</button>
              <button type="submit" disabled={saving || photoBusy} className="btn-primary">{saving ? 'Menyimpan…' : 'Simpan'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
