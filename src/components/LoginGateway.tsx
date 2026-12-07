import React, { useState } from 'react';
import { ArrowRight, Lock, User, AlertCircle, HelpCircle, ShieldCheck, Eye, EyeOff, Type } from 'lucide-react';
import { Employee } from '../types';
import { api } from '../utils/api';

interface LoginGatewayProps {
  onLoginSuccess: (user: Employee) => void;
  isSeniorMode?: boolean;
  onToggleSeniorMode?: () => void;
}

export const LoginGateway: React.FC<LoginGatewayProps> = ({
  onLoginSuccess,
  isSeniorMode = false,
  onToggleSeniorMode,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  const performLogin = async (ident: string, pass: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const { user } = await api.login(ident.trim(), pass);
      onLoginSuccess(user);
    } catch (err: any) {
      setError(err?.message || 'Gagal masuk. Periksa kembali NIP/Username dan password Anda.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Mohon masukkan NIP atau Username serta password Anda.');
      return;
    }
    await performLogin(identifier, password);
  };

  const handleQuickLogin = async (username: string) => {
    setIdentifier(username);
    setPassword('buspm2026');
    await performLogin(username, 'buspm2026');
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-slate-900 font-sans">
      {/* Dual Image Background */}
      <div className="absolute inset-0 z-0 grid grid-cols-1 md:grid-cols-2 pointer-events-none select-none">
        <div className="relative h-full w-full overflow-hidden bg-blue-950">
          <img
            src="/bg-login-left-clean.jpg"
            alt="Laboratorium Pengujian BPP MHKP"
            className="w-full h-full object-cover object-center opacity-85 filter contrast-105"
          />
          <div className="absolute inset-0 bg-blue-950/30 backdrop-blur-[1px]" />
        </div>
        <div className="relative h-full w-full overflow-hidden bg-slate-950">
          <img
            src="/bg-login-right-clean.jpg"
            alt="Pengendalian Mutu Hasil Perikanan BPP MHKP"
            className="w-full h-full object-cover object-center opacity-85 filter contrast-105"
          />
          <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px]" />
        </div>
      </div>

      <div className="absolute inset-0 z-0 bg-gradient-to-t from-slate-950/75 via-slate-900/45 to-slate-950/65 pointer-events-none" />

      {/* Main Login Card */}
      <div className="relative z-10 w-full max-w-lg mx-4 my-8">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl p-6 sm:p-8 transition-colors">
          {/* Senior-Friendly Font Size Toggle */}
          {onToggleSeniorMode && (
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={onToggleSeniorMode}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  isSeniorMode
                    ? 'bg-bpp-marine text-white border-bpp-marine'
                    : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                }`}
              >
                <Type className="w-4 h-4" />
                <span>{isSeniorMode ? 'Mode Teks Besar: Aktif' : 'Perbesar Teks'}</span>
              </button>
            </div>
          )}

          {/* Header BPP MHKP */}
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <img
                src="/logo-bppmhkp.png"
                alt="Logo Resmi BPP MHKP"
                className="h-16 w-auto object-contain"
              />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              SIM-BUSPM — Portal Internal Pegawai
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Balai Uji Standar PPMHKP Jakarta • KKP RI
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-md text-sm font-medium text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                NIP atau Username Akun
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <User className="w-5 h-5" />
                </div>
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Contoh: 198212312006041003 atau ahmad.jauhari"
                  autoComplete="username"
                  className="w-full min-h-[46px] pl-11 pr-4 py-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white placeholder-slate-400 focus:border-bpp-marine"
                  required
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Bisa menggunakan NIP (dengan atau tanpa spasi) maupun Username.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="text-sm font-bold text-slate-800 dark:text-slate-200"
                >
                  Password Akun
                </label>
                <button
                  type="button"
                  className="text-xs text-bpp-marine dark:text-blue-400 hover:underline font-semibold cursor-pointer py-1"
                  onClick={() => setShowHelpModal(true)}
                >
                  Lupa atau butuh bantuan?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Lock className="w-5 h-5" />
                </div>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  autoComplete="current-password"
                  className="w-full min-h-[46px] pl-11 pr-24 py-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white placeholder-slate-400 focus:border-bpp-marine"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{showPassword ? 'Tutup' : 'Lihat'}</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[48px] py-3 px-4 bg-bpp-amber hover:bg-bpp-amber-hover disabled:bg-slate-400 text-white text-base font-bold rounded-md shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isLoading ? 'Memeriksa Akun...' : 'Masuk ke Portal SIM-BUSPM'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          {/* Quick Demo Access for 3 Roles */}
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-600 dark:text-slate-300 text-center mb-3 font-semibold">
              Masuk Cepat (Password Awal: <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-mono">buspm2026</code>):
            </p>
            <div className="space-y-2">
              <button
                type="button"
                id="quick-login-superadmin"
                onClick={() => handleQuickLogin('zaki.it')}
                disabled={isLoading}
                className="w-full min-h-[44px] py-2 px-3.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 text-xs sm:text-sm font-bold border border-indigo-200 dark:border-indigo-800 rounded-md transition-colors text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>Zaki Abdussalam (@zaki.it)</span>
                <span className="text-[11px] bg-indigo-700 text-white px-2 py-0.5 rounded font-semibold shrink-0">
                  Super Admin
                </span>
              </button>

              <button
                type="button"
                id="quick-login-jauhari"
                onClick={() => handleQuickLogin('ahmad.jauhari')}
                disabled={isLoading}
                className="w-full min-h-[44px] py-2 px-3.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 text-bpp-marine dark:text-blue-200 text-xs sm:text-sm font-bold border border-blue-200 dark:border-blue-800 rounded-md transition-colors text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>Ahmad Jauhari, S.St.Pi, M.Sc</span>
                <span className="text-[11px] bg-bpp-marine text-white px-2 py-0.5 rounded font-semibold shrink-0">
                  Admin Operasional
                </span>
              </button>

              <button
                type="button"
                id="quick-login-zaenal"
                onClick={() => handleQuickLogin('zaenal.arifin')}
                disabled={isLoading}
                className="w-full min-h-[44px] py-2 px-3.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold border border-slate-200 dark:border-slate-700 rounded-md transition-colors text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>Zaenal Arifin A.Md (@zaenal.arifin)</span>
                <span className="text-[11px] bg-slate-600 text-white px-2 py-0.5 rounded font-semibold shrink-0">
                  User (Pegawai)
                </span>
              </button>
            </div>
          </div>

          <div className="mt-5 text-center">
            <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <ShieldCheck className="w-4 h-4 text-bpp-marine" />
              <span>Ekonomi Biru Indonesia Emas • BerAKHLAK</span>
            </div>
          </div>
        </div>

        <div className="mt-3 text-center">
          <p className="text-xs text-white/90 drop-shadow-sm flex items-center justify-center gap-1.5 font-medium">
            <HelpCircle className="w-4 h-4" />
            <span>Subbagian Tata Usaha Balai Uji Standar PPMHKP Cipayung Jakarta</span>
          </p>
        </div>
      </div>

      {/* Help Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 max-w-md w-full shadow-2xl text-slate-800 dark:text-slate-200">
            <div className="flex items-center gap-2 mb-3 text-bpp-marine dark:text-blue-400 font-bold text-base">
              <HelpCircle className="w-5 h-5 text-bpp-amber" />
              <span>Panduan Masuk Akun SIM-BUSPM</span>
            </div>
            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <p>
                1. Masukkan <strong>NIP</strong> Anda (boleh pakai spasi atau tanpa spasi) atau <strong>Username</strong> (contoh: <code>zaenal.arifin</code>).
              </p>
              <p>
                2. Untuk masuk pertama kali, gunakan password awal: <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-bold">buspm2026</code>.
              </p>
              <p>
                3. Setelah berhasil masuk, silakan ubah password Anda melalui menu <strong>Akun Saya</strong> di pojok kanan atas.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                Jika lupa password, hubungi Admin Operasional (Subbagian Tata Usaha) atau Tim IT Balai untuk mereset ke password awal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full min-h-[44px] mt-5 py-2.5 bg-bpp-marine hover:bg-bpp-marine-dark text-white text-sm font-bold rounded-md shadow-sm transition-colors cursor-pointer"
            >
              Saya Mengerti, Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
