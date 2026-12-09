import React, { useEffect, useState } from 'react';
import { Plus, Clock, MapPin, User, CheckCircle2, Trash2, Filter, Settings2, X } from 'lucide-react';
import { ScheduleItem } from '../../types';

interface JadwalViewProps {
  schedules: ScheduleItem[];
  scheduleCategories: { id: string; name: string }[];
  onAddSchedule: (item: ScheduleItem) => void;
  onDeleteSchedule: (id: string) => void;
  onAddScheduleCategory: (name: string) => Promise<void>;
  onDeleteScheduleCategory: (id: string) => Promise<void>;
}

export const JadwalView: React.FC<JadwalViewProps> = ({
  schedules,
  scheduleCategories,
  onAddSchedule,
  onDeleteSchedule,
  onAddScheduleCategory,
  onDeleteScheduleCategory,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(new Date().toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState('09:00');
  const [location, setLocation] = useState('Ruang Rapat 2 (Lt. 2)');
  const [category, setCategory] = useState<string>(scheduleCategories[0]?.id || 'RAPAT');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');

  useEffect(() => {
    if (!scheduleCategories.some((c) => c.id === category)) {
      setCategory(scheduleCategories[0]?.id || '');
    }
  }, [scheduleCategories, category]);

  const categoryName = (id: string) =>
    scheduleCategories.find((c) => c.id === id)?.name || id.replace(/_/g, ' ');

  const filtered = schedules.filter(
    (s) => selectedCategory === 'ALL' || s.category === selectedCategory
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !category) return;

    const parsedDate = new Date(`${dateStr}T00:00:00`);
    const displayDate = parsedDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    const fullDateTime = `${dateStr} ${timeStr} WIB`;

    const newItem: ScheduleItem = {
      id: `sch-${Date.now()}`,
      title,
      dateStr: displayDate,
      timeStr,
      fullDateTime,
      location,
      category,
      organizer: 'Anda'
    };

    onAddSchedule(newItem);
    setTitle('');
    setShowModal(false);
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Hapus jadwal kegiatan: "${name}"?`)) {
      onDeleteSchedule(id);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await onAddScheduleCategory(newCategoryName.trim());
      setNewCategoryName('');
      setCategoryError('');
    } catch (err: any) {
      setCategoryError(err?.message || 'Gagal menambah kategori.');
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!confirm(`Hapus kategori agenda "${name}"?`)) return;
    try {
      await onDeleteScheduleCategory(id);
      setCategoryError('');
    } catch (err: any) {
      setCategoryError(err?.message || 'Gagal menghapus kategori.');
    }
  };

  return (
    <div className="space-y-6">

      {/* Title & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Jadwal Kegiatan & Kalender Operasional Balai
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Agenda pengujian laboratorium, jadwal sprint tim IT, rapat koordinasi pimpinan, dan audit akreditasi
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => { setShowCategoryModal(true); setCategoryError(''); }}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-md shadow-sm hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            <span>Kelola Kategori</span>
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="px-3.5 py-2 bg-bpp-amber hover:bg-bpp-amber-hover text-white text-xs font-bold rounded-md shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Jadwal Baru</span>
          </button>
        </div>
      </div>

      {/* Filter Category */}
      <div className="flex items-center gap-1.5 text-xs overflow-x-auto pb-1 sm:pb-0">
        <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-1" />
        {[{ id: 'ALL', name: 'Semua Agenda' }, ...scheduleCategories].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedCategory(tab.id)}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors shrink-0 cursor-pointer ${
              selectedCategory === tab.id
                ? 'bg-bpp-marine text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.name}
          </button>
        ))}
      </div>

      {/* Schedule Items Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 shadow-sm flex flex-col justify-between hover:border-bpp-marine/50 transition-colors"
          >
            <div>
              {/* Category Pill & Date */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="min-w-0 truncate text-[10px] font-bold px-2 py-0.5 bg-blue-50 text-bpp-marine border border-blue-200 dark:bg-blue-950 dark:border-blue-800 dark:text-blue-300 rounded">
                  {categoryName(item.category)}
                </span>
                <span className="shrink-0 font-mono text-xs font-bold text-bpp-amber">
                  {item.dateStr}
                </span>
              </div>

              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-2 leading-snug">
                {item.title}
              </h2>

              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>{item.timeStr} WIB</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{item.location}</span>
                </div>
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">PJ: {item.organizer}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Terjadwal Resmi</span>
              </span>

              <button
                onClick={() => handleDelete(item.id, item.title)}
                title="Hapus Agenda"
                className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Add Schedule */}
      {showModal && (
        <div className="modal-backdrop backdrop-blur-sm">
          <div className="modal-panel max-w-md">
            <div className="modal-header">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Tambah Jadwal Kegiatan Balai
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Masukkan agenda resmi ke kalender operasional Balai Uji Standar PPMHKP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Tutup tambah jadwal"
                className="btn-icon h-11 w-11 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="modal-body space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kegiatan / Agenda
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Kalibrasi Spektrofotometer AAS Lab Kimia"
                  className="w-full min-h-[44px] p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-bpp-marine"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal *
                  </label>
                  <input
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="w-full min-h-[44px] p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Waktu (WIB)
                  </label>
                  <input
                    type="text"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    className="w-full min-h-[44px] p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Lokasi / Ruangan
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[44px] p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Kategori Agenda
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                >
                  {scheduleCategories.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>

              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" className="btn-primary">
                  Simpan Jadwal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Manage Categories */}
      {showCategoryModal && (
        <div className="modal-backdrop backdrop-blur-sm">
          <div className="modal-panel max-w-md">
            <div className="modal-header">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Kelola Kategori Agenda
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tambah atau hapus kategori yang dipakai untuk mengelompokkan jadwal kegiatan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                aria-label="Tutup kelola kategori"
                className="btn-icon h-11 w-11 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="modal-body">
            <form onSubmit={handleAddCategory} className="flex items-center gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Nama kategori baru"
                className="min-h-[44px] flex-1 p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-bpp-marine"
              />
              <button
                type="submit"
                className="btn-primary px-4"
              >
                Tambah
              </button>
            </form>

            {categoryError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{categoryError}</p>
            )}

            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {scheduleCategories.map((option) => (
                <div
                  key={option.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {option.name}
                  </span>
                  <button
                    onClick={() => handleDeleteCategory(option.id, option.name)}
                    title="Hapus kategori"
                    aria-label={`Hapus kategori ${option.name}`}
                    className="btn-icon h-10 w-10 shrink-0 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {scheduleCategories.length === 0 && (
                <p className="text-xs text-slate-400">Belum ada kategori agenda.</p>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
