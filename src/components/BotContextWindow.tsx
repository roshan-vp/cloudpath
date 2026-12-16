import { useMemo, useState } from 'react';
import {
  Brain,
  CalendarDays,
  Check,
  Clock,
  Code2,
  Copy,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { buildBotContextSnapshot } from '../lib/botContext';

type BotContextSnapshot = ReturnType<typeof buildBotContextSnapshot>;

interface BotContextWindowProps {
  open: boolean;
  onClose: () => void;
  contextSnapshot: BotContextSnapshot;
  activeSessionMessagesCount: number;
  onOpenSettings: () => void;
}

export function BotContextWindow({
  open,
  onClose,
  contextSnapshot,
  activeSessionMessagesCount,
  onOpenSettings,
}: BotContextWindowProps) {
  const [viewMode, setViewMode] = useState<'structured' | 'raw'>('structured');
  const [copied, setCopied] = useState(false);

  const jsonString = useMemo(() => JSON.stringify(contextSnapshot, null, 2), [contextSnapshot]);
  const approxTokens = useMemo(() => Math.round(jsonString.length / 4), [jsonString]);
  const budgetPct = Math.min(100, Math.round((approxTokens / 8000) * 100));

  if (!open) return null;

  const { timeFlow, memory, profile, gamification, timelineLast14d, recentCompletedTasks } =
    contextSnapshot;
  const openTasks = 'openTasks' in contextSnapshot ? contextSnapshot.openTasks : [];
  const habits = 'habits' in contextSnapshot ? contextSnapshot.habits : [];
  const recentLearned = 'recentLearned' in contextSnapshot ? contextSnapshot.recentLearned : [];
  const recentRecall = 'recentRecall' in contextSnapshot ? contextSnapshot.recentRecall : [];
  const recentErrors = 'recentErrors' in contextSnapshot ? contextSnapshot.recentErrors : [];
  const skillMastery = 'skillMastery' in contextSnapshot ? contextSnapshot.skillMastery : [];
  const dueDecks =
    'dueFlashcardDecks' in contextSnapshot ? contextSnapshot.dueFlashcardDecks : [];
  const roadmap = 'roadmap' in contextSnapshot ? contextSnapshot.roadmap : null;
  const latestWeeklyReview =
    'latestWeeklyReview' in contextSnapshot ? contextSnapshot.latestWeeklyReview : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard write unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Full Bot Context Window"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] shadow-2xl overflow-hidden origin-top cp-menu-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--line)] bg-[var(--gray)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-[#0a63e8]" aria-hidden="true" />
              <h3 className="font-semibold text-base sm:text-lg tracking-tight">
                Bot Context Window ({contextSnapshot.mode.toUpperCase()} mode)
              </h3>
            </div>
            <p className="text-xs text-[var(--mut)] mt-0.5">
              Live time flow, active turns, cross-session memory, and 14-day timeline visible to the AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'structured' ? 'raw' : 'structured'))}
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs mono-label inline-flex items-center gap-1 hover:border-[#2a93fb] transition"
            >
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              {viewMode === 'structured' ? 'Raw JSON' : 'Structured'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs mono-label inline-flex items-center gap-1 hover:border-[#2a93fb] transition"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="px-3 py-1.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] text-xs mono-label font-semibold inline-flex items-center gap-1 hover:opacity-90 transition"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              Edit Profile
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close context window"
              className="p-1.5 rounded-full hover:bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Context Memory Budget Strip */}
        <div className="px-5 py-2.5 border-b border-[var(--line)] bg-[var(--bg)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="mono-label text-[var(--ink)] tabular-nums">
              Active turns: {Math.min(24, activeSessionMessagesCount)} / 24 msgs
            </span>
            <span className="mono-label text-[var(--mut)] tabular-nums">
              Past sessions remembered: {memory.priorSessions.length}
            </span>
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff] tabular-nums">
              Snapshot ~{approxTokens.toLocaleString()} tokens ({jsonString.length.toLocaleString()} chars)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-28 h-2 rounded-full bg-[var(--gray)] border border-[var(--line)] overflow-hidden">
              <div className="h-full bg-[#d6ff4d]" style={{ width: `${Math.max(4, budgetPct)}%` }} />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Recovery excluded
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {viewMode === 'raw' ? (
            <pre className="text-xs font-mono leading-relaxed overflow-x-auto p-4 rounded-2xl bg-[#0b0d12] text-white/90 border border-white/10">
              {jsonString}
            </pre>
          ) : (
            <>
              {/* 1. Time & Flow Context */}
              <div className="rounded-2xl p-4 bg-[#0b0d12] text-white border border-white/15 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="mono-label text-[#d6ff4d] inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Natural Time Flow ({timeFlow.timezone})
                  </span>
                  <span className="font-mono text-xs text-white/85 tabular-nums">
                    {timeFlow.weekday}, {timeFlow.date} · {timeFlow.time24} IST
                  </span>
                </div>
                <p className="text-sm font-medium text-white">{timeFlow.phaseLabel}</p>
                <p className="text-xs text-white/80 leading-relaxed">{timeFlow.guidance}</p>
                {timeFlow.minutesToMidnight > 0 && (
                  <p className="text-[11px] font-mono text-[#7cc6ff]">
                    Time until 12:00 am sleep boundary: {Math.floor(timeFlow.minutesToMidnight / 60)}h{' '}
                    {timeFlow.minutesToMidnight % 60}m
                  </p>
                )}
              </div>

              {/* 2. Conversation Memory (Active + Cross-Session) */}
              <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="mono-label text-[var(--mut)] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#2a93fb]" aria-hidden="true" />
                    Cross-Session Memory ({memory.priorSessions.length} prior threads loaded)
                  </span>
                  <span className="text-xs text-[var(--mut)] tabular-nums">
                    {memory.totalStoredMessages} total stored msgs
                  </span>
                </div>
                {memory.priorSessions.length === 0 ? (
                  <p className="text-xs text-[var(--mut)]">
                    No separate past chat sessions yet. Start new chats across days and the bot will summarize and remember them here automatically.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {memory.priorSessions.map((ps) => (
                      <div
                        key={ps.sessionId}
                        className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--line)] space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--mut)] uppercase">
                          <span>
                            {ps.lastDate || 'Recent'} · {ps.mode}
                          </span>
                          <span>{ps.turns} msgs</span>
                        </div>
                        {ps.userAsked && (
                          <p className="text-[var(--ink)] font-medium line-clamp-2">
                            You: {ps.userAsked}
                          </p>
                        )}
                        {ps.coachNote && (
                          <p className="text-[var(--mut)] line-clamp-2">Bot: {ps.coachNote}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Dynamic User Profile */}
              <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)] space-y-3">
                <span className="mono-label text-[var(--mut)] block">
                  Identity, Goals, Flaws & Philosophy
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {[
                    ['Current Stage', profile.currentStage],
                    ['Learning Sources', profile.learningSources],
                    ['Method & Schedule', profile.learningMethod],
                    ['Core Why', profile.coreWhy],
                    ['Active Projects', profile.activeProjects],
                    ['Goals', profile.goals],
                    ['Flaws / Blockers', profile.flaws],
                    ['Philosophy', profile.philosophy],
                  ].map(([label, val]) => (
                    <div
                      key={label}
                      className="rounded-xl p-2.5 bg-[var(--bg)] border border-[var(--line)]"
                    >
                      <span className="mono-label text-[10px] text-[var(--mut)] block">
                        {label}
                      </span>
                      <p className="text-[var(--ink)] mt-0.5 leading-snug">{val || '—'}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. 14-Day Chronological Timeline & Tasks */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-label text-[var(--mut)] inline-flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-[#2a93fb]" aria-hidden="true" />
                      14-Day Chronological Timeline
                    </span>
                    <span className="text-xs font-mono text-[var(--mut)]">
                      Lv.{gamification.level} · {gamification.studyStreakCurrent}d streak
                    </span>
                  </div>
                  {timelineLast14d.length === 0 ? (
                    <p className="text-xs text-[var(--mut)]">No logged days in the last 14 days yet.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {timelineLast14d.map((day) => (
                        <div
                          key={day.date}
                          className="rounded-xl px-3 py-2 bg-[var(--bg)] border border-[var(--line)] text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 font-mono">
                            <span className="text-[var(--ink)] font-semibold">{day.date}</span>
                            {day.done && (
                              <span className="px-1.5 py-0.5 rounded bg-[#d6ff4d] text-[#0b0d12] text-[10px] font-semibold">
                                Done
                              </span>
                            )}
                            {day.badDay && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px]">
                                10m
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[var(--mut)] tabular-nums">
                            {day.studyMinutes}m study
                          </span>
                          {day.learned && (
                            <p className="w-full text-[11px] text-[var(--mut)] truncate">
                              Learned: {day.learned}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)] space-y-3">
                  <span className="mono-label text-[var(--mut)] inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
                    Tasks & Habits Snapshot
                  </span>
                  <div className="space-y-2 text-xs">
                    {openTasks.length > 0 && (
                      <div>
                        <p className="font-mono text-[10px] uppercase text-[var(--mut)] mb-1">
                          Open Queue ({openTasks.length})
                        </p>
                        <ul className="space-y-1">
                          {openTasks.slice(0, 5).map((t, idx) => (
                            <li
                              key={`${t.title}-${idx}`}
                              className="rounded-lg px-2.5 py-1.5 bg-[var(--bg)] border border-[var(--line)] flex items-center justify-between gap-2"
                            >
                              <span className="truncate font-medium">{t.title}</span>
                              <span className="mono-label text-[10px] text-[var(--mut)] shrink-0">
                                {t.priority}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {recentCompletedTasks.length > 0 && (
                      <div>
                        <p className="font-mono text-[10px] uppercase text-[var(--mut)] mb-1">
                          Recently Completed ({recentCompletedTasks.length})
                        </p>
                        <ul className="space-y-1">
                          {recentCompletedTasks.slice(0, 4).map((t, idx) => (
                            <li
                              key={`${t.title}-${idx}`}
                              className="rounded-lg px-2.5 py-1 bg-[var(--bg)] border border-[var(--line)] flex items-center justify-between gap-2 text-[var(--mut)]"
                            >
                              <span className="truncate">{t.title}</span>
                              <span className="font-mono text-[10px] shrink-0">
                                {t.completedDate}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {habits.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {habits.map((h) => (
                          <span
                            key={h.name}
                            className="px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[11px]"
                          >
                            {h.name} · {h.streak}d ({h.todayStatus ?? 'pending'})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 5. Learning Lab, Recall, Errors & Mode Context */}
              {(recentLearned.length > 0 ||
                recentRecall.length > 0 ||
                recentErrors.length > 0 ||
                skillMastery.length > 0 ||
                dueDecks.length > 0 ||
                roadmap ||
                latestWeeklyReview) && (
                <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)] space-y-2.5 text-xs">
                  <span className="mono-label text-[var(--mut)] block">
                    Learning Lab, Skills & Career Memory ({contextSnapshot.mode} focus)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {skillMastery.length > 0 && (
                      <div className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--line)]">
                        <p className="mono-label text-[10px] text-[var(--mut)] mb-1">
                          Skill Mastery ({skillMastery.length})
                        </p>
                        <p className="text-[var(--ink)] leading-relaxed">
                          {skillMastery.map((s) => `${s.skill} (${s.level})`).join(', ')}
                        </p>
                      </div>
                    )}
                    {recentRecall.length > 0 && (
                      <div className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--line)]">
                        <p className="mono-label text-[10px] text-[var(--mut)] mb-1">
                          Recent Active Recall ({recentRecall.length})
                        </p>
                        <ul className="space-y-1">
                          {recentRecall.slice(0, 4).map((r, i) => (
                            <li key={i} className="truncate">
                              <span className="font-mono text-[var(--mut)]">{r.date}:</span>{' '}
                              {r.topic} — {r.recall}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {recentErrors.length > 0 && (
                      <div className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--line)]">
                        <p className="mono-label text-[10px] text-[var(--mut)] mb-1">
                          Logged Mistakes ({recentErrors.length})
                        </p>
                        <ul className="space-y-1">
                          {recentErrors.slice(0, 4).map((err, i) => (
                            <li key={i} className="truncate">
                              <span className="font-medium">{err.topic}:</span> {err.what}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {roadmap && (
                      <div className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--line)]">
                        <p className="mono-label text-[10px] text-[var(--mut)] mb-1">
                          Roadmap Proofs ({roadmap.completed})
                        </p>
                        <p className="text-[var(--ink)]">
                          {roadmap.milestones
                            .filter((m) => !m.done)
                            .slice(0, 3)
                            .map((m) => `${m.quarter}: ${m.title}`)
                            .join(' · ') || 'All milestones checked!'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
