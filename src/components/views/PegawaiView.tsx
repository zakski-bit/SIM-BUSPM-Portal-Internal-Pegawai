import React, { useState } from 'react';
import {
  Search,
  HelpCircle,
  Send,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  ShieldCheck,
  KeyRound,
  X,
} from 'lucide-react';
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

export const PegawaiView: React.FC<PegawaiViewProps> = ({
  employees,
  currentUser,
  onRefreshData,
  searchFilter = '',
}) => {
  const [selectedDivision, setSelectedDivision] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState(searchFilter);

  const [questionText, setQuestionText] = useState('');
  const [questionSubmitted, setQuestionSubmitted] = useState(false);

  // CRUD Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formNip, setFormNip] = useState('');
  const [formCategory, setFormCategory] = useState<EmployeeCategory>('ASN');
  const [formRole, setFormRole] = useState<UserRole>('USER');
  const [formJobTitle, setFormJobTitle] = useState('');
  const [formDivisionName, setFormDivisionName] = useState('Subbagian Tata Usaha');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formStatus, setFormStatus] = useState<EmployeeStatus>('AKTIF');
  const [formNote, setFormNote] = useState('✓');
  const [formAvatar, setFormAvatar] = useState('');
  const [formBirthDate, setFormBirthDate] = useState('');
  const [formSalaryDate, setFormSalaryDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = canManageEmployees(currentUser.role);
  const superAdmin = isSuperAdmin(currentUser.role);

  const divisionFilters = [
    { id: 'ALL', name: 'Semua Unit' },
    { id: 'Pimpinan Balai', name: 'Pimpinan' },
    { id: 'Tata Usaha', name: 'Tata Usaha' },
    { id: 'Lab Kimia', name: 'Lab Kimia' },
    { id: 'Lab Mikrobiologi', name: 'Lab Mikrobiologi' },
    { id: 'Lab Patologi', name: 'Lab Patologi' },
    { id: 'Fungsional', name: 'Jabatan Fungsional' },
  ];

  const effectiveSearch = (searchQuery || searchFilter).trim().toLowerCase();

  const filtered = employees.filter((emp) => {
    const matchesDiv = selectedDivision === 'ALL' || emp.divisionName.includes(selectedDivision);
    const matchesSearch =
      !effectiveSearch ||
      emp.name.toLowerCase().includes(effectiveSearch) ||
      emp.nipNik.toLowerCase().includes(effectiveSearch) ||
      emp.username.toLowerCase().includes(effectiveSearch) ||
      emp.jobTitle.toLowerCase().includes(effectiveSearch) ||
      (emp.verificationNote || '').toLowerCase().includes(effectiveSearch) ||
      emp.divisionName.toLowerCase().includes(effectiveSearch);
    return matchesDiv && matchesSearch;
  });

  const handleOpenAddModal = () => {
    setEditingEmp(null);
    setFormName('');
    setFormUsername('');
    setFormNip('');
    setFormCategory('ASN');
    setFormRole('USER');
    setFormJobTitle('');
    setFormDivisionName('Subbagian Tata Usaha');
    setFormEmail('');
    setFormPhone('-');
    setFormStatus('AKTIF');
    setFormNote('✓');
    setFormAvatar('');
    setFormBirthDate('');
    setFormSalaryDate('');
    setFormError(null);
    setShowModal(true);
  };

  const handleOpenEditModal = (emp: Employee) => {
    setEditingEmp(emp);
    setFormName(emp.name);
    setFormUsername(emp.username);
    setFormNip(emp.nipNik === '-' ? '' : emp.nipNik);
    setFormCategory(emp.category);
    setFormRole(emp.role);
    setFormJobTitle(emp.jobTitle);
    setFormDivisionName(emp.divisionName);
    setFormEmail(emp.email);
    setFormPhone(emp.phone);
    setFormStatus(emp.status);
    setFormNote(emp.verificationNote || '');
    setFormAvatar(emp.avatarUrl || '');
    setFormBirthDate(emp.birthDate || '');
    setFormSalaryDate(emp.nextSalaryReviewDate || '');
    setFormError(null);
    setShowModal(true);
  };

  const handleCategoryChange = (nextCategory: EmployeeCategory) => {
    setFormCategory(nextCategory);
    if (nextCategory === 'MAGANG') {
      setFormRole('USER');
      if (!editingEmp && !formJobTitle.trim()) {
        setFormJobTitle('Peserta Magang');
      }
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formName.trim() || !formUsername.trim()) {
      setFormError('Nama lengkap dan Username wajib diisi.');
      return;
    }

    const divMatch = DIVISION_OPTIONS.find((d) => d.name === formDivisionName);
    const divisionId = divMatch ? divMatch.id : 'div-tu';

    setSaving(true);
    try {
      const payload = {
        name: formName.trim(),
        username: formUsername.trim().toLowerCase().replace(/\s+/g, '.'),
        nipNik: formNip.trim() || '-',
        category: formCategory,
        role: formCategory === 'MAGANG' ? 'USER' : superAdmin ? formRole : editingEmp ? editingEmp.role : 'USER',
        jobTitle: formJobTitle.trim() || '-',
        divisionId,
        divisionName: formDivisionName,
        email: formEmail.trim() || `${formUsername.trim().toLowerCase()}@kkp.go.id`,
        phone: formPhone.trim() || '-',
        status: formStatus,
        verificationNote: formNote.trim(),
        avatarUrl: formAvatar,
        birthDate: formBirthDate,
        nextSalaryReviewDate: formSalaryDate,
      };

      if (editingEmp) {
        await api.updateEmployee(editingEmp.id, payload);
      } else {
        await api.createEmployee(payload);
      }
      await onRefreshData();
      setShowModal(false);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan data pegawai.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (emp: Employee) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus data pegawai "${emp.name}" (@${emp.username})?`)) {
      return;
    }
    try {
      await api.deleteEmployee(emp.id);
      await onRefreshData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus pegawai.');
    }
  };

  const handleResetPassword = async (emp: Employee) => {
    if (!confirm(`Reset password "${emp.name}" kembali ke password default (buspm2026)?`)) {
      return;
    }
    try {
      await api.resetEmployeePassword(emp.id);
      alert(`Password ${emp.name} berhasil direset ke: buspm2026`);
    } catch (err: any) {
      alert(err?.message || 'Gagal mereset password.');
    }
  };

  const handleSendQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    setQuestionSubmitted(true);
    setQuestionText('');
    setTimeout(() => setQuestionSubmitted(false), 4000);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Direktori Pegawai ({employees.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            ASN, PPPK, Non-ASN, dan Magang BUSPPMHKP Jakarta
          </p>
        </div>

        {canManage && (
          <button
            onClick={handleOpenAddModal}
            className="min-h-[40px] px-3.5 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-xs sm:text-sm font-bold rounded-md shadow-sm transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pegawai</span>
          </button>
        )}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, NIP, username, atau unit..."
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {divisionFilters.map((div) => (
            <button
              key={div.id}
              onClick={() => setSelectedDivision(div.id)}
              className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedDivision === div.id
                  ? 'bg-bpp-marine text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {div.name}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Seamless Table Rows with Simple SVG */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-3.5 w-10 text-center">#</th>
                <th className="py-2.5 px-3.5">Pegawai</th>
                <th className="py-2.5 px-3.5">Jabatan &amp; Unit</th>
                <th className="py-2.5 px-3.5">Kategori</th>
                <th className="py-2.5 px-3.5 text-center">Status</th>
                {canManage && <th className="py-2.5 px-3.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((emp, idx) => {
                const canEditThis = canManage && (superAdmin || emp.role !== 'SUPER_ADMIN');
                return (
                  <tr
                    key={emp.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-3.5 text-center text-xs font-mono text-slate-400">
                      {emp.noUrut || idx + 1}
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2.5">
                        {emp.avatarUrl ? (
                          <img
                            src={emp.avatarUrl}
                            alt={emp.name}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <svg
                            viewBox="0 0 32 32"
                            aria-hidden="true"
                            className="w-8 h-8 shrink-0 text-bpp-marine dark:text-blue-400"
                          >
                            <circle
                              cx="16"
                              cy="16"
                              r="15"
                              fill="currentColor"
                              fillOpacity="0.1"
                              stroke="currentColor"
                              strokeOpacity="0.2"
                            />
                            <circle cx="16" cy="12" r="4.5" fill="currentColor" fillOpacity="0.75" />
                            <path
                              d="M8.5 24.5c1.5-3.5 4.2-5 7.5-5s6 1.5 7.5 5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeOpacity="0.75"
                            />
                          </svg>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[230px]">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                            @{emp.username}
                            {emp.nipNik && emp.nipNik !== '-' ? ` · ${emp.nipNik}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="font-medium text-slate-800 dark:text-slate-200 text-xs sm:text-[13px]">
                        {emp.jobTitle || '-'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.divisionName}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            emp.category === 'MAGANG'
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                              : emp.category === 'ASN'
                                ? 'bg-blue-50 dark:bg-blue-950/50 text-bpp-marine dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {getCategoryLabel(emp.category)}
                        </span>
                        {emp.role !== 'USER' && (
                          <span
                            title={emp.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin Operasional'}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-bpp-marine dark:text-blue-300"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{emp.role === 'SUPER_ADMIN' ? 'IT' : 'Admin'}</span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          emp.status === 'AKTIF'
                            ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                        }`}
                      >
                        {emp.status === 'AKTIF'
                          ? 'Aktif'
                          : emp.status === 'DINAS_LUAR'
                            ? 'Dinas'
                            : emp.status === 'CUTI'
                              ? 'Cuti'
                              : 'Izin'}
                      </span>
                    </td>

                    {canManage && (
                      <td className="py-2.5 px-3.5 text-right">
                        {canEditThis ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleResetPassword(emp)}
                              title="Reset password ke buspm2026"
                              aria-label={`Reset password ${emp.name}`}
                              className="p-1.5 rounded text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/50 cursor-pointer"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(emp)}
                              title="Ubah data"
                              aria-label={`Ubah ${emp.name}`}
                              className="p-1.5 rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            {emp.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => handleDelete(emp)}
                                title="Hapus"
                                aria-label={`Hapus ${emp.name}`}
                                className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className="py-8 text-center text-xs text-slate-500">
                    Tidak ada pegawai yang sesuai filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Helpdesk / Question Box */}
      <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-2">
          <HelpCircle className="w-4 h-4 text-bpp-amber" />
          <span>Koreksi Data Pegawai</span>
        </div>
        {questionSubmitted && (
          <div className="mb-2.5 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Pesan diteruskan ke Subbagian Tata Usaha.</span>
          </div>
        )}
        <form onSubmit={handleSendQuestion} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Laporkan koreksi nama, NIP, atau jabatan..."
            className="flex-1 min-h-[38px] px-3 py-1.5 text-xs sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
          />
          <button
            type="submit"
            className="min-h-[38px] px-4 py-1.5 bg-bpp-marine hover:bg-bpp-marine-dark text-white text-xs sm:text-sm font-bold rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Kirim</span>
          </button>
        </form>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingEmp ? 'Ubah Data Pegawai' : 'Tambah Pegawai Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-md">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveEmployee} className="space-y-4">
              <div>
                <label className="block text-sm font-bold mb-1">Nama Lengkap & Gelar *</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="text-sm font-bold">Foto Pegawai
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (file.size > 2 * 1024 * 1024) { setFormError('Foto maksimal 2 MB.'); return; }
                    const reader = new FileReader();
                    reader.onload = () => setFormAvatar(String(reader.result || ''));
                    reader.readAsDataURL(file);
                  }} className="mt-1 block w-full text-xs font-normal" />
                </label>
                <label className="text-sm font-bold">Tanggal lahir
                  <input type="date" value={formBirthDate} onChange={(e) => setFormBirthDate(e.target.value)} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white px-2 text-sm dark:bg-slate-800" />
                </label>
                <label className="text-sm font-bold">Tanggal KGB berikutnya
                  <input type="date" value={formSalaryDate} onChange={(e) => setFormSalaryDate(e.target.value)} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white px-2 text-sm dark:bg-slate-800" />
                </label>
              </div>
              {formAvatar && <img src={formAvatar} alt="Pratinjau foto pegawai" className="h-16 w-16 rounded-full object-cover" />}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold mb-1">Username Akun *</label>
                  <input
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="misal: budi.santoso"
                    required
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1">NIP (opsional)</label>
                  <input
                    type="text"
                    value={formNip}
                    onChange={(e) => setFormNip(e.target.value)}
                    placeholder="Kosongkan jika belum ada"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold mb-1">Kategori</label>
                  <select
                    value={formCategory}
                    onChange={(e) => handleCategoryChange(e.target.value as EmployeeCategory)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    <option value="ASN">ASN / PPPK</option>
                    <option value="NON_ASN">Non-ASN / PPNPN</option>
                    <option value="MAGANG">Magang / PKL (User Biasa)</option>
                  </select>
                </div>

                {superAdmin && (
                  <div>
                    <label className="block text-sm font-bold mb-1">Hak Akses (Role)</label>
                    <select
                      value={formCategory === 'MAGANG' ? 'USER' : formRole}
                      onChange={(e) => setFormRole(e.target.value as UserRole)}
                      disabled={formCategory === 'MAGANG'}
                      className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="USER">User (Pegawai)</option>
                      <option value="ADMIN_OPERASIONAL">Admin Operasional</option>
                      <option value="SUPER_ADMIN">Super Admin (IT)</option>
                    </select>
                    {formCategory === 'MAGANG' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Akun Magang otomatis menggunakan role User Biasa.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold mb-1">Jabatan</label>
                <input
                  type="text"
                  value={formJobTitle}
                  onChange={(e) => setFormJobTitle(e.target.value)}
                  placeholder="misal: Analis Lab / Peserta Magang"
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold mb-1">Unit / Divisi</label>
                  <select
                    value={formDivisionName}
                    onChange={(e) => setFormDivisionName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    {DIVISION_OPTIONS.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as EmployeeStatus)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    <option value="AKTIF">AKTIF</option>
                    <option value="CUTI">CUTI</option>
                    <option value="DINAS_LUAR">DINAS LUAR</option>
                    <option value="IZIN">IZIN</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold mb-1">Email</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1">Catatan (Misal: ✓ / PPPK)</label>
                  <input
                    type="text"
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>

              {!editingEmp && (
                <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 p-2.5 rounded">
                  Akun baru otomatis menggunakan password default: <strong>buspm2026</strong>
                </p>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 text-sm font-bold bg-bpp-marine hover:bg-bpp-marine-dark text-white rounded-md cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
