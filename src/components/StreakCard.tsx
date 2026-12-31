import { Lock, Play, Shield, Snowflake, Volume2, VolumeX, X } from 'lucide-react';
import {
  type StreakStats,
  type WeeklyFreezeThresholdHours,
} from '../lib/streaks';

function StreakFlameSvg({
  ignited,
  className = 'w-20 h-24',
}: {
  ignited: boolean;
  className?: string;
}) {
  if (!ignited) {
    return (
      <svg viewBox="0 0 80 96" className={className} aria-hidden="true">
        <path
          d="M42 10c2 14-12 22-14 35-1 7 2 14 7 19-9-2-17-10-18-21-5 7-7 15-5 24 3 13 15 22 29 22 15 0 27-11 27-27 0-17-11-31-26-52z"
          fill="#475569"
          opacity="0.72"
        />
        <path
          d="M42 46c6 8 9 15 7 23-2 7-7 11-12 11s-10-4-11-10c-1-7 4-14 16-24z"
          fill="#94a3b8"
          opacity="0.45"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 80 96" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="cpFlameOuter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d6ff4d" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f97316" />
        </linearGradient>
        <linearGradient id="cpFlameInner" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffedd5" />
          <stop offset="45%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <path
        d="M41 6c4 16-14 25-15 41-1 6 1 11 4 15-6-3-10-9-11-17-6 7-9 16-7 26 3 14 15 22 29 22 16 0 28-12 28-29 0-18-11-34-28-58z"
        fill="url(#cpFlameOuter)"
      />
      <path
        d="M41 28c6 12-5 20-5 31 0 7 4 13 9 16-10 3-19-4-20-14-1-10 6-20 16-33z"
        fill="url(#cpFlameInner)"
      />
      <path
        d="M41 53c5 6 7 12 5 18-1 5-5 8-9 8s-8-3-9-8c-1-6 4-11 13-18z"
        fill="#fffbeb"
      />
    </svg>
  );
}

interface StreakCardProps {
  stats: StreakStats;
  soundMuted: boolean;
  onToggleSound: () => void;
  onChangeFreezeThreshold: (hours: WeeklyFreezeThresholdHours) => void;
  onToggleDone: () => void;
  onStartLateNightRescue?: () => void;
  onUseWeeklyShield?: () => void;
}

export function StreakCard({
  stats,
  soundMuted,
  onToggleSound,
  onChangeFreezeThreshold,
  onToggleDone,
  onStartLateNightRescue,
  onUseWeeklyShield,
}: StreakCardProps) {
  const dailyGoalMins = stats.dailyTargetMinutes;
  const pct = Math.min(100, Math.round((stats.todayFocusMinutes / dailyGoalMins) * 100));
  const minsRemaining = Math.max(0, dailyGoalMins - stats.todayFocusMinutes);
  const lateNightMinsRemaining = Math.max(0, 10 - stats.lateNightTodayMinutes);
  const canRescueAfter11 = stats.lateNightWindowOpen && stats.todayFocusMinutes < dailyGoalMins;

  const message = stats.checkedToday
    ? stats.savedByLateNightFallback
      ? 'Saved via 10m late-night timer work (after 11:00 PM). Flame lit!'
      : '2+ hours of timer work logged today. Flame lit!'
    : stats.missedYesterday
      ? stats.canUseShield
        ? `Missed yesterday — your ${stats.weeklyAvgHours}h/day avg earned a Freeze!`
        : stats.shieldUsedThisWeek
          ? `Yesterday protected by Streak Freeze. Log ${minsRemaining}m today!`
          : `Missed yesterday (weekly avg ${stats.weeklyAvgHours}h < ${stats.weeklyAvgHoursRequired}h). Complete ${minsRemaining}m today.`
      : canRescueAfter11
        ? `After 11:00 PM rescue unlocked: log ${lateNightMinsRemaining > 0 ? `${lateNightMinsRemaining}m` : '10m'} timer work now to save today's streak.`
        : minsRemaining > 0
          ? `${minsRemaining}m more on Focus Timer or Stopwatch to ignite today's 2h streak.`
          : '2h target reached — ignite today!';

  return (
    <div
      className="w-full rounded-[24px] p-6 text-white flex flex-col justify-between lg:row-span-2"
      style={{ background: 'linear-gradient(160deg, #2a93fb, #0b57d6)' }}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="mono-label opacity-90">Verified Timer Streak</span>
            <div className="flex items-end gap-3 mt-1.5">
              <div className="font-medium text-7xl sm:text-8xl tracking-[-0.06em] leading-none">
                {stats.current}
              </div>
              <div className={stats.checkedToday ? 'cp-flame-flicker pb-1' : 'opacity-80 pb-1'}>
                <StreakFlameSvg ignited={stats.checkedToday} className="w-12 h-14" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundMuted ? 'Unmute streak sound' : 'Mute streak sound'}
              aria-label={soundMuted ? 'Unmute streak sound' : 'Mute streak sound'}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
            >
              {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="flex gap-6 my-3.5">
          <div>
            <b className="block font-medium text-2xl tracking-tight">{stats.best}</b>
            <span className="mono-label opacity-75">Best</span>
          </div>
          <div>
            <b className="block font-medium text-2xl tracking-tight">{stats.total}</b>
            <span className="mono-label opacity-75">Total days</span>
          </div>
          <div>
            <b className="block font-medium text-2xl tracking-tight">{stats.weeklyAvgHours}h</b>
            <span className="mono-label opacity-75">7d Avg/day</span>
          </div>
        </div>

        {/* Today's 2-Hour Verified Progress Bar */}
        <div className="rounded-2xl bg-[#04286e]/40 border border-white/15 p-3 space-y-1.5 mb-3">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span>
              Today: {stats.todayFocusMinutes}m / {dailyGoalMins}m
            </span>
            <span className="text-[#d6ff4d] font-semibold">{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#d6ff4d] to-[#fbbf24] transition-all duration-300"
              style={{ width: `${Math.max(stats.todayFocusMinutes > 0 ? 4 : 0, pct)}%` }}
            />
          </div>
        </div>

        <p className="text-xs sm:text-sm opacity-95 min-h-[2.5rem] leading-snug">{message}</p>

        {/* 7-Day Strip with Frosted Ice Freeze Pills */}
        <div className="flex gap-1.5 my-4">
          {stats.last7Days.map((day) => (
            <div key={day.date} className="flex-1 text-center text-[0.68rem] mono-label opacity-90">
              <div
                title={
                  day.shielded
                    ? `${day.date} · Frozen by weekly avg`
                    : `${day.date} · ${day.minutes}m logged`
                }
                className={`h-9 rounded-[10px] mb-1.5 transition flex items-center justify-center ${
                  day.shielded ? 'bg-gradient-to-br from-sky-200 to-cyan-400 text-[#0b0d12] cp-ice-shimmer' : 'bg-white/20'
                } ${day.isToday ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1569e3]' : ''}`}
              >
                {day.shielded ? (
                  <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
                ) : day.done ? (
                  <X
                    className="w-5 h-5 text-[#ef4444] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                ) : null}
              </div>
              {day.label}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={onToggleDone}
          className={`w-full py-3.5 px-5 rounded-full mono-label font-semibold transition ${
            stats.checkedToday
              ? 'bg-white text-[#0b0d12] hover:bg-white/90'
              : stats.todayFocusMinutes >= dailyGoalMins
                ? 'bg-[#d6ff4d] text-[#0b0d12] hover:brightness-95'
                : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          {stats.checkedToday
            ? stats.savedByLateNightFallback
              ? '10m Late-Night Save ✓'
              : '2h Streak Lit ✓'
            : stats.todayFocusMinutes >= dailyGoalMins
              ? 'Ignite Today’s Streak 🔥'
              : canRescueAfter11 && stats.lateNightTodayMinutes >= 10
                ? 'Ignite 10m After-11PM Save 🔥'
                : `Log ${minsRemaining}m timer work to ignite`}
        </button>

        {/* Late-Night 10m Rescue Gate (Only Permissible After 11:00 PM) */}
        {!stats.checkedToday && (
          <div className="rounded-2xl bg-[#04286e]/40 border border-white/15 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
            {canRescueAfter11 ? (
              <>
                <span className="text-white/95 font-medium">
                  11 PM+ 10m rescue: <b className="text-[#d6ff4d] tabular-nums">{stats.lateNightTodayMinutes}/10m</b>
                </span>
                {onStartLateNightRescue && stats.lateNightTodayMinutes < 10 && (
                  <button
                    type="button"
                    onClick={onStartLateNightRescue}
                    className="shrink-0 px-2.5 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-95 transition"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    Start 10m
                  </button>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-white/75">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                10m streak rescue only allowed after 11:00 PM
              </span>
            )}
          </div>
        )}

        {/* Earned Streak Freeze Status + Weekly Avg Gate Selector */}
        <div className="rounded-2xl bg-[#04286e]/40 border border-white/15 px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 text-white/90 font-medium">
              <Shield className="w-3.5 h-3.5 text-[#7cc6ff]" />
              {stats.shieldUsedThisWeek
                ? 'Weekly Freeze used'
                : stats.freezeQualified
                  ? 'Freeze Armed ❄️'
                  : `Freeze locked (< ${stats.weeklyAvgHoursRequired}h avg)`}
            </span>
            <div className="inline-flex rounded-full bg-black/25 p-0.5 text-[10px] font-mono">
              {([1, 1.5] as WeeklyFreezeThresholdHours[]).map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => onChangeFreezeThreshold(hrs)}
                  title={`Require ${hrs}h/day weekly average to earn Streak Freeze`}
                  className={`px-1.5 py-0.5 rounded-full transition ${
                    stats.weeklyAvgHoursRequired === hrs
                      ? 'bg-[#d6ff4d] text-[#0b0d12] font-semibold'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {hrs}h+
                </button>
              ))}
            </div>
          </div>

          {stats.canUseShield && onUseWeeklyShield && (
            <button
              type="button"
              onClick={onUseWeeklyShield}
              className="w-full py-1.5 px-3 rounded-full mono-label text-[10px] inline-flex items-center justify-center gap-1.5 bg-[#7cc6ff] text-[#0b0d12] font-semibold hover:brightness-105 transition"
            >
              <Snowflake className="w-3 h-3" />
              Apply Earned Streak Freeze for yesterday
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
