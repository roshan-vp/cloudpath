import { useEffect, useMemo, useState } from 'react';
import { addDaysStr, formatHoursDecimal, formatLocalDate, formatStudyDuration } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import type { StreakStats } from '../lib/streaks';
import type { HabitStreakStats, LevelProgress, XpSummary } from '../lib/xp';
import type { Habit, WeeklyReview } from '../types';
import { XpDashboardCard } from './XpDashboardCard';

interface Props {
  weeklyReview: WeeklyReview | null;
  weekStartStr: string;
  studyTotals: StudyTotals;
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
  onSaveWeeklyReview,
  levelProgress,
  xpSummary,
  studyStreak,
  habits,
  habitStreaks,
}: Props) {
  const [content, setContent] = useState(weeklyReview?.content ?? '');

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

      {/* Sunday Review + Anti-Skip Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="font-medium text-lg">Sunday review</h3>
            <span className="mono-label text-[var(--mut)]">Week of {weekStartStr}</span>
          </div>
          <p className="text-xs text-[var(--mut)] mb-3">
            What did I finish? What slipped? What are my top 3 priorities next week?
          </p>
          <textarea
            rows={7}
            aria-label="Sunday weekly review"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onBlur={() => onSaveWeeklyReview(content)}
            placeholder="Write your weekly review…"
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
