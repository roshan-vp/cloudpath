import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Flame,
  RotateCcw,
  Shield,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { calculateRecoveryInsights, type RecoveryStats } from '../lib/recovery';
import { getRecoveryArticles, getUnlockedRecoveryDay } from '../lib/recoveryArticles';
import type {
  RecoveryArticleProgress,
  RecoveryCheckin,
  RecoveryCheckinStatus,
  RecoverySlip,
  RecoveryUrge,
} from '../types';
import {
  ProgressActionButton,
  RecoverySkeleton,
  type ButtonProgressState,
} from './MotionPrimitives';
import { RecoveryArticleCard } from './RecoveryArticleCard';
import { RecoveryInsightsCard } from './RecoveryInsightsCard';
import { RecoverySlipModal } from './RecoverySlipModal';
import { RecoveryUrgeModal } from './RecoveryUrgeModal';

interface RecoverySectionProps {
  todayStr: string;
  loading: boolean;
  migrationMissing: boolean;
  stats: RecoveryStats;
  checkins: RecoveryCheckin[];
  slips: RecoverySlip[];
  urges: RecoveryUrge[];
  articleProgress: RecoveryArticleProgress[];
  onSaveCheckin: (
    dateStr: string,
    status: RecoveryCheckinStatus,
    note: string,
  ) => Promise<RecoveryCheckin | null>;
  onLogUrge: (input: {
    intensityBefore: number;
    intensityAfter: number;
    actionTaken: string;
    resisted: boolean;
  }) => Promise<unknown>;
  onLogSlip: (input: {
    timeOfDay: string;
    place: string;
    feeling: string;
    trigger: string;
    nextStep: string;
  }) => Promise<unknown>;
  onSaveArticle: (dayNumber: number, reflection: string) => Promise<RecoveryArticleProgress | null>;
}

