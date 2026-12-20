import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Eye,
  MessageSquare,
  PanelLeft,
  PlusCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { buildBotContextSnapshot } from '../lib/botContext';
import { buildDynamicBotPrompts, getPromptSlice } from '../lib/botPrompts';
import {
  buildCoachThreads,
  type CoachThreadSummary,
  type ThreadTimeBucket,
} from '../lib/coachThreads';
import type {
  BotProfile,
  CoachMessage,
  CoachMode,
  Deck,
  ProposedAction,
  SkillMastery,
  Task,
} from '../types';
import { BotContextWindow } from './BotContextWindow';
import { MarkdownText } from './MarkdownText';

interface CoachDrawerProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  messages: CoachMessage[];
  allMessages: CoachMessage[];
  threads: CoachThreadSummary[];
  mode: CoachMode;
  onModeChange: (m: CoachMode) => void;
  streaming: boolean;
  usedBackup: boolean;
  fallbackReason?: string | null;
  activeProvider: string | null;
  usedToday: number;
  dailyLimit: number;
  botProfile: BotProfile;
  openTasks: Task[];
  dueCardsCount: number;
  streakCurrent: number;
  badDayActive: boolean;
  skills: SkillMastery[];
  decks: Deck[];
  botContextPreview: ReturnType<typeof buildBotContextSnapshot>;
  onOpenSettings: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onApproveAction: (messageId: string, action: ProposedAction) => Promise<void>;
  onRejectAction: (messageId: string, actionId: string) => void;
}

const MODES: Array<{ id: CoachMode; label: string; hint: string }> = [
  { id: 'coach', label: 'Coach', hint: 'Daily momentum & 10-min steps' },
  { id: 'mentor', label: 'Mentor', hint: 'Roadmap & project review' },
  { id: 'interview', label: 'Interview', hint: '1 question at a time' },
];

