import { useEffect, useState } from 'react';
import { Check, Shield, Snowflake, Volume2, VolumeX, X } from 'lucide-react';
import type { StreakStats } from '../lib/streaks';
import {
  isStreakSoundMuted,
  playStreakCelebrationSound,
  setStreakSoundMuted,
} from '../lib/streakSound';

export function StreakFlameSvg({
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
      {/* Outer bright gold/lime layer */}
      <path
        d="M41 6c4 16-14 25-15 41-1 6 1 11 4 15-6-3-10-9-11-17-6 7-9 16-7 26 3 14 15 22 29 22 16 0 28-12 28-29 0-18-11-34-28-58z"
        fill="url(#cpFlameOuter)"
      />
      {/* Mid fiery orange layer */}
      <path
        d="M41 28c6 12-5 20-5 31 0 7 4 13 9 16-10 3-19-4-20-14-1-10 6-20 16-33z"
        fill="url(#cpFlameInner)"
      />
      {/* Hot core */}
      <path
        d="M41 53c5 6 7 12 5 18-1 5-5 8-9 8s-8-3-9-8c-1-6 4-11 13-18z"
        fill="#fffbeb"
      />
    </svg>
  );
}

interface StreakCelebrationModalProps {
  open: boolean;
  variant: 'ignite' | 'freeze';
  stats: StreakStats;
  onClose: () => void;
}

export function StreakCelebrationModal({
  open,
  variant,
  stats,
  onClose,
}: StreakCelebrationModalProps) {
  const [muted, setMuted] = useState<boolean>(() => isStreakSoundMuted());

  useEffect(() => {
    if (!open) return;
    playStreakCelebrationSound(variant);
  }, [open, variant]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isFreeze = variant === 'freeze';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFreeze ? 'Streak freeze protection' : 'Streak ignited celebration'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div
        key={variant}
        className="relative w-full max-w-md rounded-[32px] bg-[#0b0d12] text-white border border-white/15 shadow-2xl px-6 py-7 flex flex-col items-center text-center overflow-hidden"
      >
        {/* Ambient radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl opacity-30"
          style={{
            background: isFreeze
              ? 'radial-gradient(circle, #38bdf8 0%, transparent 70%)'
              : 'radial-gradient(circle, #d6ff4d 0%, #f97316 45%, transparent 72%)',
          }}
        />

        {/* Top Sound & Close Bar */}
        <div className="relative z-10 w-full flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setStreakSoundMuted(next);
              if (!next) playStreakCelebrationSound(variant);
            }}
            aria-label={muted ? 'Unmute streak sound' : 'Mute streak sound'}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/80 transition"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <span className="mono-label text-[10px] px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/80">
            {isFreeze ? 'Weekly Avg Freeze Armed' : '2h Timer Verified'}
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close celebration"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/80 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Center Flame + Sparks (modeled on main_(1).mp4) */}
        <div className="relative z-10 mt-2 mb-3 flex items-center justify-center">
          {!isFreeze && (
            <>
              <span className="cp-spark-1 absolute -top-2 left-6 w-2 h-2 rounded-full bg-[#d6ff4d]" />
              <span className="cp-spark-2 absolute -top-4 right-5 w-1.5 h-3 rounded-full bg-[#fbbf24]" />
              <span className="cp-spark-3 absolute top-1 left-12 w-1.5 h-1.5 rounded-full bg-[#f97316]" />
            </>
          )}

          {isFreeze ? (
            <div className="relative flex items-center justify-center">
              <div className="cp-flame-ignite">
                <StreakFlameSvg ignited={true} className="w-24 h-28 opacity-90" />
              </div>
              <div className="absolute -bottom-1 -right-2 w-11 h-11 rounded-full bg-gradient-to-br from-[#7cc6ff] to-[#0284c7] border-2 border-[#0b0d12] flex items-center justify-center shadow-lg cp-ice-shimmer">
                <Snowflake className="w-5 h-5 text-white" aria-hidden="true" />
              </div>
            </div>
          ) : (
            <div className="cp-flame-ignite">
              <div className="cp-flame-flicker">
                <StreakFlameSvg ignited={true} className="w-24 h-28" />
              </div>
            </div>
          )}
        </div>

        {/* Rolling Counter */}
        <div className="relative z-10 cp-digit-in">
          <div
            className={`text-6xl sm:text-7xl font-bold tracking-[-0.05em] leading-none tabular-nums bg-clip-text text-transparent ${
              isFreeze
                ? 'bg-gradient-to-b from-[#7cc6ff] to-[#38bdf8]'
                : 'bg-gradient-to-b from-[#d6ff4d] via-[#fbbf24] to-[#f97316]'
            }`}
          >
            {stats.current}
          </div>
          <p
            className={`mt-1.5 text-base font-semibold tracking-tight ${
              isFreeze ? 'text-[#7cc6ff]' : 'text-[#fb923c]'
            }`}
          >
            {isFreeze ? 'day streak protected!' : 'day streak'}
          </p>
        </div>

        {/* 7-Day Strip Card */}
        <div className="relative z-10 w-full mt-5 rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
          <div className="grid grid-cols-7 gap-1.5">
            {stats.last7Days.map((day) => (
              <div key={day.date} className="flex flex-col items-center gap-1.5">
                <span
                  className={`mono-label text-[10px] ${
                    day.isToday
                      ? 'text-[#d6ff4d] font-semibold'
                      : day.shielded
                        ? 'text-[#7cc6ff] font-semibold'
                        : 'text-white/60'
                  }`}
                >
                  {day.label}
                </span>
                <div
                  title={`${day.date} · ${day.minutes}m`}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
                    day.done
                      ? `bg-gradient-to-br from-[#d6ff4d] to-[#f59e0b] text-[#0b0d12] ${
                          day.isToday ? 'cp-day-pop ring-2 ring-[#d6ff4d]/50' : ''
                        }`
                      : day.shielded
                        ? 'bg-gradient-to-br from-[#7cc6ff] to-[#0284c7] text-white cp-ice-shimmer cp-day-pop'
                        : 'bg-white/10 text-white/30'
                  }`}
                >
                  {day.done ? (
                    <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                  ) : day.shielded ? (
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs text-white/80 leading-relaxed border-t border-white/10 pt-2.5">
            {isFreeze ? (
              <>
                Your <strong className="text-[#7cc6ff]">{stats.weeklyAvgHours}h/day</strong>{' '}
                weekly timer average earned an automatic Streak Freeze for missing one day.
              </>
            ) : (
              <>
                <strong className="text-[#d6ff4d]">2+ hours</strong> of verified timer work logged
                today. Keep weekly avg ≥{' '}
                <strong className="text-white">{stats.weeklyAvgHoursRequired}h/day</strong> to
                keep your Freeze armed.
              </>
            )}
          </p>
        </div>

        {/* Continue CTA (Sky-Blue matching slow_07.png & Cloudpath) */}
        <button
          type="button"
          onClick={onClose}
          className="relative z-10 w-full mt-5 py-3.5 px-6 rounded-full bg-[#2a93fb] hover:brightness-110 text-white mono-label text-xs font-semibold tracking-wider shadow-lg transition"
        >
          CONTINUE
        </button>
      </div>
    </div>
  );
}
