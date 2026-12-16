import { useMemo, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import type { LevelProgress, XpSummary } from '../lib/xp';
import type { XpEvent, XpSource } from '../types';
import { HoldToConfirmButton } from './MotionPrimitives';

interface XpHistorySectionProps {
  events: XpEvent[];
  levelProgress: LevelProgress;
  xpSummary: XpSummary;
  onUndoLast: () => Promise<boolean>;
}

const SOURCE_OPTIONS: Array<{ id: 'all' | XpSource; label: string }> = [
  { id: 'all', label: 'All Sources' },
  { id: 'focus', label: 'Focus' },
  { id: 'task', label: 'Tasks' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'habit', label: 'Build Habits' },
  { id: 'avoid_clean', label: 'Avoid Clean' },
  { id: 'slip', label: 'Slips' },
  { id: 'flashcard', label: 'Flashcards' },
  { id: 'review', label: 'Reviews & Fixes' },
  { id: 'proof', label: 'Roadmap Proofs' },
  { id: 'bonus', label: 'Bonuses' },
];

export function XpHistorySection({
  events,
  levelProgress,
  xpSummary,
  onUndoLast,
}: XpHistorySectionProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | XpSource>('all');
  const [polarity, setPolarity] = useState<'all' | 'positive' | 'negative'>('all');
  const [undoing, setUndoing] = useState(false);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (sourceFilter !== 'all' && e.source !== sourceFilter) return false;
      if (polarity === 'positive' && e.points <= 0) return false;
      if (polarity === 'negative' && e.points >= 0) return false;
      return true;
    });
  }, [events, sourceFilter, polarity]);

  const handleUndo = async () => {
    setUndoing(true);
    await onUndoLast();
    setUndoing(false);
  };

  return (
    <section className="space-y-6">
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• XP Ledger & Level Progress</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          Level {levelProgress.level} · {levelProgress.title}.{' '}
          <span className="text-[var(--mut)]">Every rep counts.</span>
        </h2>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl p-4 bg-[#0b0d12] text-white">
          <span className="mono-label text-[#d6ff4d] block">Skill XP</span>
          <b className="text-2xl font-semibold mt-1 block tabular-nums">{levelProgress.skillXp}</b>
          <span className="text-xs text-white/70">
            {levelProgress.xpIntoLevel}/{levelProgress.xpNeededForNext} to Lv.{levelProgress.level + 1}
          </span>
        </div>
        <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] block">This Week Balance</span>
          <b className="text-2xl font-semibold mt-1 block tabular-nums">
            {xpSummary.weeklyBalance >= 0 ? '+' : ''}
            {xpSummary.weeklyBalance}
          </b>
          <span className="text-xs text-[var(--mut)]">Resets Monday</span>
        </div>
        <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] block">Last Week</span>
          <b className="text-2xl font-semibold mt-1 block tabular-nums">
            {xpSummary.lastWeekBalance >= 0 ? '+' : ''}
            {xpSummary.lastWeekBalance}
          </b>
          <span className="text-xs text-[var(--mut)]">Mon–Sun net</span>
        </div>
        <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] block">Today’s Caps</span>
          <span className="text-xs block mt-1.5 text-[var(--ink)]">
            Focus {xpSummary.focusCountToday}/8 · Tasks {xpSummary.taskCountToday}/10
          </span>
          <span className="text-xs text-[var(--mut)]">
            Cards {xpSummary.flashcardXpToday}/50 XP
          </span>
        </div>
      </div>

      {/* Filters & Undo */}
      <div className="rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <History className="w-4 h-4 text-[var(--mut)]" aria-hidden="true" />
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | XpSource)}
              aria-label="Filter XP history by source"
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs mono-label"
            >
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={polarity}
              onChange={(e) => setPolarity(e.target.value as 'all' | 'positive' | 'negative')}
              aria-label="Filter XP history by type"
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs mono-label"
            >
              <option value="all">All events</option>
              <option value="positive">Earned XP (+)</option>
              <option value="negative">Penalties (-)</option>
            </select>
          </div>

          <HoldToConfirmButton
            disabled={events.length === 0 || undoing}
            onConfirm={() => {
              void handleUndo();
            }}
            holdMs={700}
            holdLabel="Hold to undo…"
            title="Press and hold to undo last XP event"
            fillClassName="bg-[#0b0d12]/20"
            className="px-4 py-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold disabled:opacity-40 hover:brightness-95 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {undoing ? 'Undoing…' : 'Undo last event'}
          </HoldToConfirmButton>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-[var(--mut)] py-8 text-center rounded-2xl border border-dashed border-[var(--line)]">
            No matching XP events yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {filtered.map((ev) => {
              const dt = new Date(ev.created_at);
              const timeStr = Number.isNaN(dt.getTime())
                ? ev.created_at
                : dt.toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

              return (
                <div key={ev.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--mut)]">
                        {ev.source.replace('_', ' ')}
                      </span>
                      <span className="text-sm font-medium truncate">
                        {ev.note || ev.source}
                      </span>
                      {!ev.counts_toward_level && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300">
                          Weekly Balance only
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[var(--mut)] block mt-0.5">{timeStr}</span>
                  </div>

                  <span
                    className={`mono-label text-sm font-semibold shrink-0 tabular-nums ${
                      ev.points >= 0
                        ? 'text-emerald-600 dark:text-[#d6ff4d]'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {ev.points >= 0 ? `+${ev.points}` : ev.points}{' '}
                    {ev.counts_toward_level ? 'XP' : 'WB'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
