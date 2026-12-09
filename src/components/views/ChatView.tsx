import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Hash,
  MessageCircle,
  Search,
  ArrowLeft,
  Paperclip,
  X,
  Download,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { AttachmentItem, ChatMessage, Employee } from '../../types';
import { api, formatFileSize } from '../../utils/api';

interface ChatViewProps {
  currentUser: Employee;
  employees: Employee[];
  channelMessages: Record<string, ChatMessage[]>;
  directMessages: Record<string, ChatMessage[]>;
  onMessageSent: (chatType: 'CHANNEL' | 'DIRECT', roomId: string, msg: ChatMessage) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  currentUser,
  employees,
  channelMessages,
  directMessages,
  onMessageSent,
}) => {
  const [chatMode, setChatMode] = useState<'CHANNEL' | 'DIRECT'>('CHANNEL');
  const [activeChannelId, setActiveChannelId] = useState('umum');

  const otherEmployees = employees.filter((e) => e.id !== currentUser.id);
  const [activeDirectUserId, setActiveDirectUserId] = useState<string>(() =>
    otherEmployees.length > 0 ? otherEmployees[0].id : ''
  );

  useEffect(() => {
    if (otherEmployees.length > 0 && !otherEmployees.some((e) => e.id === activeDirectUserId)) {
      setActiveDirectUserId(otherEmployees[0].id);
    }
  }, [employees, currentUser.id]);

  const [mobileView, setMobileView] = useState<'LIST' | 'CHAT'>('CHAT');
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<AttachmentItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const channels = [
    { id: 'umum', name: 'Koordinasi Umum Balai' },
    { id: 'kimia', name: 'Lab Kimia & Residu' },
    { id: 'mikro', name: 'Lab Mikrobiologi & Biomol' },
    { id: 'project-web', name: 'Tim Portal SIM-BUSPM' },
  ];

  const filteredEmployees = otherEmployees.filter(
    (e) =>
      e.name.toLowerCase().includes(employeeSearchQuery.toLowerCase()) ||
      e.jobTitle.toLowerCase().includes(employeeSearchQuery.toLowerCase()) ||
      e.divisionName.toLowerCase().includes(employeeSearchQuery.toLowerCase())
  );

  const activeDirectUser =
    employees.find((e) => e.id === activeDirectUserId) || otherEmployees[0] || currentUser;

  const currentMessages =
    chatMode === 'CHANNEL'
      ? channelMessages[activeChannelId] || []
      : directMessages[activeDirectUserId] || [];

  useEffect(() => {
    if (mobileView === 'CHAT' && messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [activeChannelId, activeDirectUserId, chatMode, mobileView, currentMessages.length]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const att = await api.uploadFile(file, 'chat');
      setPendingAttachment(att);
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !pendingAttachment) return;

    const roomId = chatMode === 'CHANNEL' ? activeChannelId : activeDirectUserId;
    setSending(true);
    setUploadError(null);
    try {
      const { message } = await api.sendChat({
        chatType: chatMode,
        roomId,
        text: inputText.trim(),
        attachmentId: pendingAttachment?.id || '',
      });
      onMessageSent(chatMode, roomId, message);
      setInputText('');
      setPendingAttachment(null);
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Chat & Diskusi Kedinasan
          </h1>
          <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 px-2.5 py-1 rounded border border-emerald-200 dark:border-emerald-800">
            Chat tersedia • Lampiran s.d. 10 MB
          </span>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Percakapan grup divisi &amp; pesan langsung antar pegawai
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden flex flex-col md:flex-row h-[calc(100dvh-14.5rem)] min-h-[400px] max-h-[580px]">
        {/* Left List */}
        <div
          className={`w-full md:w-72 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50 dark:bg-slate-900/80 ${
            mobileView === 'LIST' ? 'flex h-full' : 'hidden md:flex'
          }`}
        >
          <div className="grid grid-cols-2 p-2 gap-1 border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setChatMode('CHANNEL')}
              className={`min-h-[44px] px-2 py-2 rounded-md text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                chatMode === 'CHANNEL'
                  ? 'bg-bpp-marine text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Hash className="w-4 h-4" />
              <span>Grup Divisi</span>
            </button>
            <button
              type="button"
              onClick={() => setChatMode('DIRECT')}
              className={`min-h-[44px] px-2 py-2 rounded-md text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                chatMode === 'DIRECT'
                  ? 'bg-bpp-marine text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Pesan Pribadi</span>
            </button>
          </div>

          {chatMode === 'CHANNEL' ? (
            <div className="p-2 space-y-1 overflow-y-auto flex-1">
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setActiveChannelId(ch.id);
                    setMobileView('CHAT');
                  }}
                  className={`w-full min-h-[44px] px-3 py-2.5 rounded-md text-left text-sm font-semibold flex items-center gap-2 cursor-pointer ${
                    activeChannelId === ch.id
                      ? 'bg-blue-50 text-bpp-marine border border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Hash className="w-4 h-4 shrink-0" />
                  <span className="truncate">{ch.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col flex-1 overflow-hidden">
              <div className="p-2 border-b border-slate-200 dark:border-slate-800">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={employeeSearchQuery}
                    onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                    placeholder="Cari nama pegawai..."
                    className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
              <div className="p-2 space-y-1 overflow-y-auto flex-1">
                {filteredEmployees.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => {
                      setActiveDirectUserId(emp.id);
                      setMobileView('CHAT');
                    }}
                    className={`w-full min-h-[48px] px-3 py-2 rounded-md text-left flex items-center gap-2.5 cursor-pointer ${
                      activeDirectUserId === emp.id
                        ? 'bg-blue-50 text-bpp-marine border border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-md bg-bpp-marine text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {emp.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{emp.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{emp.jobTitle}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Conversation Pane */}
        <div
          className={`flex-1 flex flex-col bg-white dark:bg-slate-900 ${
            mobileView === 'CHAT' ? 'flex h-full' : 'hidden md:flex'
          }`}
        >
          {/* Chat Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileView('LIST')}
                aria-label="Kembali ke daftar chat"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white dark:bg-slate-800 dark:border-slate-700 md:hidden cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {chatMode === 'CHANNEL'
                    ? `# ${channels.find((c) => c.id === activeChannelId)?.name}`
                    : activeDirectUser.name}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {chatMode === 'CHANNEL' ? 'Ruang diskusi resmi divisi' : activeDirectUser.jobTitle}
                </p>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {currentMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Belum ada pesan. Mulai percakapan atau kirim lampiran berkas di bawah.
              </div>
            ) : (
              currentMessages.map((msg) => {
                const isSelf = msg.isSelf || msg.senderId === currentUser.id;
                const isImg = msg.attachment?.mimeType?.startsWith('image/');
                return (
                  <div key={msg.id} className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {isSelf ? 'Anda' : msg.senderName} • {msg.timestamp}
                    </span>
                    <div
                      className={`max-w-[82%] rounded-lg px-4 py-2.5 text-sm shadow-sm ${
                        isSelf
                          ? 'bg-bpp-marine text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {msg.text && <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>}

                      {msg.attachment && (
                        <div className={`${msg.text ? 'mt-2.5 pt-2.5 border-t border-white/20 dark:border-slate-700' : ''}`}>
                          {isImg ? (
                            <a href={msg.attachment.url} target="_blank" rel="noopener noreferrer" className="block">
                              <img
                                src={msg.attachment.url}
                                alt={msg.attachment.originalName}
                                className="max-h-48 rounded border border-white/30 object-contain mb-1.5"
                              />
                            </a>
                          ) : null}
                          <a
                            href={msg.attachment.url}
                            download={msg.attachment.originalName}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded text-xs font-bold ${
                              isSelf
                                ? 'bg-white/15 hover:bg-white/25 text-white'
                                : 'bg-white dark:bg-slate-700 text-bpp-marine dark:text-blue-300 border border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="truncate max-w-[180px]">{msg.attachment.originalName}</span>
                            <span className="opacity-80">({formatFileSize(msg.attachment.sizeBytes)})</span>
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Upload Error or Pending Attachment */}
          {uploadError && (
            <div className="mx-4 mb-2 p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold rounded-md flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {uploadError}
              </span>
              <button type="button" onClick={() => setUploadError(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {pendingAttachment && (
            <div className="mx-4 mb-2 p-2.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-bpp-marine dark:text-blue-200 truncate">
                Lampiran siap dikirim: {pendingAttachment.originalName} ({formatFileSize(pendingAttachment.sizeBytes)})
              </span>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                className="p-1 text-rose-600 hover:bg-rose-100 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleSendMessage}
            className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 p-2 sm:p-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileSelect}
              className="hidden"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.zip"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              title="Lampirkan file (Maksimal 10 MB)"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Paperclip className="w-4 h-4" />
              <span className="hidden md:inline">{uploading ? 'Mengunggah...' : 'File (Max 10MB)'}</span>
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ketik pesan..."
              className="min-h-[44px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />

            <button
              type="submit"
              disabled={sending || uploading}
              aria-label="Kirim pesan"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-bpp-amber px-3 text-sm font-bold text-white hover:bg-bpp-amber-hover disabled:bg-slate-400 sm:px-4 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
