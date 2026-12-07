import React, { useEffect, useState } from 'react';
import { X, Database, Download, HardDrive, RefreshCw, CheckCircle2, Settings } from 'lucide-react';
import { api, formatFileSize } from '../utils/api';

interface SystemDatabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SystemDatabaseModal: React.FC<SystemDatabaseModalProps> = ({ isOpen, onClose }) => {
  const [stats, setStats] = useState<{
    counts: Record<string, number>;
    dbSizeBytes: number;
    uploadsSizeBytes: number;
    settings: Record<string, string>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [portalName, setPortalName] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await api.getDbStats();
      setStats(data);
      setPortalName(data.settings?.portal_name || 'SIM-BUSPM');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSavedMsg(null);
      loadStats();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSettings({ portal_name: portalName });
      setSavedMsg('Konfigurasi sistem berhasil disimpan ke database.');
      loadStats();
    } catch (err: any) {
      alert(err?.message || 'Gagal menyimpan konfigurasi');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-2xl w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 rounded-md border border-indigo-400/30">
              <Database className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h2 className="text-base font-bold">Manajemen Database & Konfigurasi Sistem</h2>
              <p className="text-xs text-slate-300">Khusus Super Admin (IT / System Owner) • SQLite WAL Engine</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {loading || !stats ? (
            <div className="py-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Memuat statistik database...</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">
                    <HardDrive className="w-4 h-4 text-indigo-600" />
                    <span>Ukuran Database (buspm.db)</span>
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {formatFileSize(stats.dbSizeBytes)}
                  </p>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">
                    <HardDrive className="w-4 h-4 text-bpp-amber" />
                    <span>Total Lampiran File (Max 10 MB/file)</span>
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {formatFileSize(stats.uploadsSizeBytes)}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-2">
                  Jumlah Baris per Tabel Database
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {Object.entries(stats.counts).map(([table, count]) => (
                    <div
                      key={table}
                      className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-center"
                    >
                      <div className="text-lg font-extrabold text-bpp-marine dark:text-blue-400">{count}</div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">{table}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
                    Backup Database Asli (.db)
                  </h4>
                  <p className="text-xs text-indigo-700 dark:text-indigo-300">
                    Unduh salinan penuh database SQLite termasuk seluruh akun, chat, jadwal, catatan, dan log.
                  </p>
                </div>
                <a
                  href="/api/admin/db/download"
                  className="min-h-[44px] px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-bold rounded-md inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Backup .DB</span>
                </a>
              </div>

              <form onSubmit={handleSaveSettings} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                  <Settings className="w-4 h-4 text-slate-500" />
                  <span>Konfigurasi Aplikasi</span>
                </div>
                {savedMsg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-md flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{savedMsg}</span>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Nama Portal
                  </label>
                  <input
                    type="text"
                    value={portalName}
                    onChange={(e) => setPortalName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 bg-bpp-marine hover:bg-bpp-marine-dark text-white text-sm font-bold rounded-md cursor-pointer"
                  >
                    Simpan Konfigurasi
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
