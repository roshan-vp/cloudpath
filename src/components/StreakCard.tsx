import { Flame, Shield } from 'lucide-react';
import type { StreakStats } from '../lib/streaks';

interface StreakCardProps {
  stats: StreakStats;
  badDayActive: boolean;
  onToggleDone: () => void;
  onToggleBadDay: () => void;
  onUseWeeklyShield?: () => void;
}

export function StreakCard({
  stats,
  badDayActive,
  onToggleDone,
  onToggleBadDay,
  onUseWeeklyShield,
}: StreakCardProps) {
  const message = stats.checkedToday
    ? badDayActive
      ? 'Bad-day 10-min minimum logged. Streak protected.'
      : 'Nice. You showed up today.'
    : stats.missedYesterday
      ? 'You missed yesterday. Do 10 minutes now so you never miss twice.'
      : 'Start with just 10 minutes. That counts.';

  return (
    <div
      className="w-full rounded-[24px] p-6 text-white flex flex-col justify-between lg:row-span-2"
      style={{ background: 'linear-gradient(160deg, #2a93fb, #0b57d6)' }}
    >
      <div>
        <span className="mono-label opacity-90">Current streak</span>
        <div className="font-medium text-7xl sm:text-8xl tracking-[-0.06em] leading-none mt-2">
          {stats.current}
        </div>

        <div className="flex gap-6 my-4">
          <div>
            <b className="block font-medium text-2xl tracking-tight">{stats.best}</b>
            <span className="mono-label opacity-75">Best</span>
          </div>
          <div>
            <b className="block font-medium text-2xl tracking-tight">{stats.total}</b>
            <span className="mono-label opacity-75">Total days</span>
          </div>
        </div>

        <p className="text-sm opacity-95 min-h-[3rem]">{message}</p>

        <div className="flex gap-1.5 my-5">
          {stats.last7Days.map((day) => (
            <div key={day.date} className="flex-1 text-center text-[0.68rem] mono-label opacity-90">
              <div
                title={day.shielded ? `${day.date} (Shielded)` : day.date}
                className={`h-9 rounded-[10px] mb-1.5 transition flex items-center justify-center ${
                  day.done
                    ? 'bg-[#d6ff4d] text-[#0b0d12]'
                    : day.shielded
                      ? 'bg-sky-200/90 text-[#0b0d12]'
                      : 'bg-white/20'
                } ${day.isToday ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1569e3]' : ''}`}
              >
                {day.shielded && <Shield className="w-3.5 h-3.5" aria-hidden="true" />}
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
              : 'bg-[#d6ff4d] text-[#0b0d12] hover:brightness-95'
          }`}
        >
          {stats.checkedToday ? 'Done today ✓ Tap to undo' : 'Mark today as done'}
        </button>

        <button
          type="button"
          onClick={onToggleBadDay}
          className={`w-full py-2.5 px-4 rounded-full mono-label text-xs inline-flex items-center justify-center gap-1.5 border transition ${
            badDayActive
              ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12]'
              : 'border-white/40 text-white hover:bg-white/10'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          {badDayActive ? 'Bad-day 10 min mode ON' : 'Bad day? Shrink goal to 10 min'}
        </button>

        {stats.canUseShield && onUseWeeklyShield ? (
          <button
            type="button"
            onClick={onUseWeeklyShield}
            className="w-full py-2 px-4 rounded-full mono-label text-[11px] inline-flex items-center justify-center gap-1.5 bg-white/15 hover:bg-white/25 text-white transition"
          >
            <Shield className="w-3.5 h-3.5" />
            Use free weekly Streak Shield
          </button>
        ) : (
          <div className="text-center text-[11px] text-white/75 flex items-center justify-center gap-1 pt-0.5">
            <Shield className="w-3 h-3" />
            {stats.shieldUsedThisWeek ? 'Weekly shield used' : '1 free streak shield/week'}
          </div>
        )}
      </div>
    </div>
  );
}
