import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  Moon,
  Save,
  Sun,
} from 'lucide-react';
import { addDaysStr } from '../lib/dates';
import {
  EVENING_QUESTIONS,
  MORNING_QUESTIONS,
  countEveningAnswered,
  countMorningAnswered,
  createEmptyReflection,
  getDefaultReflectionMode,
  hasAnyReflectionContent,
  type ReflectionFieldKey,
  type ReflectionMode,
} from '../lib/dailyReflections';
import type { ReflectionPatch } from '../hooks/useDailyReflections';
import type { DailyReflection } from '../types';
import { GlidingTabs, ProgressActionButton } from './MotionPrimitives';

interface DailyReflectionCardProps {
  todayStr: string;
  reflections: DailyReflection[];
  saving: boolean;
  needsMigration: boolean;
  onSaveReflection: (date: string, patch: ReflectionPatch) => Promise<boolean>;
}

type DraftFields = Record<ReflectionFieldKey, string>;

function toDraft(row: DailyReflection): DraftFields {
  return {
    morning_grounding: row.morning_grounding,
    morning_priority: row.morning_priority,
    morning_guardrail: row.morning_guardrail,
    evening_learned: row.evening_learned,
    evening_disagreed: row.evening_disagreed,
    evening_life_link: row.evening_life_link,
    evening_differently: row.evening_differently,
  };
}

