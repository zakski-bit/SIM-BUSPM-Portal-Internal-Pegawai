import React, { useState, useEffect } from 'react';
import { ShieldAlert, X, Download, Activity, Lock, AlertTriangle, Info, RefreshCw } from 'lucide-react';
import { api } from '../utils/api';

interface AuditLogEntry {
  id: string;
  timestamp: string;
  isoDate: string;
  eventType: string;
  actorName: string;
  actorRole: string;
  actorNip: string;
  details: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  ipAddress?: string;
}

interface AuditLogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({ isOpen, onClose }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [loading, setLoading] = useState(false);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await api.getAuditLogs();
      setLogs(res.logs || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadLogs();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filtered = logs.filter((l) => filterSeverity === 'ALL' || l.severity === filterSeverity);

  const handleExportLogs = () => {
    const content = JSON.stringify(logs, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SIM-BUSPM-Audit-Logs-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>KRITIS</span>
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
            <Lock className="w-3.5 h-3.5" />
            <span>PERINGATAN</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-blue-50 text-bpp-marine border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
            <Info className="w-3.5 h-3.5" />
            <span>INFO</span>
          </span>
        );
    }
  };

  return (
    <div className="modal-backdrop backdrop-blur-sm">
      <div className="modal-panel max-w-4xl">
        <div className="modal-header shrink-0 border-transparent bg-slate-900 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden shrink-0 rounded-md border border-rose-500/30 bg-rose-500/20 p-2 sm:block">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
            </div>
            <div className="min-w-0">
              <h2 className="flex flex-wrap items-center gap-2 text-base font-bold">
                <span>Log Aktivitas &amp; Keamanan Sistem</span>
                <span className="rounded bg-indigo-600 px-2 py-0.5 font-mono text-[11px] text-white">Super Admin</span>
              </h2>
              <p className="truncate text-xs text-slate-300">
                Rekam jejak autentikasi, perubahan akun, upload berkas, dan aktivitas database
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup log aktivitas"
            className="btn-icon h-11 w-11 shrink-0 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-semibold mr-1">Filter:</span>
            {['ALL', 'INFO', 'WARNING', 'CRITICAL'].map((sev) => (
              <button
                key={sev}
                onClick={() => setFilterSeverity(sev)}
                className={`min-h-[40px] px-3 py-1.5 rounded-md font-bold cursor-pointer transition-colors ${
                  filterSeverity === sev
                    ? 'bg-bpp-marine text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {sev === 'ALL' ? 'Semua' : sev}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadLogs}
              className="flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              onClick={handleExportLogs}
              className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-bpp-marine px-3 py-1.5 text-xs font-bold text-white hover:bg-bpp-marine-dark cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor JSON</span>
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto bg-white p-3 sm:p-4 dark:bg-[#0B1120]">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p>Belum ada catatan log aktivitas untuk filter ini.</p>
            </div>
          ) : (
            filtered.map((log) => (
              <div
                key={log.id}
                className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {getSeverityBadge(log.severity)}
                    <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {log.eventType}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{log.timestamp}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{log.details}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Pelaku: <strong>{log.actorName}</strong> ({log.actorRole} • {log.actorNip})
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