export function RecoverySection({
  todayStr,
  loading,
  migrationMissing,
  stats,
  checkins,
  slips,
  urges,
  articleProgress,
  onSaveCheckin,
  onLogUrge,
  onLogSlip,
  onSaveArticle,
}: RecoverySectionProps) {
  const articles = getRecoveryArticles();
  const unlockedDay = getUnlockedRecoveryDay(articleProgress, checkins, todayStr);
  const insights = calculateRecoveryInsights(slips, urges);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [status, setStatus] = useState<RecoveryCheckinStatus>('clean');
  const [note, setNote] = useState('');
  const [saveStatus, setSaveStatus] = useState<ButtonProgressState>('idle');
  const [urgeOpen, setUrgeOpen] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);

  const todaySlip = slips.find((s) => s.local_date === todayStr) ?? null;

  useEffect(() => {
    const existing = checkins.find((c) => c.date === selectedDate);
    if (existing) {
      setStatus(existing.status);
      setNote(existing.note);
    } else {
      setStatus('clean');
      setNote('');
    }
  }, [selectedDate, checkins]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saveStatus === 'loading') return;
    setSaveStatus('loading');
    const saved = await onSaveCheckin(selectedDate, status, note);
    if (saved) {
      setSaveStatus('success');
      window.setTimeout(() => setSaveStatus('idle'), 1400);
    } else {
      setSaveStatus('idle');
    }
  };

  return (
    <section className="space-y-6">
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• Private Workspace · Asia/Kolkata</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          Recovery.{' '}
          <span className="text-[var(--mut)]">One day at a time. Restarting is always open.</span>
        </h2>
      </div>

      {migrationMissing && (
        <div className="rounded-2xl p-4 bg-[var(--gray)] border border-[#2a93fb]/50 text-xs sm:text-sm space-y-1">
          <strong className="block">Database setup needed</strong>
          <p className="text-[var(--mut)]">
            Run <code>supabase/migrations/20261216_recovery_section.sql</code> in Supabase SQL
            Editor to enable private Recovery check-ins and streaks.
          </p>
        </div>
      )}

      {/* Always-visible Urge & Quick Slip Action Bar */}
      <div className="rounded-[24px] p-4 sm:p-5 bg-[#0b0d12] text-white border border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="mono-label text-[#d6ff4d] block">Right now</span>
          <p className="text-sm sm:text-base font-medium mt-0.5">
            Feeling a pull? Pause for 10 minutes first—no need to decide anything right now.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            disabled={migrationMissing}
            onClick={() => setUrgeOpen(true)}
            className="flex-1 sm:flex-none px-5 py-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-95 disabled:opacity-50 transition"
          >
            <Shield className="w-4 h-4" aria-hidden="true" />
            I have an urge (10m)
          </button>
          <button
            type="button"
            disabled={migrationMissing}
            onClick={() => setSlipOpen(true)}
            className="flex-1 sm:flex-none px-4 py-3 rounded-full border border-white/30 bg-white/10 text-white mono-label text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-white/20 disabled:opacity-50 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Log a slip
          </button>
        </div>
      </div>

      {/* Calm Restart Banner after a slip today */}
      {todaySlip && (
        <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[#2a93fb]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff] flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restart now
            </span>
            <p className="text-sm font-medium flex items-center gap-2">
              <ArrowRight className="w-4 h-4 text-[#0a63e8] shrink-0" aria-hidden="true" />
              Next step: {todaySlip.next_step}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSaveCheckin(todayStr, 'clean', `Restarted: ${todaySlip.next_step}`)}
            className="px-4 py-2.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold shrink-0 hover:brightness-95 transition"
          >
            Mark clean restart
          </button>
        </div>
      )}

      {loading ? (
        <RecoverySkeleton />
      ) : (
        <div className="space-y-6 cp-handoff">
          {/* Overview Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[24px] p-5 bg-[#0b0d12] text-white border border-white/10">
          <span className="mono-label text-[#d6ff4d] flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            Current streak
          </span>
          <b className="block text-3xl sm:text-4xl font-medium tracking-tight mt-2 tabular-nums">
            {stats.currentStreak}d
          </b>
          <span className="text-xs text-white/80 block mt-1">
            {stats.todayStatus === 'clean'
              ? 'Checked in clean today'
              : stats.todayStatus === 'slip'
                ? 'Restarting today'
                : 'Today not logged yet'}
          </span>
        </div>

        <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-[#0a63e8]" aria-hidden="true" />
            Best streak
          </span>
          <b className="block text-3xl sm:text-4xl font-medium tracking-tight mt-2 tabular-nums">
            {stats.bestStreak}d
          </b>
          <span className="text-xs text-[var(--mut)] block mt-1">Kept permanently</span>
        </div>

        <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            Total clean days
          </span>
          <b className="block text-3xl sm:text-4xl font-medium tracking-tight mt-2 tabular-nums">
            {stats.totalCleanDays}
          </b>
          <span className="text-xs text-[var(--mut)] block mt-1">All-time logged</span>
        </div>

        <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2a93fb]" aria-hidden="true" />
            Urges resisted
          </span>
          <b className="block text-3xl sm:text-4xl font-medium tracking-tight mt-2 tabular-nums">
            {stats.urgesResisted}
          </b>
          <span className="text-xs text-[var(--mut)] block mt-1">Paused & redirected</span>
        </div>
      </div>

      {/* Daily Check-in + 30-Day Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Check-in Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="mono-label text-[var(--mut)] block">Daily Check-in</span>
              <h3 className="font-medium text-lg">
                {selectedDate === todayStr ? 'Today' : selectedDate}
              </h3>
            </div>
            {selectedDate !== todayStr && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className="mono-label text-xs px-3 py-1 rounded-full border border-[var(--line)] bg-[var(--bg)] hover:border-[#2a93fb]"
              >
                Jump to today
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setStatus('clean')}
              className={`py-3.5 px-4 rounded-2xl border mono-label text-xs font-semibold transition ${
                status === 'clean'
                  ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12]'
                  : 'bg-[var(--bg)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--mut)]'
              }`}
            >
              Clean day
            </button>
            <button
              type="button"
              onClick={() => setStatus('slip')}
              className={`py-3.5 px-4 rounded-2xl border mono-label text-xs font-semibold transition ${
                status === 'slip'
                  ? 'bg-[#0a63e8] border-[#0a63e8] text-white'
                  : 'bg-[var(--bg)] border-[var(--line)] text-[var(--ink)] hover:border-[var(--mut)]'
              }`}
            >
              Had a slip
            </button>
          </div>

          <div>
            <label
              htmlFor="recovery-checkin-note"
              className="mono-label text-[var(--mut)] block mb-1.5"
            >
              Short note (optional)
            </label>
            <textarea
              id="recovery-checkin-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                status === 'clean'
                  ? 'What helped today? (e.g. phone stayed outside bedroom)'
                  : 'Keep it brief and kind—what is one small reset step right now?'
              }
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
            />
          </div>

          <ProgressActionButton
            status={saveStatus}
            idleLabel="Check in"
            loadingLabel="Saving…"
            successLabel="Checked in"
            disabled={loading || migrationMissing}
            className="w-full py-3.5 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 disabled:opacity-50"
          />

          <p className="text-xs text-[var(--mut)] leading-relaxed">
            Private to your account only. Excluded from header, AI coach, analytics, and backups.
          </p>
        </form>

        {/* 30-Day Calendar */}
        <div className="lg:col-span-7 rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="mono-label text-[var(--mut)] flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                30-Day Calendar
              </span>
              <h3 className="font-medium text-lg">Tap any day to view or log</h3>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--mut)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[#d6ff4d]" />
                Clean
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[#2a93fb]/40 border border-[#2a93fb]" />
                Slip
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[var(--bg)] border border-[var(--line)]" />
                Not logged
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
            {stats.calendar30Days.map((day) => {
              const isSelected = day.date === selectedDate;
              const cellStyle =
                day.status === 'clean'
                  ? 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d] font-semibold'
                  : day.status === 'slip'
                    ? 'bg-[#2a93fb]/25 text-[var(--ink)] border-[#2a93fb]/60'
                    : 'bg-[var(--bg)] text-[var(--mut)] border-[var(--line)]';

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDate(day.date)}
                  title={`${day.date}: ${
                    day.status === 'clean'
                      ? 'Clean'
                      : day.status === 'slip'
                        ? 'Slip'
                        : 'Not logged'
                  }`}
                  className={`min-h-[54px] rounded-2xl border p-1.5 flex flex-col items-center justify-center transition ${cellStyle} ${
                    isSelected ? 'ring-2 ring-[#0a63e8] ring-offset-2 ring-offset-[var(--gray)]' : ''
                  } ${day.isToday ? 'underline decoration-2 underline-offset-2' : ''}`}
                >
                  <span className="text-[10px] opacity-75">{day.shortLabel}</span>
                  <span className="text-sm tabular-nums">{day.dayNum}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <RecoveryArticleCard
        articles={articles}
        unlockedDay={unlockedDay}
        progress={articleProgress}
        todayStr={todayStr}
        onSaveArticle={onSaveArticle}
      />

      <RecoveryInsightsCard insights={insights} />
        </div>
      )}

      <RecoveryUrgeModal
        open={urgeOpen}
        onClose={() => setUrgeOpen(false)}
        onSaveUrge={onLogUrge}
      />

      <RecoverySlipModal
        open={slipOpen}
        onClose={() => setSlipOpen(false)}
        onSaveSlip={onLogSlip}
      />
    </section>
  );
}