function formatReadableDate(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDaysStr(todayStr, -1)) return 'Yesterday';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function DailyReflectionCard({
  todayStr,
  reflections,
  saving,
  needsMigration,
  onSaveReflection,
}: DailyReflectionCardProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [mode, setMode] = useState<ReflectionMode>(() => getDefaultReflectionMode());
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'loading' | 'success'>('idle');

  const persistedRow = useMemo(
    () => reflections.find((r) => r.date === selectedDate) ?? createEmptyReflection(selectedDate),
    [reflections, selectedDate],
  );

  const [draft, setDraft] = useState<DraftFields>(() => toDraft(persistedRow));
  const [dirty, setDirty] = useState<boolean>(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const prevTodayRef = useRef<string>(todayStr);

  // Advance selectedDate cleanly on midnight rollover if the user was viewing Today.
  useEffect(() => {
    if (prevTodayRef.current !== todayStr) {
      if (selectedDate === prevTodayRef.current) {
        setSelectedDate(todayStr);
      }
      prevTodayRef.current = todayStr;
    }
  }, [todayStr, selectedDate]);

  // Sync draft when switching dates or receiving remote updates while not editing locally.
  useEffect(() => {
    if (!dirty) {
      setDraft(toDraft(persistedRow));
    }
  }, [persistedRow, dirty]);

  // Reset dirty state explicitly whenever date changes.
  const selectDate = useCallback((nextDate: string) => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    setDirty(false);
    setSelectedDate(nextDate);
  }, []);

  const persistDraft = useCallback(
    async (explicit = false) => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (explicit) setSaveFeedback('loading');
      const ok = await onSaveReflection(selectedDate, draft);
      if (ok) {
        setDirty(false);
        if (explicit) {
          setSaveFeedback('success');
          window.setTimeout(() => setSaveFeedback('idle'), 1400);
        }
      } else if (explicit) {
        setSaveFeedback('idle');
      }
    },
    [draft, onSaveReflection, selectedDate],
  );

  // Debounced autosave 1s after typing stops so morning/evening notes never get lost.
  useEffect(() => {
    if (!dirty) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      void persistDraft(false);
    }, 1000);
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [dirty, draft, persistDraft]);

  const handleFieldChange = (key: ReflectionFieldKey, value: string) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const morningCount = countMorningAnswered(draft);
  const eveningCount = countEveningAnswered(draft);
  const isToday = selectedDate === todayStr;

  const priorAdjustment = useMemo(() => {
    const prev = reflections.find(
      (r) => r.date < selectedDate && r.evening_differently.trim().length > 0,
    );
    return prev ? { date: prev.date, text: prev.evening_differently.trim() } : null;
  }, [reflections, selectedDate]);

  const recentLoggedDays = useMemo(
    () => reflections.filter((r) => hasAnyReflectionContent(r)).slice(0, 14),
    [reflections],
  );

  const tabItems = useMemo(
    () => [
      {
        id: 'morning' as const,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Morning ({morningCount}/3)</span>
          </span>
        ),
      },
      {
        id: 'evening' as const,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>End of Day ({eveningCount}/4)</span>
          </span>
        ),
      },
      {
        id: 'both' as const,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Both</span>
          </span>
        ),
      },
    ],
    [morningCount, eveningCount],
  );

  const showMorning = mode === 'morning' || mode === 'both';
  const showEvening = mode === 'evening' || mode === 'both';

  return (
    <section
      aria-label="Daily Morning and End-of-Day Reflection"
      className="rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4"
    >
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono-label px-2.5 py-0.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] font-semibold">
              Daily Reflection
            </span>
            <span className="mono-label text-[11px] text-[var(--mut)]">
              {formatReadableDate(selectedDate, todayStr)} · {selectedDate}
            </span>
            {dirty ? (
              <span className="mono-label text-[11px] text-[#f59e0b]">Unsaved edits…</span>
            ) : saving || saveFeedback === 'loading' ? (
              <span className="mono-label text-[11px] text-[#0a63e8]">Saving…</span>
            ) : (morningCount > 0 || eveningCount > 0) && (
              <span className="mono-label text-[11px] text-emerald-500 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                Synced
              </span>
            )}
          </div>
          <h3 className="font-medium text-lg sm:text-xl tracking-tight">
            {mode === 'morning'
              ? 'Morning Protocol · Affect Labeling & MCII'
              : mode === 'evening'
                ? 'End-of-Day Protocol · Retrieval & Cognitive Offload'
                : 'Daily Behavioral Loop · Morning MCII & Evening Retrieval'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date switcher */}
          <div className="inline-flex items-center rounded-full border border-[var(--line)] bg-[var(--bg)] p-0.5">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => selectDate(addDaysStr(selectedDate, -1))}
              className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--ink)] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => selectDate(todayStr)}
              className={`px-2.5 py-1 rounded-full mono-label text-[10px] transition-colors ${
                isToday ? 'bg-[#d6ff4d] text-[#0b0d12] font-semibold' : 'text-[var(--ink)]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next day"
              disabled={isToday}
              onClick={() => selectDate(addDaysStr(selectedDate, 1))}
              className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--ink)] disabled:opacity-35 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Recent logged days toggle */}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`px-3 py-1.5 rounded-full border mono-label text-[10px] inline-flex items-center gap-1.5 transition-colors ${
              showHistory
                ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12]'
                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--ink)]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            History ({recentLoggedDays.length})
          </button>

          {/* Collapse toggle */}
          <button
            type="button"
            aria-label={collapsed ? 'Expand reflection card' : 'Collapse reflection card'}
            onClick={() => setCollapsed((v) => !v)}
            className="p-2 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--ink)] transition-colors"
          >
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mode Switcher + Quick Progress Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GlidingTabs
          items={tabItems}
          activeId={mode}
          onChange={setMode}
          ariaLabel="Reflection period"
          containerClassName="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[var(--bg)] border border-[var(--line)]"
          pillClassName="bg-[#0b0d12] rounded-full shadow-sm"
          getTabClassName={(active) =>
            `px-3.5 py-1.5 rounded-full mono-label text-[11px] transition-colors ${
              active ? 'text-[#d6ff4d]' : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`
          }
        />

        {!collapsed && (
          <ProgressActionButton
            status={saveFeedback}
            idleLabel="Save reflection"
            loadingLabel="Saving…"
            successLabel="Saved"
            idleIcon={<Save className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => void persistDraft(true)}
            className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-[11px] font-semibold hover:brightness-95"
          />
        )}
      </div>

      {/* Past Days Strip */}
      {showHistory && (
        <div className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2 cp-menu-in origin-top">
          <div className="flex items-center justify-between gap-2">
            <span className="mono-label text-[10px] text-[var(--mut)]">
              Recent Logged Reflections · Click a day to review or edit
            </span>
            <input
              type="date"
              max={todayStr}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) selectDate(e.target.value);
              }}
              aria-label="Jump to reflection date"
              className="px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--gray)] text-xs font-mono"
            />
          </div>

          {recentLoggedDays.length === 0 ? (
            <p className="text-xs text-[var(--mut)] py-1">
              No saved reflections yet. Fill today’s morning or end-of-day prompts below.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {recentLoggedDays.map((entry) => {
                const mCount = countMorningAnswered(entry);
                const eCount = countEveningAnswered(entry);
                const active = entry.date === selectedDate;
                return (
                  <button
                    key={entry.date}
                    type="button"
                    onClick={() => selectDate(entry.date)}
                    className={`px-3 py-1.5 rounded-full border text-xs inline-flex items-center gap-2 transition-colors ${
                      active
                        ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12]'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--ink)]'
                    }`}
                  >
                    <span className="font-medium">
                      {formatReadableDate(entry.date, todayStr)}
                    </span>
                    <span className="mono-label text-[10px] opacity-80">
                      AM {mCount}/3 · PM {eCount}/4
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Prompt Editors */}
      {!collapsed && (
        <div
          className={
            mode === 'both' ? 'grid grid-cols-1 xl:grid-cols-12 gap-4 items-start' : 'space-y-3'
          }
        >
          {/* Morning Section */}
          {showMorning && (
            <div className={mode === 'both' ? 'xl:col-span-5 space-y-3' : 'space-y-3'}>
              <div className="flex items-center justify-between gap-2">
                <span className="mono-label text-[11px] text-[#f59e0b] inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  Morning Questions · After Waking Up ({morningCount}/3)
                </span>
              </div>

              {priorAdjustment && (
                <div className="rounded-2xl bg-[var(--bg)] border border-dashed border-[var(--line)] px-3.5 py-2.5 text-xs">
                  <span className="mono-label text-[10px] text-[#0a63e8] block mb-0.5">
                    Carryover from {formatReadableDate(priorAdjustment.date, todayStr)} · Do Differently
                  </span>
                  <p className="text-[var(--ink)] leading-snug">{priorAdjustment.text}</p>
                </div>
              )}

              <div className="space-y-2.5">
                {MORNING_QUESTIONS.map((q) => (
                  <label
                    key={q.key}
                    className="block rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3.5 space-y-1.5 focus-within:border-[#0a63e8] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono-label text-[10px] text-[var(--mut)]">
                        0{q.number} · {q.tag}
                      </span>
                      {draft[q.key].trim() && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="block text-sm font-medium text-[var(--ink)] leading-snug">
                      {q.number}. {q.prompt}
                    </span>
                    <span className="block text-[11px] text-[var(--mut)]">{q.hint}</span>
                    <textarea
                      rows={2}
                      value={draft[q.key]}
                      onChange={(e) => handleFieldChange(q.key, e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void persistDraft(true);
                        }
                      }}
                      placeholder={q.placeholder}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 resize-y focus:outline-none focus:border-[#0a63e8]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* End-of-Day Section */}
          {showEvening && (
            <div className={mode === 'both' ? 'xl:col-span-7 space-y-3' : 'space-y-3'}>
              <div className="flex items-center justify-between gap-2">
                <span className="mono-label text-[11px] text-[#7cc6ff] inline-flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  End-of-Day Review ({eveningCount}/4)
                </span>
              </div>

              {mode === 'evening' && draft.morning_priority.trim().length > 0 && (
                <div className="rounded-2xl bg-[var(--bg)] border border-dashed border-[var(--line)] px-3.5 py-2.5 text-xs">
                  <span className="mono-label text-[10px] text-[#f59e0b] block mb-0.5">
                    This Morning’s Outcome &amp; Internal Obstacle
                  </span>
                  <p className="text-[var(--ink)] leading-snug">{draft.morning_priority}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {EVENING_QUESTIONS.map((q) => (
                  <label
                    key={q.key}
                    className="block rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3.5 space-y-1.5 focus-within:border-[#0a63e8] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono-label text-[10px] text-[var(--mut)]">
                        0{q.number} · {q.tag}
                      </span>
                      {draft[q.key].trim() && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="block text-sm font-medium text-[var(--ink)] leading-snug">
                      {q.number}. {q.prompt}
                    </span>
                    <span className="block text-[11px] text-[var(--mut)]">{q.hint}</span>
                    <textarea
                      rows={3}
                      value={draft[q.key]}
                      onChange={(e) => handleFieldChange(q.key, e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void persistDraft(true);
                        }
                      }}
                      placeholder={q.placeholder}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 resize-y focus:outline-none focus:border-[#0a63e8]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {needsMigration && (
        <p className="text-[11px] text-[var(--mut)] pt-1">
          Saved locally on this browser. Run{' '}
          <code className="font-mono">supabase/migrations/20261228_daily_reflections.sql</code> in
          your Supabase SQL editor to enable cross-device sync.
        </p>
      )}
    </section>
  );
}
