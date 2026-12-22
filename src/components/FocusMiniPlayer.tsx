import { Maximize2, Pause, PictureInPicture2, Play } from 'lucide-react';
import { getWheelSweepMetrics, type PersistedTimerState } from '../lib/focusTimerState';
import { getPhaseAccentHex, getPhaseLabel } from '../hooks/useFocusEngine';
import { supportsAnyPip } from '../lib/pipMiniPlayer';
import type { Task } from '../types';

interface FocusMiniPlayerProps {
  visible: boolean;
  timerState: PersistedTimerState;
  timeText: string;
  stopwatchText: string;
  secondsLeft: number;
  elapsedMs: number;
  linkedTask: Task | null;
  pipOpen: boolean;
  onTogglePlayPause: () => void;
  onExpand: () => void;
  onTogglePip: () => void;
}

const MINI_R = 16;
const MINI_C = 2 * Math.PI * MINI_R;

export function FocusMiniPlayer({
  visible,
  timerState,
  timeText,
  stopwatchText,
  secondsLeft,
  elapsedMs,
  linkedTask,
  pipOpen,
  onTogglePlayPause,
  onExpand,
  onTogglePip,
}: FocusMiniPlayerProps) {
  if (!visible) return null;

  const isStopwatch = timerState.activeTab === 'stopwatch';
  const running = isStopwatch ? timerState.swRunning : timerState.timerRunning;
  const metrics = getWheelSweepMetrics(timerState, secondsLeft, elapsedMs);
  const accentHex = getPhaseAccentHex(timerState.activeTab, timerState.phase);
  const phaseLabel = getPhaseLabel(timerState.activeTab, timerState.phase);
  const dashOffset = MINI_C * (1 - metrics.fraction);
  const clockText = isStopwatch ? stopwatchText.slice(0, 5) : timeText;

  return (
    <aside
      aria-label="Floating focus mini player"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[75] max-w-[calc(100vw-2rem)] rounded-full border border-white/15 bg-[#0b0d12]/95 text-white shadow-[0_18px_45px_rgba(0,0,0,0.45)] backdrop-blur-xl pl-2.5 pr-2 py-2 flex items-center gap-3 cp-wheel-enter"
    >
      {/* Mini Circular Progress Wheel */}
      <button
        type="button"
        onClick={onExpand}
        title="Expand to full-screen wheel"
        className="relative w-10 h-10 shrink-0 flex items-center justify-center rounded-full hover:scale-105 transition-transform"
      >
        <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90" aria-hidden="true">
          <circle
            cx="20"
            cy="20"
            r={MINI_R}
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="3.2"
          />
          <circle
            cx="20"
            cy="20"
            r={MINI_R}
            fill="none"
            stroke={accentHex}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={MINI_C}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 220ms linear' }}
          />
        </svg>
        <span
          className="absolute w-2 h-2 rounded-full"
          style={{ backgroundColor: accentHex }}
        />
      </button>

      {/* Time & Active Task */}
      <button
        type="button"
        onClick={onExpand}
        className="min-w-0 text-left pr-1"
        title="Return to full-screen focus wheel"
      >
        <div className="flex items-baseline gap-2">
          <span className="font-semibold text-base tabular-nums tracking-tight leading-none">
            {clockText}
          </span>
          <span
            className="mono-label text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: accentHex }}
          >
            {phaseLabel}
          </span>
        </div>
        <p className="text-[11px] text-white/65 truncate max-w-[140px] sm:max-w-[180px] mt-0.5">
          {linkedTask?.title || 'Deep Work Session'}
        </p>
      </button>

      {/* Controls */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onTogglePlayPause}
          aria-label={running ? 'Pause timer' : 'Resume timer'}
          title={running ? 'Pause' : 'Resume'}
          className="w-9 h-9 rounded-full flex items-center justify-center text-[#0b0d12] transition hover:brightness-95"
          style={{ backgroundColor: accentHex }}
        >
          {running ? (
            <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
          )}
        </button>

        {supportsAnyPip() && (
          <button
            type="button"
            onClick={onTogglePip}
            aria-label="Pop out floating browser mini player"
            title="Pop out floating Picture-in-Picture mini player across browser tabs"
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
              pipOpen
                ? 'border-[#d6ff4d] bg-[#d6ff4d]/15 text-[#d6ff4d]'
                : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
            }`}
          >
            <PictureInPicture2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onExpand}
          aria-label="Expand to full screen"
          title="Expand to full screen"
          className="w-9 h-9 rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/15 flex items-center justify-center transition"
        >
          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
