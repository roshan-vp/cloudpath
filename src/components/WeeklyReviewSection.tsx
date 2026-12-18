import { useEffect, useMemo, useState } from 'react';
import { addDaysStr, formatHoursDecimal, formatLocalDate, formatStudyDuration } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import {
  compute702010Split,
  SUNDAY_AUDIT_ITEMS,
  type ExecutionPlanState,
} from '../lib/executionPlan';
import type { StreakStats } from '../lib/streaks';
import type { HabitStreakStats, LevelProgress, XpSummary } from '../lib/xp';
import type { FocusSession, Habit, WeeklyReview } from '../types';
import { XpDashboardCard } from './XpDashboardCard';

interface Props {
  weeklyReview: WeeklyReview | null;
  weekStartStr: string;
  studyTotals: StudyTotals;
  focusSessions: FocusSession[];
  executionState: ExecutionPlanState;
  onUpdateExecutionState: (updater: (prev: ExecutionPlanState) => ExecutionPlanState) => void;
  onSaveWeeklyReview: (content: string) => void;
  levelProgress: LevelProgress;
  xpSummary: XpSummary;
  studyStreak: StreakStats;
  habits: Habit[];
  habitStreaks: Record<string, HabitStreakStats>;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WeeklyReviewSection({
  weeklyReview,
  weekStartStr,
  studyTotals,
  focusSessions,
  executionState,
  onUpdateExecutionState,
  onSaveWeeklyReview,
  levelProgress,
  xpSummary,
  studyStreak,
  habits,
  habitStreaks,
}: Props) {
  const [content, setContent] = useState(weeklyReview?.content ?? '');

  const splitStats = useMemo(
    () => compute702010Split(focusSessions, executionState.sessionBuckets, weekStartStr),
    [focusSessions, executionState.sessionBuckets, weekStartStr],
  );
  const weekAudit = executionState.sundayAudits[weekStartStr] ?? {
    checked: SUNDAY_AUDIT_ITEMS.map(() => false),
    blockerNote: '',
  };
  const auditCheckedCount = weekAudit.checked.filter(Boolean).length;

  useEffect(() => {
    setContent(weeklyReview?.content ?? '');
  }, [weeklyReview?.content]);

  const todayStr = formatLocalDate();

  // 16-week (112 days) GitHub-style activity heatmap
  const heatmapDays = useMemo(() => {
    const days: Array<{ date: string; minutes: number }> = [];
    for (let i = 111; i >= 0; i--) {
      const date = addDaysStr(todayStr, -i);
      days.push({ date, minutes: studyTotals.byDayMinutes[date] ?? 0 });
    }
    return days;
  }, [todayStr, studyTotals.byDayMinutes]);

  const bestDays = useMemo(() => {
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    for (const [dateStr, mins] of Object.entries(studyTotals.byDayMinutes)) {
      const d = new Date(`${dateStr}T00:00:00`).getDay();
      if (!Number.isNaN(d)) weekdayTotals[d] += mins;
    }
    return DAY_NAMES.map((name, idx) => ({ name, mins: weekdayTotals[idx] })).sort(
      (a, b) => b.mins - a.mins,
    );
  }, [studyTotals.byDayMinutes]);

  return (
    <section className="space-y-6">
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• Weekly Review & Stats</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          Review the week.{' '}
          <span className="text-[var(--mut)]">Adjust the plan, not your self-worth.</span>
        </h2>
      </div>

      {/* XP & Streaks Dashboard */}
      <XpDashboardCard
        levelProgress={levelProgress}
        xpSummary={xpSummary}
        studyStreak={studyStreak}
        habits={habits}
        habitStreaks={habitStreaks}
      />

      {/* Combined Pomodoro + Stopwatch Study Hours */}
      <div className="rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <span className="mono-label text-[var(--mut)]">Pomodoro + Stopwatch Combined</span>
            <h3 className="font-medium text-xl">Total Study Hours</h3>
          </div>
          {bestDays[0]?.mins > 0 && (
            <span className="mono-label px-3 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold">
              Best day: {bestDays[0].name} ({Math.round(bestDays[0].mins)}m)
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            ['Today', studyTotals.todaySeconds],
            ['This Week', studyTotals.weekSeconds],
            ['This Month', studyTotals.monthSeconds],
            ['All-Time', studyTotals.allTimeSeconds],
          ].map(([label, secs]) => (
            <div
              key={label as string}
              className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4"
            >
              <span className="mono-label text-[var(--mut)] block">{label}</span>
              <b className="text-2xl font-medium tracking-tight block mt-1 tabular-nums">
                {formatHoursDecimal(secs as number)}h
              </b>
              <small className="text-xs text-[var(--mut)]">
                {formatStudyDuration(secs as number)}
              </small>
            </div>
          ))}
        </div>

        {/* 16-week Heatmap */}
        <div>
          <span className="mono-label text-[var(--mut)] block mb-2">
            Last 16 Weeks Activity Heatmap
          </span>
          <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1 w-max max-w-full">
            {heatmapDays.map((d) => {
              const color =
                d.minutes === 0
                  ? 'bg-black/10 dark:bg-white/10'
                  : d.minutes < 25
                    ? 'bg-[#7cc6ff]'
                    : d.minutes < 60
                      ? 'bg-[#2a93fb]'
                      : 'bg-[#d6ff4d]';
              return (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.minutes} min studied`}
                  className={`w-3.5 h-3.5 rounded-[4px] ${color}`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* 70-20-10 Weekly Time Split Guideline */}
      <div className="rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="mono-label text-[var(--mut)]">
              Flexible Guideline · Not a Tracking Obsession
            </span>
            <h3 className="font-medium text-lg mt-0.5">70-20-10 Time Split (This Week)</h3>
          </div>
          {splitStats.totalMinutes > 0 && splitStats.explorationPct > 20 && (
            <span className="mono-label text-[11px] px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/35">
              Exploration at {splitStats.explorationPct}% — shift back toward Building
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {[
            {
              label: '70% Building',
              pct: splitStats.buildingPct,
              mins: splitStats.buildingMinutes,
              target: 70,
              color: 'bg-[#d6ff4d]',
              desc: 'Implement, debug, test & deploy',
            },
            {
              label: '20% Fundamentals',
              pct: splitStats.fundamentalsPct,
              mins: splitStats.fundamentalsMinutes,
              target: 20,
              color: 'bg-[#2a93fb]',
              desc: 'Linux, networking, Python & core concepts',
            },
            {
              label: '10% Exploration',
              pct: splitStats.explorationPct,
              mins: splitStats.explorationMinutes,
              target: 10,
              color: 'bg-[var(--mut)]',
              desc: 'Tutorials, new tools & research',
            },
          ].map((b) => (
            <div
              key={b.label}
              className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="mono-label text-[var(--ink)]">{b.label}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {b.pct}% ({b.mins}m)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--gray)] overflow-hidden">
                <div
                  className={`h-full rounded-full ${b.color}`}
                  style={{ width: `${Math.min(100, Math.max(b.mins > 0 ? 6 : 0, b.pct))}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--mut)]">{b.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Sunday Execution Audit + Anti-Skip Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-medium text-lg">Sunday Execution Audit</h3>
              <p className="text-xs text-[var(--mut)]">
                Week of {weekStartStr} · {auditCheckedCount}/{SUNDAY_AUDIT_ITEMS.length} checked · Do
                not chase a perfect score—identify what prevented execution.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {SUNDAY_AUDIT_ITEMS.map((itemText, idx) => {
              const isChecked = Boolean(weekAudit.checked[idx]);
              const cid = `sunday-audit-${idx}`;
              return (
                <div
                  key={itemText}
                  className="flex items-start gap-2.5 py-1.5 border-b border-[var(--line)] last:border-b-0"
                >
                  <input
                    id={cid}
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      onUpdateExecutionState((prev) => {
                        const cur = prev.sundayAudits[weekStartStr] ?? {
                          checked: SUNDAY_AUDIT_ITEMS.map(() => false),
                          blockerNote: '',
                        };
                        const nextChecked = [...cur.checked];
                        nextChecked[idx] = !nextChecked[idx];
                        return {
                          ...prev,
                          sundayAudits: {
                            ...prev.sundayAudits,
                            [weekStartStr]: { ...cur, checked: nextChecked },
                          },
                        };
                      })
                    }
                    className="cp-check mt-0.5 text-[var(--ink)]"
                  />
                  <label
                    htmlFor={cid}
                    className={`text-xs sm:text-sm cursor-pointer flex-1 ${
                      isChecked ? 'line-through opacity-60' : ''
                    }`}
                  >
                    {itemText}
                  </label>
                </div>
              );
            })}
          </div>

          <textarea
            rows={5}
            aria-label="Sunday weekly review"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onBlur={() => onSaveWeeklyReview(content)}
            placeholder="What prevented execution this week? What did I deploy/ship? What are next week's top priorities?"
            className="w-full px-4 py-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
          />
        </div>

        <div className="lg:col-span-5 rounded-[24px] p-6 bg-[var(--blk)] text-white flex flex-col justify-between">
          <div>
            <h3 className="font-medium text-lg mb-3">If I feel like skipping…</h3>
            <div className="py-3 border-b border-white/15">
              <b className="text-[#d6ff4d] font-medium block">“I’m tired”</b>
              <span className="text-sm text-white/85">Do 10 minutes only.</span>
            </div>
            <div className="py-3 border-b border-white/15">
              <b className="text-[#d6ff4d] font-medium block">“Others are ahead”</b>
              <span className="text-sm text-white/85">Compare with me 3 months ago.</span>
            </div>
            <div className="py-3">
              <b className="text-[#d6ff4d] font-medium block">“I’ll do double tomorrow”</b>
              <span className="text-sm text-white/85">No. Do 10 minutes now.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
