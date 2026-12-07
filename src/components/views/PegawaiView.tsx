import React, { useState } from 'react';
import {
  Search,
  Mail,
  Phone,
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
  getRoleLabel,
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Direktori Pegawai BUSPPMHKP Jakarta ({employees.length} Akun)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Daftar aparatur ASN, PPPK, Non-ASN, peserta Magang, dan tim teknis portal beserta status & catatan kepegawaian
          </p>
        </div>

        {canManage && (
          <button
            onClick={handleOpenAddModal}
            className="min-h-[44px] px-4 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-sm font-bold rounded-md shadow-sm transition-colors flex items-center gap-2 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Tambah Pegawai</span>
          </button>
        )}
      </div>

      {/* Role Access Info */}
      {canManage && (
        <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-md flex items-center gap-2.5 text-sm text-bpp-marine dark:text-blue-200 font-medium">
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <span>
            Anda login sebagai <strong>{getRoleLabel(currentUser.role)}</strong>. Anda dapat menambah, mengubah, menghapus data pegawai, dan mereset password akun.
          </span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, NIP, username, jabatan, atau catatan (misal: PPPK Paruh Waktu)..."
            className="w-full min-h-[44px] pl-11 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {divisionFilters.map((div) => (
            <button
              key={div.id}
              onClick={() => setSelectedDivision(div.id)}
              className={`min-h-[42px] px-3.5 py-1.5 rounded-md text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                selectedDivision === div.id
                  ? 'bg-bpp-marine text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-50'
              }`}
            >
              {div.name}
            </button>
          ))}
        </div>
      </div>

      {/* Employee Cards Grid (Senior-friendly & clear) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((emp) => {
          const canEditThis = canManage && (superAdmin || emp.role !== 'SUPER_ADMIN');
          return (
            <div
              key={emp.id}
              className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-md bg-bpp-marine/10 text-bpp-marine dark:bg-blue-950 dark:text-blue-300 font-bold text-base flex items-center justify-center shrink-0 overflow-hidden border border-slate-200 dark:border-slate-700">
                  {emp.avatarUrl ? (
                    <img src={emp.avatarUrl} alt={emp.name} className="w-full h-full object-cover" />
                  ) : (
                    <span>{emp.name.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {emp.noUrut ? `${emp.noUrut}. ` : ''}
                      {emp.name}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold border ${
                        emp.status === 'AKTIF'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {emp.status}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-bpp-marine dark:text-blue-400 mt-0.5">
                    {emp.jobTitle || '-'}
                  </p>

                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600 dark:text-slate-300">
                    <div>
                      <span className="text-slate-500">NIP: </span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {emp.nipNik || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Username: </span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        @{emp.username}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                        emp.category === 'MAGANG'
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {getCategoryLabel(emp.category)}
                    </span>
                    <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-bpp-marine dark:text-blue-300 rounded text-xs font-semibold border border-blue-200 dark:border-blue-800">
                      {getRoleLabel(emp.role)}
                    </span>
                    {emp.verificationNote && (
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold border ${
                          emp.verificationNote === 'X'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                            : 'bg-slate-50 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600'
                        }`}
                      >
                        Catatan: {emp.verificationNote}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5" />
                    <span>{emp.email}</span>
                  </span>
                  {emp.phone && emp.phone !== '-' && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      <span>{emp.phone}</span>
                    </span>
                  )}
                </div>

                {canEditThis && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleResetPassword(emp)}
                      title="Reset password ke default (buspm2026)"
                      className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset PW</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(emp)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Ubah</span>
                    </button>
                    {emp.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleDelete(emp)}
                        className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Helpdesk / Question Box */}
      <div className="p-5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white mb-2">
          <HelpCircle className="w-5 h-5 text-bpp-amber" />
          <span>Kotak Pertanyaan & Koreksi Data Kepegawaian</span>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
          Jika ada kesalahan penulisan nama, NIP, gelar, atau jabatan, silakan kirim pesan ke Admin Operasional / Subbagian Tata Usaha.
        </p>
        {questionSubmitted && (
          <div className="mb-3 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Pesan Anda telah diteruskan ke Subbagian Tata Usaha.</span>
          </div>
        )}
        <form onSubmit={handleSendQuestion} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Tulis pertanyaan atau permintaan pembaruan data..."
            className="flex-1 min-h-[44px] px-4 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
          />
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 bg-bpp-marine hover:bg-bpp-marine-dark text-white text-sm font-bold rounded-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Kirim Pesan</span>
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
