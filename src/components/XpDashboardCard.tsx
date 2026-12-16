import { Award, Flame, TrendingUp } from 'lucide-react';
import type { HabitStreakStats, LevelProgress, XpSummary } from '../lib/xp';
import type { StreakStats } from '../lib/streaks';
import type { Habit } from '../types';

interface XpDashboardCardProps {
  levelProgress: LevelProgress;
  xpSummary: XpSummary;
  studyStreak: StreakStats;
  habits: Habit[];
  habitStreaks: Record<string, HabitStreakStats>;
}

const DONUT_COLORS = ['#0a63e8', '#d6ff4d', '#2a93fb', '#10b981', '#f59e0b', '#8b5cf6'];

export function XpDashboardCard({
  levelProgress,
  xpSummary,
  studyStreak,
  habits,
  habitStreaks,
}: XpDashboardCardProps) {
  const weekDiff = xpSummary.weeklyBalance - xpSummary.lastWeekBalance;
  const maxWeekRef = Math.max(
    100,
    Math.abs(xpSummary.weeklyBalance),
    Math.abs(xpSummary.lastWeekBalance),
  );
  const thisWeekBarPct = Math.min(
    100,
    Math.max(4, Math.round((Math.max(0, xpSummary.weeklyBalance) / maxWeekRef) * 100)),
  );
  const lastWeekBarPct = Math.min(
    100,
    Math.max(4, Math.round((Math.max(0, xpSummary.lastWeekBalance) / maxWeekRef) * 100)),
  );

  const maxDayXp = Math.max(30, ...xpSummary.last7Days.map((d) => d.earned));
  const totalCategoryXp = xpSummary.byCategory.reduce((s, c) => s + c.points, 0);

  // Build SVG donut segments
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  const topHabitStreaks = habits
    .filter((h) => h.active)
    .map((h) => ({
      id: h.id,
      label: h.is_private ? h.neutral_label || 'Private habit' : h.name,
      best: habitStreaks[h.id]?.best ?? 0,
      current: habitStreaks[h.id]?.current ?? 0,
      type: h.type,
    }))
    .sort((a, b) => b.best - a.best)
    .slice(0, 4);

  return (
    <div className="rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="mono-label text-[var(--mut)]">Gamification Analytics</span>
          <h3 className="font-medium text-xl tracking-tight">
            Level {levelProgress.level} · {levelProgress.title}
          </h3>
        </div>
        <span className="mono-label px-3 py-1 rounded-full bg-[#0b0d12] text-[#d6ff4d] font-semibold">
          {levelProgress.skillXp} Skill XP (never decreases)
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Weekly Balance Comparison Bar */}
        <div className="lg:col-span-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="mono-label text-[var(--mut)]">Weekly Balance (Mon–Sun)</span>
            <TrendingUp className="w-4 h-4 text-[#0a63e8]" />
          </div>

          <div>
            <div className="flex items-baseline justify-between">
              <b className="text-3xl font-medium tracking-tight tabular-nums">
                {xpSummary.weeklyBalance >= 0 ? '+' : ''}
                {xpSummary.weeklyBalance}
              </b>
              <span
                className={`text-xs font-medium ${
                  weekDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'
                }`}
              >
                {weekDiff >= 0 ? '+' : ''}
                {weekDiff} vs last week
              </span>
            </div>
            <p className="text-[11px] text-[var(--mut)] mt-0.5">
              Resets every Monday · penalties never affect Level
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <div>
              <div className="flex justify-between text-[11px] text-[var(--mut)] mb-1">
                <span>This week</span>
                <span>{xpSummary.weeklyBalance}</span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--gray)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#d6ff4d] transition-all"
                  style={{ width: `${thisWeekBarPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-[var(--mut)] mb-1">
                <span>Last week</span>
                <span>{xpSummary.lastWeekBalance}</span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--gray)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2a93fb] transition-all"
                  style={{ width: `${lastWeekBarPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* XP by Category Donut */}
        <div className="lg:col-span-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4 space-y-3">
          <span className="mono-label text-[var(--mut)] block">XP by Category</span>
          {totalCategoryXp === 0 ? (
            <p className="text-xs text-[var(--mut)] py-6 text-center">
              Complete a task, focus block, or habit to see category breakdown.
            </p>
          ) : (
            <div className="flex items-center gap-4">
              <svg width="108" height="108" viewBox="0 0 108 108" className="shrink-0" aria-label="XP by category chart">
                <circle
                  cx="54"
                  cy="54"
                  r={radius}
                  fill="none"
                  stroke="var(--gray)"
                  strokeWidth="14"
                />
                {xpSummary.byCategory.map((item, idx) => {
                  const pct = item.points / totalCategoryXp;
                  const segLen = pct * circumference;
                  const dashOffset = -runningOffset;
                  runningOffset += segLen;
                  return (
                    <circle
                      key={item.category}
                      cx="54"
                      cy="54"
                      r={radius}
                      fill="none"
                      stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                      strokeWidth="14"
                      strokeDasharray={`${segLen} ${circumference - segLen}`}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 54 54)"
                    />
                  );
                })}
                <text
                  x="54"
                  y="57"
                  textAnchor="middle"
                  className="fill-[var(--ink)] text-xs font-semibold"
                >
                  {totalCategoryXp}
                </text>
              </svg>

              <div className="space-y-1 text-xs flex-1 min-w-0">
                {xpSummary.byCategory.map((item, idx) => (
                  <div key={item.category} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate">{item.category}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--mut)]">+{item.points}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Last 7 Days XP Chart */}
        <div className="lg:col-span-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4 space-y-3">
          <span className="mono-label text-[var(--mut)] block">Last 7 Days XP</span>
          <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
            {xpSummary.last7Days.map((day) => {
              const barPct = day.earned > 0 ? Math.max(12, Math.round((day.earned / maxDayXp) * 100)) : 4;
              return (
                <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] font-mono text-[var(--mut)]">
                    {day.net !== 0 ? (day.net > 0 ? `+${day.net}` : day.net) : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      title={`${day.date}: +${day.earned} earned, ${day.penalties} penalties`}
                      className={`w-full rounded-t-lg transition-all ${
                        day.earned > 0 ? 'bg-[#0a63e8]' : 'bg-[var(--gray)]'
                      }`}
                      style={{ height: `${barPct}%` }}
                    />
                  </div>
                  <span className="mono-label text-[10px] text-[var(--mut)]">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Best Streaks Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-2xl bg-[#0b0d12] text-white p-3.5">
          <span className="mono-label text-[#d6ff4d] flex items-center gap-1 text-[10px]">
            <Flame className="w-3 h-3" />
            Study Streak
          </span>
          <b className="block text-xl font-semibold mt-1">{studyStreak.best}d best</b>
          <span className="text-[11px] text-white/70">Current: {studyStreak.current}d</span>
        </div>

        {topHabitStreaks.map((hs) => (
          <div
            key={hs.id}
            className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3.5"
          >
            <span className="mono-label text-[var(--mut)] flex items-center gap-1 text-[10px] truncate">
              <Award className="w-3 h-3 shrink-0" />
              <span className="truncate">{hs.type === 'avoid' ? 'Clean' : 'Build'}</span>
            </span>
            <p className="text-xs font-medium truncate mt-0.5">{hs.label}</p>
            <b className="block text-lg font-semibold mt-0.5">{hs.best}d best</b>
          </div>
        ))}
      </div>
    </div>
  );
}