function ActionProposalCard({
  action,
  onApprove,
  onReject,
}: {
  action: ProposedAction;
  onApprove: (edited: ProposedAction) => Promise<void>;
  onReject: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProposedAction>(action);
  const [saving, setSaving] = useState(false);

  const label =
    action.type === 'create_task'
      ? 'Create Task'
      : action.type === 'create_card'
        ? 'Create Flashcard'
        : action.type === 'create_error_log'
          ? 'Log Error'
          : 'Set Tomorrow’s First Action';

  const handleConfirm = async () => {
    setSaving(true);
    await onApprove(draft);
    setSaving(false);
  };

  return (
    <div className="rounded-2xl border border-[#d6ff4d]/70 bg-[#0b0d12] text-white p-3.5 text-xs space-y-2 mt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="mono-label text-[#d6ff4d]">{label}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-label="Edit proposed action"
            className="p-1 rounded-full hover:bg-white/10"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onReject}
            aria-label="Reject proposed action"
            className="p-1 rounded-full hover:bg-red-500/20 text-red-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!editing ? (
        <div className="space-y-1 text-white/90">
          {draft.type === 'create_task' && (
            <>
              <p className="font-medium">{draft.title}</p>
              <p className="text-white/60">
                {draft.priority} · {draft.category}
                {draft.due_date ? ` · Due ${draft.due_date}` : ''}
              </p>
            </>
          )}
          {draft.type === 'create_card' && (
            <>
              <p className="font-medium">Q: {draft.front}</p>
              <p className="text-white/75">A: {draft.back}</p>
            </>
          )}
          {draft.type === 'create_error_log' && (
            <>
              <p className="font-medium">{draft.topic}</p>
              <p className="text-white/75">{draft.what_happened}</p>
              {draft.fix && <p className="text-[#d6ff4d]">Fix: {draft.fix}</p>}
            </>
          )}
          {draft.type === 'set_tomorrow_action' && <p className="font-medium">{draft.action}</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {draft.type === 'create_task' && (
            <>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={draft.priority}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      priority: e.target.value as 'low' | 'medium' | 'high',
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-white/10 border border-white/20"
                >
                  <option value="low" className="text-black">
                    low
                  </option>
                  <option value="medium" className="text-black">
                    medium
                  </option>
                  <option value="high" className="text-black">
                    high
                  </option>
                </select>
                <input
                  type="text"
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  className="px-2 py-1.5 rounded-lg bg-white/10 border border-white/20"
                />
              </div>
            </>
          )}
          {draft.type === 'create_card' && (
            <>
              <input
                type="text"
                value={draft.front}
                onChange={(e) => setDraft({ ...draft, front: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
              />
              <input
                type="text"
                value={draft.back}
                onChange={(e) => setDraft({ ...draft, back: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
              />
            </>
          )}
          {draft.type === 'create_error_log' && (
            <>
              <input
                type="text"
                value={draft.topic}
                onChange={(e) => setDraft({ ...draft, topic: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
              />
              <input
                type="text"
                value={draft.what_happened}
                onChange={(e) => setDraft({ ...draft, what_happened: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
              />
              <input
                type="text"
                value={draft.fix}
                onChange={(e) => setDraft({ ...draft, fix: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
              />
            </>
          )}
          {draft.type === 'set_tomorrow_action' && (
            <input
              type="text"
              value={draft.action}
              onChange={(e) => setDraft({ ...draft, action: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20"
            />
          )}
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          disabled={saving}
          onClick={handleConfirm}
          className="flex-1 py-1.5 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold inline-flex items-center justify-center gap-1"
        >
          <Check className="w-3.5 h-3.5" />
          {saving ? 'Saving…' : 'Approve'}
        </button>
        <button
          type="button"
          onClick={onReject}
          className="py-1.5 px-3 rounded-full border border-white/25 mono-label hover:bg-white/10"
        >
          Reject
        </button>
      </div>
    </div>
  );
}

export function CoachDrawer({
  open,
  onClose,
  sessionId,
  messages,
  allMessages,
  threads,
  mode,
  onModeChange,
  streaming,
  usedBackup,
  fallbackReason,
  activeProvider,
  usedToday,
  dailyLimit,
  botProfile,
  openTasks,
  dueCardsCount,
  streakCurrent,
  badDayActive,
  skills,
  decks,
  botContextPreview,
  onOpenSettings,
  onSendMessage,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onClearHistory,
  onApproveAction,
  onRejectAction,
}: CoachDrawerProps) {
  const [input, setInput] = useState('');
  const [promptOffset, setPromptOffset] = useState(0);
  const [showContextPreview, setShowContextPreview] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [threadQuery, setThreadQuery] = useState('');
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }
    setVisible(false);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setRendered(false), reduced ? 0 : 240);
    return () => window.clearTimeout(timer);
  }, [open]);

  const filteredThreads = useMemo(() => {
    if (!threadQuery.trim()) return threads;
    return buildCoachThreads(allMessages, undefined, threadQuery);
  }, [threads, allMessages, threadQuery]);

  const bucketedThreads = useMemo(() => {
    const order: ThreadTimeBucket[] = ['Today', 'Yesterday', 'Previous 7 Days', 'Earlier'];
    return order
      .map((bucket) => ({
        bucket,
        items: filteredThreads.filter((t) => t.bucket === bucket),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredThreads]);

  const dynamicPrompts = useMemo(
    () =>
      buildDynamicBotPrompts({
        profile: botProfile,
        mode,
        openTasks,
        dueCardsCount,
        streakCurrent,
        badDayActive,
        skills,
        decks,
      }),
    [botProfile, mode, openTasks, dueCardsCount, streakCurrent, badDayActive, skills, decks],
  );

  useEffect(() => {
    setPromptOffset(0);
  }, [mode, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showContextPreview) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showContextPreview, onClose]);

  useEffect(() => {
    if (!open || dynamicPrompts.length <= 3) return;
    const timer = window.setInterval(() => {
      setPromptOffset((prev) => (prev + 3) % dynamicPrompts.length);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [open, dynamicPrompts.length]);

  if (!rendered) return null;

  const visiblePrompts = getPromptSlice(dynamicPrompts, promptOffset, 3);

  const limitReached = usedToday >= dailyLimit;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || streaming || limitReached) return;
    const text = input;
    setInput('');
    await onSendMessage(text);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end backdrop-blur-sm transition-colors duration-200 ease-out ${
        visible ? 'bg-black/50 opacity-100' : 'bg-black/0 opacity-0 pointer-events-none'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        aria-label="Cloudpath Coach"
        className={`w-full h-full bg-[var(--bg)] text-[var(--ink)] border-l border-[var(--line)] flex shadow-2xl transform-gpu transition-[transform,max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? 'translate-x-0' : 'translate-x-full'
        } ${showHistory ? 'max-w-3xl' : 'max-w-lg'}`}
      >
        {/* Claude / ChatGPT / Gemini-style Chat History Sidebar */}
        {showHistory && (
          <div className="w-full sm:w-64 shrink-0 border-r border-[var(--line)] bg-[var(--gray)] flex flex-col h-full">
            <div className="p-3.5 border-b border-[var(--line)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="mono-label text-[11px] font-semibold text-[var(--ink)]">
                  Chat History ({threads.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onNewChat();
                      if (window.innerWidth < 640) setShowHistory(false);
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-95"
                  >
                    <PlusCircle className="w-3 h-3" />
                    New
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHistory(false)}
                    aria-label="Hide chat history"
                    className="sm:hidden p-1 rounded-full hover:bg-[var(--bg)] text-[var(--mut)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={threadQuery}
                  onChange={(e) => setThreadQuery(e.target.value)}
                  placeholder="Search chats…"
                  aria-label="Search past coach chats"
                  className="w-full pl-8 pr-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
              {bucketedThreads.length === 0 ? (
                <p className="text-xs text-[var(--mut)] text-center py-8 px-2">
                  {threadQuery.trim()
                    ? 'No past chats match that search.'
                    : 'No saved chats yet. Start a conversation!'}
                </p>
              ) : (
                bucketedThreads.map((group) => (
                  <div key={group.bucket} className="space-y-1">
                    <span className="mono-label text-[10px] text-[var(--mut)] px-2 block">
                      {group.bucket}
                    </span>
                    {group.items.map((thread) => {
                      const active = thread.sessionId === sessionId;
                      return (
                        <div
                          key={thread.sessionId}
                          className={`group/item rounded-xl px-2.5 py-2 flex items-start justify-between gap-1.5 cursor-pointer border transition ${
                            active
                              ? 'bg-[#0b0d12] text-white border-[#0b0d12] dark:border-[#d6ff4d]/40'
                              : 'bg-transparent border-transparent hover:bg-[var(--bg)] hover:border-[var(--line)]'
                          }`}
                          onClick={() => {
                            onSelectSession(thread.sessionId);
                            if (window.innerWidth < 640) setShowHistory(false);
                          }}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p
                              className={`text-xs font-medium truncate ${
                                active ? 'text-[#d6ff4d]' : 'text-[var(--ink)]'
                              }`}
                            >
                              {thread.title}
                            </p>
                            <div className="flex items-center gap-1.5 text-[10px] font-mono opacity-75">
                              <span className="uppercase">{thread.mode}</span>
                              <span>·</span>
                              <span>{thread.messageCount} msgs</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onDeleteSession(thread.sessionId);
                            }}
                            title="Delete chat thread"
                            aria-label={`Delete chat "${thread.title}"`}
                            className={`p-1 rounded-full shrink-0 opacity-70 sm:opacity-0 group-hover/item:opacity-100 transition ${
                              active
                                ? 'text-white/70 hover:text-red-300'
                                : 'text-[var(--mut)] hover:text-red-500'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {threads.length > 0 && (
              <div className="p-2.5 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => void onClearHistory()}
                  className="w-full py-1.5 px-3 rounded-full border border-[var(--line)] text-[10px] mono-label text-[var(--mut)] hover:text-red-500 hover:border-red-500/40 transition"
                >
                  Clear all history
                </button>
              </div>
            )}
          </div>
        )}

        <div
          className={`flex-1 min-w-0 flex flex-col h-full ${
            showHistory ? 'hidden sm:flex' : 'flex'
          }`}
        >
        {/* Header */}
        <div className="p-5 border-b border-[var(--line)] flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0a63e8]" />
              <h2 className="font-semibold text-lg tracking-tight">Cloudpath Coach</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="mono-label text-[10px] text-[var(--mut)]">
                {usedToday}/{dailyLimit} msgs today · {botContextPreview.timeFlow.time24} IST
              </span>
              {usedBackup && (
                <span
                  title={fallbackReason || undefined}
                  className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"
                >
                  using backup model{activeProvider ? ` (${activeProvider})` : ''}
                </span>
              )}
              {usedBackup && fallbackReason && (
                <span className="text-[10px] text-[var(--mut)] line-clamp-1">
                  Primary note: {fallbackReason}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              title="Toggle chat history threads"
              aria-label="Toggle chat history"
              aria-expanded={showHistory}
              className={`px-2.5 py-1.5 rounded-full inline-flex items-center gap-1 mono-label text-[10px] transition ${
                showHistory
                  ? 'bg-[#0b0d12] text-[#d6ff4d]'
                  : 'bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chats</span>
              {threads.length > 0 && (
                <span className="inline-flex items-center gap-0.5 tabular-nums">
                  ({threads.length})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowContextPreview((v) => !v)}
              title="Open full bot context window"
              aria-label="Open full bot context window"
              aria-expanded={showContextPreview}
              className={`px-2.5 py-1.5 rounded-full inline-flex items-center gap-1 mono-label text-[10px] transition ${
                showContextPreview
                  ? 'bg-[#0b0d12] text-[#d6ff4d]'
                  : 'bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Context</span>
            </button>
            <button
              type="button"
              onClick={onNewChat}
              title="New chat"
              aria-label="New chat"
              className="p-2 rounded-full hover:bg-[var(--gray)] text-[var(--mut)] hover:text-[var(--ink)]"
            >
              <PlusCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClearHistory}
              title="Clear history"
              aria-label="Clear coach history"
              className="p-2 rounded-full hover:bg-red-500/10 text-[var(--mut)] hover:text-red-500"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close coach panel"
              className="p-2 rounded-full hover:bg-[var(--gray)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="px-5 py-3 border-b border-[var(--line)] flex gap-1.5 bg-[var(--gray)]">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              title={m.hint}
              className={`flex-1 py-1.5 px-3 rounded-full mono-label text-xs transition ${
                mode === m.id
                  ? 'bg-[#0b0d12] text-[#d6ff4d] dark:bg-[#d6ff4d] dark:text-[#0b0d12] font-semibold'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <BotContextWindow
          open={showContextPreview}
          onClose={() => setShowContextPreview(false)}
          contextSnapshot={botContextPreview}
          activeSessionMessagesCount={messages.length}
          onOpenSettings={onOpenSettings}
        />

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-4 text-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">Ready when you are.</p>
                <div className="flex items-center gap-1.5">
                  {threads.length > 0 && !showHistory && (
                    <button
                      type="button"
                      onClick={() => setShowHistory(true)}
                      className="mono-label text-[10px] px-2 py-1 rounded-full border border-[var(--line)] text-[#0a63e8] dark:text-[#7cc6ff] hover:border-[#2a93fb] inline-flex items-center gap-1"
                    >
                      <MessageSquare className="w-3 h-3" />
                      {threads.length} past chat{threads.length === 1 ? '' : 's'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPromptOffset((prev) => prev + 3)}
                    title="Rotate suggested prompts"
                    className="mono-label text-[10px] px-2 py-1 rounded-full border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)] inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    30s prompts
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="mono-label text-[10px] px-2 py-1 rounded-full border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]"
                  >
                    Edit profile
                  </button>
                </div>
              </div>
              <p className="text-xs text-[var(--mut)]">
                Rotating every 30s from your goals, flaws, motivation, daily focus, and philosophy.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                {visiblePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="text-left text-xs px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] hover:border-[#0a63e8] leading-relaxed transition"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[90%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed break-words overflow-hidden ${
                    msg.role === 'user'
                      ? 'bg-[#0a63e8] text-white whitespace-pre-wrap'
                      : 'bg-[var(--gray)] border border-[var(--line)] text-[var(--ink)]'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    msg.content ? (
                      <MarkdownText text={msg.content} />
                    ) : streaming ? (
                      <span className="text-[var(--mut)]">Thinking…</span>
                    ) : null
                  ) : (
                    msg.content
                  )}
                </div>

                {msg.role === 'assistant' &&
                  msg.proposed_actions &&
                  msg.proposed_actions.length > 0 && (
                    <div className="w-[90%]">
                      {msg.proposed_actions.map((act) => (
                        <ActionProposalCard
                          key={act.id}
                          action={act}
                          onApprove={(edited) => onApproveAction(msg.id, edited)}
                          onReject={() => onRejectAction(msg.id, act.id)}
                        />
                      ))}
                    </div>
                  )}
              </div>
            ))
          )}
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-[var(--line)]">
          {limitReached ? (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-200 text-center">
              Daily limit reached ({usedToday}/{dailyLimit} messages today). Resets tomorrow.
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={streaming}
                placeholder={`Ask Cloudpath Coach (${mode} mode)…`}
                aria-label="Message Cloudpath Coach"
                className="flex-1 px-4 py-2.5 rounded-full border border-[var(--line)] bg-[var(--gray)] text-sm"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                aria-label="Send message"
                className="px-4 py-2.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold disabled:opacity-40 transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          )}
        </form>
        </div>
      </aside>
    </div>
  );
}
