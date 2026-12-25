import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Check,
  CheckCircle2,
  Globe,
  History,
  Loader2,
  Mic,
  MicOff,
  Send,
  Trash2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  ChatConversation,
  ChatMessage,
  ComplaintItem,
  PendingComplaintDraft,
} from '../lib/types';

const LANG_OPTIONS = [
  { code: 'en', label: 'English', speechLang: 'en-IN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', speechLang: 'hi-IN' },
  { code: 'mr', label: 'मराठी (Marathi)', speechLang: 'mr-IN' },
] as const;

const GREETING_BY_LANG: Record<string, string> = {
  en: 'Hello! I am your CivicOS AI Assistant. How can I help you with government certificates, schemes, application tracking, or complaints today?',
  hi: 'नमस्ते! मैं आपका CivicOS AI सहायक हूँ। आज मैं सरकारी प्रमाण पत्र, योजनाओं, आवेदन ट्रैकिंग या शिकायत दर्ज करने में आपकी कैसे मदद कर सकता हूँ?',
  mr: 'नमस्कार! मी तुमचा CivicOS AI सहाय्यक आहे. शासकीय प्रमाणपत्रे, योजना, अर्ज ट्रॅकिंग किंवा तक्रार नोंदवण्याबाबत मी आज तुम्हाला कशी मदत करू शकतो?',
};

const QUICK_ACTIONS = [
  { label: 'Apply for Documents', prompt: 'I want to apply for a birth certificate. What documents are required?' },
  { label: 'Check Eligibility', prompt: 'Check my eligibility for an Income Certificate.' },
  { label: 'Track Application', prompt: 'Track application status for CIV-2026-1001.' },
  { label: 'Pay Bills', prompt: 'How do I pay my municipal property tax online?' },
  { label: 'File Complaint', prompt: 'I want to file a water supply complaint in Zone 7 near Sector 4.' },
  { label: 'Get Information', prompt: 'Show me delayed or critical government infrastructure projects.' },
];

