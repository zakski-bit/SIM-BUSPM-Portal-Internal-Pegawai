import React, { useState } from 'react';
import { X, KeyRound, User, CheckCircle2, AlertCircle, Eye, EyeOff, Save } from 'lucide-react';
import { Employee, getRoleLabel } from '../types';
import { api } from '../utils/api';
import { isPresentNow } from '../utils/presence';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: Employee;
  onUserUpdated: (updated: Employee) => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUserUpdated,
}) => {
  const [activeSection, setActiveSection] = useState<'PROFILE' | 'PASSWORD'>('PASSWORD');

  // Profile state
  const [email, setEmail] = useState(currentUser.email || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [status, setStatus] = useState(currentUser.status || 'AKTIF');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: 'Password baru minimal harus 6 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Konfirmasi password baru tidak sama.' });
      return;
    }

    setSaving(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      onUserUpdated({ ...currentUser, mustChangePassword: false });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', text: 'Password Anda berhasil diperbarui dan tersimpan aman di database.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal mengganti password.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const { user } = await api.updateProfile({ email, phone, status });
      onUserUpdated(user);
      setFeedback({ type: 'success', text: 'Profil kontak dan status kerja Anda berhasil diperbarui.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal memperbarui profil.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop backdrop-blur-sm">
      <div className="modal-panel max-w-lg">
        {/* Header */}
        <div className="modal-header">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-slate-900 dark:text-white">Pengaturan Akun Saya</h2>
            <p className="truncate text-xs text-slate-600 dark:text-slate-400">
              {currentUser.name} • {getRoleLabel(currentUser.role)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan akun"
            className="btn-icon h-11 w-11 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">
          <button
            type="button"
            onClick={() => { setActiveSection('PASSWORD'); setFeedback(null); }}
            className={`min-h-[46px] flex items-center justify-center gap-2 cursor-pointer border-b-2 transition-colors ${
              activeSection === 'PASSWORD'
                ? 'border-bpp-marine text-bpp-marine dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Ubah Password</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveSection('PROFILE'); setFeedback(null); }}
            className={`min-h-[46px] flex items-center justify-center gap-2 cursor-pointer border-b-2 transition-colors ${
              activeSection === 'PROFILE'
                ? 'border-bpp-marine text-bpp-marine dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Data Profil & Status</span>
          </button>
        </div>

        <div className="modal-body">
          {feedback && (
            <div
              className={`p-3.5 rounded-md border text-sm font-medium flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-200'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {activeSection === 'PASSWORD' ? (
            <form onSubmit={handleSavePassword} className="space-y-4">
              {currentUser.mustChangePassword && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  Anda masih memakai password awal. Buat password pribadi Anda.
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Password Saat Ini
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Password Baru (Minimal 6 karakter)
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Ketik password baru"
                  required
                  minLength={6}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ulangi Password Baru
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password baru"
                  required
                  minLength={6}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPasswords((p) => !p)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-bpp-marine dark:text-blue-400 hover:underline cursor-pointer"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{showPasswords ? 'Sembunyikan karakter password' : 'Tampilkan karakter password'}</span>
              </button>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 text-sm font-bold text-white bg-bpp-marine hover:bg-bpp-marine-dark disabled:bg-slate-400 rounded-md flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md border border-slate-200 dark:border-slate-700 text-xs sm:text-sm">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Username</span>
                  <strong className="font-mono text-slate-900 dark:text-white">@{currentUser.username}</strong>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">NIP</span>
                  <strong className="font-mono text-slate-900 dark:text-white">{currentUser.nipNik || '-'}</strong>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Email Kedinasan
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  No. WhatsApp / Telepon
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 0812-3456-7890"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Status Kerja Saat Ini
                </label>
                {isPresentNow(currentUser.id) && (
                  <span className="mb-2 inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200">
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                    Hadir sekarang
                  </span>
                )}
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  <option value="AKTIF">Aktif Bertugas</option>
                  <option value="DINAS_LUAR">Dinas Luar</option>
                  <option value="CUTI">Cuti</option>
                  <option value="IZIN">Izin</option>
                </select>
                <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Indikator “Hadir” menyala otomatis selama Anda membuka portal, dan padam saat portal ditutup.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 text-sm font-bold text-white bg-bpp-marine hover:bg-bpp-marine-dark disabled:bg-slate-400 rounded-md flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Profil'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