const CAPABILITIES = [
  'Help you fill application forms',
  'Check service eligibility criteria',
  'Provide step-by-step guidance',
  'Answer queries in multiple languages',
  'Track your application status',
];

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function renderSafeFormattedText(content: string) {
  const lines = content.split('\n');
  return lines.map((line, i) => {
    const bullet = /^\s*[-*] /;
    const parts = line.replace(bullet, '').split(/(\*\*[^*]+\*\*)/g);
    const rendered = parts.map((part, pi) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={pi} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={pi}>{part}</span>;
    });

    if (bullet.test(line)) {
      return (
        <div key={i} className="ml-2 flex items-start gap-2">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
          <span>{rendered}</span>
        </div>
      );
    }
    return (
      <p key={i} className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}>
        {rendered}
      </p>
    );
  });
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function AssistantPage() {
  const [language, setLanguage] = useState<'en' | 'hi' | 'mr'>('en');
  const [aiOnline, setAiOnline] = useState<boolean>(true);
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: -1,
      role: 'assistant',
      content: GREETING_BY_LANG.en,
      language: 'en',
      created_at: new Date().toISOString(),
    },
  ]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<number | null>(null);
  const [confirmedDraftIds, setConfirmedDraftIds] = useState<Record<number, string>>({});
  const [confirmingMsgId, setConfirmingMsgId] = useState<number | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Scroll only the message list, never the whole page
    const list = chatScrollRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop();
    };
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const [statusRes, convRes] = await Promise.all([
        apiRequest<{ online: boolean }>('/api/ai/status'),
        apiRequest<{ conversations: ChatConversation[] }>('/api/ai/conversations'),
      ]);
      setAiOnline(statusRes.online);
      setConversations(convRes.conversations);
    } catch {
      setAiOnline(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  function handleLanguageChange(nextLang: 'en' | 'hi' | 'mr') {
    setLanguage(nextLang);
    if (conversationId === null && messages.length === 1 && messages[0].id === -1) {
      setMessages([
        {
          id: -1,
          role: 'assistant',
          content: GREETING_BY_LANG[nextLang],
          language: nextLang,
          created_at: new Date().toISOString(),
        },
      ]);
    }
  }

  async function selectConversation(id: number) {
    setError(null);
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(`/api/ai/conversations/${id}/messages`);
      setConversationId(id);
      setMessages(res.messages);
      setHistoryOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversation.');
    }
  }

  async function handleClearChat() {
    window.speechSynthesis?.cancel();
    setSpeakingMsgId(null);
    setError(null);
    if (conversationId !== null) {
      try {
        await apiRequest(`/api/ai/conversations/${conversationId}`, { method: 'DELETE' });
      } catch {
        // continue clearing view
      }
    }
    setConversationId(null);
    setMessages([
      {
        id: -1,
        role: 'assistant',
        content: GREETING_BY_LANG[language],
        language,
        created_at: new Date().toISOString(),
      },
    ]);
    await loadConversations();
  }

  async function sendPrompt(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    setError(null);
    setInput('');
    setSending(true);

    const optimisticId = Date.now();
    const optimisticUser: ChatMessage = {
      id: optimisticId,
      role: 'user',
      content: trimmed,
      language,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiRequest<{
        conversationId: number;
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
      }>('/api/ai/chat', {
        method: 'POST',
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          conversationId,
          message: trimmed,
          language,
        }),
      });

      setConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        res.userMessage,
        res.assistantMessage,
      ]);
      await loadConversations();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setInput(trimmed);
      setError(
        err instanceof Error && err.name === 'TimeoutError'
          ? 'The assistant took too long to respond. Please try again.'
          : err instanceof Error
            ? err.message
            : 'Unable to get a response from CivicOS AI Assistant.'
      );
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendPrompt(input);
  }

  function toggleVoiceInput() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice recognition is not supported in this browser. Please type your message.');
      return;
    }

    const rec = new SpeechRec();
    const langMeta = LANG_OPTIONS.find((l) => l.code === language) || LANG_OPTIONS[0];
    rec.lang = langMeta.speechLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setError('Voice input was interrupted or microphone permission was denied.');
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  }

  function toggleSpeak(msg: ChatMessage) {
    if (!('speechSynthesis' in window)) {
      setError('Text-to-Speech is not supported in this browser.');
      return;
    }
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content.replace(/\*\*/g, ''));
    const langMeta = LANG_OPTIONS.find((l) => l.code === msg.language) || LANG_OPTIONS[0];
    utter.lang = langMeta.speechLang;
    utter.onend = () => setSpeakingMsgId(null);
    utter.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utter);
  }

  async function handleConfirmComplaint(msgId: number, draft: PendingComplaintDraft) {
    setConfirmingMsgId(msgId);
    setError(null);
    try {
      const res = await apiRequest<{ complaint: ComplaintItem }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category: draft.category,
          zone: draft.zone,
          location: draft.location,
          description: draft.description,
          priority: draft.priority,
        }),
      });
      setConfirmedDraftIds((prev) => ({ ...prev, [msgId]: res.complaint.ref_code }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit complaint.');
    } finally {
      setConfirmingMsgId(null);
    }
  }

  const isEffectivelyOnline = browserOnline && aiOnline;

  return (
    <div className="bg-[#F4F6F9]">
      {/* Dark Navy AI Wave Banner */}
      <section className="relative overflow-hidden bg-[#0A2A41] text-white">
        <svg
          className="absolute inset-0 h-full w-full opacity-30"
          viewBox="0 0 1440 320"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <pattern id="wave-dots" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.2" fill="#7dd3fc" opacity="0.5" />
            </pattern>
          </defs>
          <path
            d="M0,160 C240,80 480,260 720,160 C960,60 1200,240 1440,120 L1440,320 L0,320 Z"
            fill="url(#wave-dots)"
          />
          <path
            d="M0,210 C300,120 600,280 900,170 C1150,80 1320,210 1440,150"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.5"
            strokeOpacity="0.35"
          />
          <path
            d="M0,120 C260,210 540,40 820,130 C1100,220 1280,70 1440,110"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.2"
            strokeOpacity="0.28"
          />
        </svg>
        <div className="relative mx-auto max-w-5xl px-4 py-14 text-center sm:px-6 lg:py-16">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/15 backdrop-blur-xs">
            <Bot className="h-8 w-8 text-white" />
          </div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
            AI Assistant
          </h1>
          <p className="mt-2.5 text-base text-sky-100 sm:text-lg">
            Your intelligent guide to government services
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-8 text-sm text-sky-100">
            <div className="flex flex-col items-center gap-1.5">
              <Mic className="h-5 w-5" />
              <span>Voice Commands</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Globe className="h-5 w-5" />
              <span>Multi-language</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <Volume2 className="h-5 w-5" />
              <span>Text-to-Speech</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Chat Window */}
          <div
            ref={chatCardRef}
            className="flex h-[calc(100dvh-6rem)] max-h-[720px] min-h-[480px] min-w-0 scroll-mt-20 flex-col self-start overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-8"
          >
            {/* Chat Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#103F60] text-white">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-slate-900">CivicOS Assistant</p>
                  <p className="text-xs font-medium text-slate-600">
                    <span className={isEffectivelyOnline ? 'text-emerald-600' : 'text-amber-600'}>
                      {isEffectivelyOnline ? 'Online' : 'Offline'}
                    </span>
                    {' · '}
                    Verified DB-backed answers
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <History className="h-3.5 w-3.5" />
                  History ({conversations.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Chat
                </button>
                <select
                  aria-label="Select conversation language"
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as 'en' | 'hi' | 'mr')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#103F60] focus:outline-none"
                >
                  {LANG_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Conversation History Strip */}
            {historyOpen && (
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                <p className="mb-2 text-xs font-semibold text-slate-700">Saved Conversations</p>
                {conversations.length === 0 ? (
                  <p className="text-xs text-slate-500">No saved conversations yet. Send a message to start.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {conversations.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectConversation(c.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          conversationId === c.id
                            ? 'border-[#103F60] bg-[#103F60] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Chat Messages */}
            <div ref={chatScrollRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-6 sm:px-5">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const draft = msg.pendingAction;
                const confirmedCode = confirmedDraftIds[msg.id];
                return (
                  <div key={msg.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                    {!isUser && (
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#103F60]">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    <div className={`min-w-0 max-w-[82%] break-words space-y-2 ${isUser ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm ${
                          isUser
                            ? 'bg-[#103F60] text-white rounded-tr-sm'
                            : 'bg-slate-100 text-slate-800 rounded-tl-sm'
                        }`}
                      >
                        {renderSafeFormattedText(msg.content)}
                      </div>

                      {/* Pending Action Confirmation Card (Complaint Draft) */}
                      {!isUser && draft?.type === 'complaint_confirmation' && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs">
                          <p className="font-bold text-slate-900">Confirm Complaint Submission</p>
                          <p className="mt-1 text-slate-700">
                            <span className="font-semibold">{draft.category}</span> · {draft.zone} · Priority: {draft.priority}
                          </p>
                          <p className="mt-1 text-slate-700">Location: {draft.location}</p>
                          <p className="mt-1 text-slate-700">{draft.description}</p>
                          {confirmedCode ? (
                            <div className="mt-3 inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-4 w-4" />
                              Filed under reference {confirmedCode}
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={confirmingMsgId === msg.id}
                              onClick={() => handleConfirmComplaint(msg.id, draft)}
                              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#103F60] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A2A41] disabled:opacity-60"
                            >
                              {confirmingMsgId === msg.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              Confirm & Submit Complaint
                            </button>
                          )}
                        </div>
                      )}

                      {/* Service Guidance Link Card */}
                      {!isUser && draft?.type === 'application_guidance' && (
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-xs">
                          <p className="font-bold text-[#103F60]">{draft.service_name} — Verified Requirements</p>
                          <p className="mt-0.5 text-slate-600">
                            Est. {draft.estimated_time} · {draft.fee_amount > 0 ? `Fee ₹${draft.fee_amount}` : 'Free'}
                          </p>
                          <Link
                            to="/services"
                            className="mt-2 inline-block font-semibold text-[#103F60] hover:underline"
                          >
                            Open Public Services to Apply →
                          </Link>
                        </div>
                      )}

                      <div className={`flex items-center gap-3 text-[11px] text-slate-500 ${isUser ? 'justify-end' : 'justify-start'}`}>
                        <span className="tabular-nums">{formatTime(msg.created_at)}</span>
                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => toggleSpeak(msg)}
                            className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-[#103F60]"
                          >
                            {speakingMsgId === msg.id ? (
                              <>
                                <VolumeX className="h-3.5 w-3.5" />
                                Stop
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5" />
                                Listen
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isUser && (
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#103F60] text-white">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[#103F60]">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin text-[#103F60]" />
                    Verifying government records...
                  </div>
                </div>
              )}

            </div>

            {error && (
              <div className="mx-5 mb-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Composer */}
            <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                    listening
                      ? 'border-red-300 bg-red-50 text-red-600'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={listening ? 'Listening... speak now' : 'Type your message or use voice...'}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-[#103F60] focus:outline-none focus:ring-2 focus:ring-[#103F60]/15"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="flex h-10 w-11 shrink-0 items-center justify-center rounded-lg bg-[#103F60] text-white hover:bg-[#0A2A41] disabled:opacity-50 transition-colors"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Right Sidebar */}
          <div className="min-w-0 space-y-6 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 font-display text-lg font-bold text-slate-900">Quick Actions</h2>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
                {QUICK_ACTIONS.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      chatCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      sendPrompt(action.prompt);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-semibold text-slate-800 hover:border-[#103F60]/40 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 font-display text-lg font-bold text-slate-900">What I Can Do</h2>
              <ul className="space-y-3 text-sm text-slate-600">
                {CAPABILITIES.map((cap) => (
                  <li key={cap} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F0F5FA] p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#103F60] shadow-xs">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Offline Mode Available
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Works with low internet connectivity. Drafts and service navigation stay accessible when signal drops.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
