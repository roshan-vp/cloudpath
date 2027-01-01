import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  AudioLines,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Flag,
  ListTodo,
  Lock,
  Maximize2,
  NotebookPen,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AMBIENT_PRESETS } from '../lib/ambientAudio';
import type { FocusQuote } from '../lib/focusQuotes';
import {
  canMinimizeFullscreen,
  canPauseTimer,
  canStopOrResetTimer,
  DAILY_EMERGENCY_LIMIT,
  getWheelSweepMetrics,
  isBreakPhase,
  isHardFocusLocked,
  type PersistedTimerState,
  type TimerPhase,
} from '../lib/focusTimerState';
import type { useAmbientAudio } from '../hooks/useAmbientAudio';
import { getPhaseAccentHex, getPhaseLabel, type TimerSyncStatus } from '../hooks/useFocusEngine';
import { supportsAnyPip } from '../lib/pipMiniPlayer';
import type { Task } from '../types';
import { HoldToConfirmButton } from './MotionPrimitives';

interface FocusFullscreenOverlayProps {
  open: boolean;
  timerState: PersistedTimerState;
  timeText: string;
  secondsLeft: number;
  elapsedMs?: number;
  stopwatchText?: string;
  savingSw?: boolean;
  linkedTask: Task | null;
  activeQuote: FocusQuote;
  pipOpen: boolean;
  emergenciesRemaining?: number;
  syncStatus?: TimerSyncStatus;
  ambient?: ReturnType<typeof useAmbientAudio>;
  onPauseResume: () => void;
  onStop: () => void;
  onEmergencyExit?: () => void;
  onSkipBreak: () => void;
  onAddOneMinuteBreak?: () => void;
  onSelectPhase: (phase: TimerPhase) => void;
  onChangeLongBreakInterval: (interval: number) => void;
  onToggleSound?: () => void;
  onRecordDistraction?: () => void;
  onMinimize: () => void;
  onCycleQuote: () => void;
  onTogglePip: () => void;
  onSwStartPause?: () => void;
  onSwLap?: () => void;
  onSwReset?: () => void;
  onSwLog?: () => void;
  onToggleSubtask?: (task: Task, subtaskId: string) => Promise<unknown>;
  onCompleteLinkedTask?: (taskId: string) => Promise<unknown>;
  onParkThought?: (thought: string, linkedTask: Task | null) => Promise<void>;
}

const OUTER_RADIUS = 142;
const OUTER_CIRCUMFERENCE = 2 * Math.PI * OUTER_RADIUS;
const TICK_COUNT = 60;
const TICKS = Array.from({ length: TICK_COUNT }, (_, idx) => idx);

function formatEndClockTime(endAtMs: number): string {
  if (!endAtMs || endAtMs <= 0) return '';
  return new Date(endAtMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function FocusFullscreenOverlay({
  open,
  timerState,
  timeText,
  secondsLeft,
  elapsedMs = 0,
  stopwatchText = '00:00.0',
  savingSw = false,
  linkedTask,
  activeQuote,
  pipOpen,
  emergenciesRemaining = DAILY_EMERGENCY_LIMIT,
  syncStatus = 'local',
  ambient,
  onPauseResume,
  onStop,
  onEmergencyExit,
  onSkipBreak,
  onAddOneMinuteBreak,
  onSelectPhase,
  onChangeLongBreakInterval,
  onToggleSound,
  onRecordDistraction,
  onMinimize,
  onCycleQuote,
  onTogglePip,
  onSwStartPause,
  onSwLap,
  onSwReset,
  onSwLog,
  onToggleSubtask,
  onCompleteLinkedTask,
  onParkThought,
}: FocusFullscreenOverlayProps) {
  const [thought, setThought] = useState('');
  const [savingThought, setSavingThought] = useState(false);
  const [parkedConfirm, setParkedConfirm] = useState(false);
  const [completingTask, setCompletingTask] = useState(false);
  const [togglingSubId, setTogglingSubId] = useState<string | null>(null);
  const [hardBlockNotice, setHardBlockNotice] = useState(false);
  const [padOpen, setPadOpen] = useState(false);
  const [soundscapeOpen, setSoundscapeOpen] = useState(false);
  const thoughtInputRef = useRef<HTMLInputElement | null>(null);

  const isStopwatch = timerState.activeTab === 'stopwatch';
  const hardLocked = isHardFocusLocked(timerState);
  const canPause = canPauseTimer(timerState);
  const canStop = canStopOrResetTimer(timerState);
  const canMinimize = canMinimizeFullscreen(timerState);
  const metrics = getWheelSweepMetrics(timerState, secondsLeft, elapsedMs);

  const accentHex = getPhaseAccentHex(timerState.activeTab, timerState.phase);
  const phaseLabel = getPhaseLabel(timerState.activeTab, timerState.phase);
  const isBreak = !isStopwatch && isBreakPhase(timerState.phase);
  const accentGlow =
    timerState.phase === 'long_break' && !isStopwatch
      ? 'rgba(167, 139, 250, 0.25)'
      : isStopwatch || isBreak
        ? 'rgba(91, 197, 255, 0.22)'
        : 'rgba(214, 255, 77, 0.22)';

  const outerOffset = OUTER_CIRCUMFERENCE * (1 - metrics.fraction);
  const endsAtText =
    !isStopwatch && timerState.timerRunning ? formatEndClockTime(timerState.endAtMs) : '';

  const interval = Math.max(2, timerState.longBreakInterval || 4);
  const cyclesCompletedInSet = timerState.sessionCounts.focus % interval;
  const cyclesUntilLong = interval - cyclesCompletedInSet;
  const cycleDots = Array.from({ length: interval }, (_, idx) => idx < cyclesCompletedInSet);

  // Keyboard shortcuts (Esc minimize/block, Space play/pause, 1/2/3 phase switch when unlocked)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (soundscapeOpen) {
          setSoundscapeOpen(false);
          return;
        }
        if (padOpen) {
          setPadOpen(false);
          return;
        }
        if (hardLocked) {
          e.preventDefault();
          setHardBlockNotice(true);
          return;
        }
        if (canMinimize) {
          onMinimize();
          if (document.fullscreenElement) {
            void document.exitFullscreen?.().catch(() => {});
          }
        }
        return;
      }

      if (isTypingTarget(e.target)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (isStopwatch) {
          onSwStartPause?.();
        } else if (canPause) {
          onPauseResume();
        } else {
          setHardBlockNotice(true);
        }
        return;
      }

      if (!isStopwatch && !hardLocked) {
        if (e.key === '1') onSelectPhase('work');
        else if (e.key === '2') onSelectPhase('short_break');
        else if (e.key === '3') onSelectPhase('long_break');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    hardLocked,
    canMinimize,
    canPause,
    isStopwatch,
    onMinimize,
    onPauseResume,
    onSwStartPause,
    onSelectPhase,
    padOpen,
    soundscapeOpen,
  ]);

  useEffect(() => {
    if (!hardBlockNotice) return;
    const id = window.setTimeout(() => setHardBlockNotice(false), 3200);
    return () => window.clearTimeout(id);
  }, [hardBlockNotice]);

  // Guard tab close/reload while Hard Mode Focus is actively locked
  useEffect(() => {
    if (!open || !hardLocked) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [open, hardLocked]);

  if (!open) return null;

  const subtasks = linkedTask?.subtasks ?? [];
  const elapsedSecs = Math.floor(elapsedMs / 1000);

  const [minsPart, secsPart] = (isStopwatch ? stopwatchText.slice(0, 5) : timeText).split(':');

  const handleMinimizeClick = () => {
    if (!canMinimize) return;
    onMinimize();
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleEnterBrowserFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      }
    } catch {
      // ignore fullscreen denial
    }
  };

  const openDistractionPad = () => {
    setPadOpen(true);
    window.setTimeout(() => thoughtInputRef.current?.focus(), 60);
  };

  const handleParkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = thought.trim();
    if (!trimmed || !onParkThought) return;
    setSavingThought(true);
    try {
      await onParkThought(trimmed, linkedTask);
      onRecordDistraction?.();
      setThought('');
      setParkedConfirm(true);
      window.setTimeout(() => setParkedConfirm(false), 2200);
    } finally {
      setSavingThought(false);
    }
  };

  const handleCompleteTask = async () => {
    if (!linkedTask || !onCompleteLinkedTask) return;
    setCompletingTask(true);
    try {
      await onCompleteLinkedTask(linkedTask.id);
    } finally {
      setCompletingTask(false);
    }
  };

  const phaseTabs: Array<{
    id: TimerPhase;
    label: string;
    count: number;
  }> = [
    { id: 'work', label: 'Focus', count: timerState.sessionCounts.focus },
    { id: 'short_break', label: 'Short Break', count: timerState.sessionCounts.shortBreak },
    { id: 'long_break', label: 'Long Break', count: timerState.sessionCounts.longBreak },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        hardLocked
          ? 'Hard mode full-screen focus timer'
          : isStopwatch
            ? 'Full-screen stopwatch session'
            : 'Full-screen focus timer'
      }
      className="fixed inset-0 z-[90] overflow-y-auto bg-[#07090d] text-white flex flex-col justify-between px-4 py-5 sm:px-8 sm:py-7"
    >
      {/* Ambient Radial Aura Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-all duration-700"
        style={{
          background:
            timerState.phase === 'long_break' && !isStopwatch
              ? 'radial-gradient(circle at 50% 42%, rgba(167,139,250,0.16), transparent 62%)'
              : isStopwatch || isBreak
                ? 'radial-gradient(circle at 50% 42%, rgba(91,197,255,0.14), transparent 62%)'
                : 'radial-gradient(circle at 50% 42%, rgba(214,255,77,0.11), transparent 62%)',
        }}
      />

      {/* Top Row: Corner Controls + Centered Phase Pill Bar */}
      <header className="relative z-30 max-w-6xl w-full mx-auto flex flex-col items-center gap-3">
        <div className="w-full flex flex-wrap items-center justify-between gap-2 relative z-30">
          <div className="flex flex-wrap items-center gap-2">
            {hardLocked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d6ff4d]/35 bg-[#d6ff4d]/15 px-3 py-1.5 mono-label text-[11px] font-semibold text-[#d6ff4d]">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Hard Mode · No Exit
              </span>
            ) : (
              <button
                type="button"
                onClick={handleMinimizeClick}
                className="rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/15 px-3.5 py-1.5 mono-label text-[11px] font-medium text-white/90 inline-flex items-center gap-1.5 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Dashboard <span className="text-white/50 hidden sm:inline">(Esc)</span>
              </button>
            )}

            {syncStatus === 'live' && (
              <span
                title="Synced live across your desktop and mobile sessions"
                className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 mono-label text-[10px] text-emerald-300 inline-flex items-center gap-1.5"
              >
                <Radio className="w-2.5 h-2.5" aria-hidden="true" />
                Cross-device live
              </span>
            )}

            {hardBlockNotice && (
              <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 mono-label text-[11px] text-amber-200">
                Locked until Break begins
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 relative">
            {ambient && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSoundscapeOpen((v) => !v)}
                  title="Ambient focus soundscape"
                  aria-expanded={soundscapeOpen}
                  className={`rounded-full border px-3 py-1.5 mono-label text-[11px] inline-flex items-center gap-1.5 transition ${
                    ambient.mode !== 'off'
                      ? 'border-[#d6ff4d]/50 bg-[#d6ff4d]/15 text-[#d6ff4d]'
                      : 'border-white/15 bg-white/[0.06] hover:bg-white/15 text-white/85'
                  }`}
                >
                  <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {ambient.mode === 'off'
                      ? 'Soundscape'
                      : AMBIENT_PRESETS.find((p) => p.id === ambient.mode)?.label ?? ambient.mode}
                  </span>
                </button>

                {soundscapeOpen && (
                  <div
                    role="region"
                    aria-label="Ambient soundscape controls"
                    className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/15 bg-[#11151d]/95 backdrop-blur-xl p-3.5 shadow-2xl space-y-3 text-left z-50 cp-menu-in origin-top-right"
                  >
                    <div className="flex items-center justify-between">
                      <span className="mono-label text-[10px] text-white/70">
                        Ambient Soundscape
                      </span>
                      <button
                        type="button"
                        onClick={() => setSoundscapeOpen(false)}
                        aria-label="Close soundscape menu"
                        className="text-white/50 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {AMBIENT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.desc}
                          onClick={() => ambient.setMode(preset.id)}
                          className={`px-2 py-1.5 rounded-xl mono-label text-[10px] transition text-center ${
                            ambient.mode === preset.id
                              ? 'bg-[#d6ff4d] text-[#07090d] font-semibold'
                              : 'bg-white/[0.06] text-white/80 hover:bg-white/15'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {ambient.mode !== 'off' && (
                      <div className="space-y-2 pt-1 border-t border-white/10">
                        <label className="flex items-center justify-between gap-2 text-[11px] text-white/80">
                          <span className="mono-label text-[10px]">Volume</span>
                          <input
                            type="range"
                            min={0.05}
                            max={1}
                            step={0.05}
                            aria-label="Fullscreen ambient volume"
                            value={ambient.volume}
                            onChange={(e) => ambient.setVolume(Number(e.target.value))}
                            className="w-32 accent-[#d6ff4d] cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-[11px] text-white/75 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={ambient.followTimer}
                            onChange={(e) => ambient.setFollowTimer(e.target.checked)}
                            className="accent-[#d6ff4d]"
                          />
                          Auto-pause when timer stops
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                title={timerState.soundEnabled ? 'Mute end chime' : 'Enable end chime'}
                aria-label={timerState.soundEnabled ? 'Mute end chime' : 'Enable end chime'}
                className="rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/15 p-2 text-white/80 transition"
              >
                {timerState.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-white/50" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={openDistractionPad}
              className={`rounded-full border px-3 py-1.5 mono-label text-[11px] inline-flex items-center gap-1.5 transition ${
                padOpen
                  ? 'border-[#d6ff4d]/60 bg-[#d6ff4d]/15 text-[#d6ff4d]'
                  : 'border-white/15 bg-white/[0.06] hover:bg-white/15 text-white/85'
              }`}
            >
              <ListTodo className="w-3.5 h-3.5" aria-hidden="true" />
              Note distraction
              {timerState.distractionsCount > 0 && (
                <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {timerState.distractionsCount}
                </span>
              )}
            </button>

            {!document.fullscreenElement && (
              <button
                type="button"
                onClick={handleEnterBrowserFullscreen}
                title="Expand to browser full screen"
                className="rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/15 p-2 text-white/80 transition"
                aria-label="Browser full screen"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Centered Top Segmented Pill Bar: Focus [0] | Short Break [0] | Long Break [0] */}
        {!isStopwatch ? (
          <div className="flex flex-col items-center gap-1.5">
            <div
              role="tablist"
              aria-label="Pomodoro phases"
              className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/15 bg-white/[0.06] backdrop-blur-xl p-1 shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
            >
              {phaseTabs.map((item) => {
                const isActive = timerState.phase === item.id;
                const itemAccent = getPhaseAccentHex('timer', item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    disabled={hardLocked}
                    onClick={() => onSelectPhase(item.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-2 transition ${
                      isActive
                        ? 'bg-white/15 text-white shadow-sm'
                        : 'text-white/65 hover:text-white/90 disabled:opacity-50 disabled:cursor-not-allowed'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums"
                      style={{
                        backgroundColor: isActive ? itemAccent : 'rgba(255,255,255,0.12)',
                        color: isActive ? '#07090d' : 'rgba(255,255,255,0.85)',
                      }}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 mono-label text-[10px] text-white/55">
              <span>
                Long break after every{' '}
                {!hardLocked ? (
                  <select
                    aria-label="Focus sessions before long break"
                    value={interval}
                    onChange={(e) => onChangeLongBreakInterval(Number(e.target.value))}
                    className="bg-white/10 text-white rounded-full px-2 py-0.5 border border-white/15 focus:outline-none cursor-pointer"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n} className="text-black">
                        {n}
                      </option>
                    ))}
                  </select>
                ) : (
                  <b className="text-white/85">{interval}</b>
                )}{' '}
                rounds
              </span>
              <span>·</span>
              <span>
                {cyclesUntilLong === 1
                  ? 'Long Break next'
                  : `${cyclesUntilLong} more until Long Break`}
              </span>
            </div>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] backdrop-blur-xl px-4 py-1.5 mono-label text-xs text-white/90">
            <Clock className="w-3.5 h-3.5 text-[#5bc5ff]" aria-hidden="true" />
            <span>Flowtime / Stopwatch</span>
            {timerState.swLaps.length > 0 && (
              <span className="rounded-full bg-[#5bc5ff] text-[#07090d] px-2 py-0.5 text-[10px] font-bold">
                {timerState.swLaps.length} laps
              </span>
            )}
          </div>
        )}
      </header>

      {/* Center Hero: Luminous Circular Chronograph Wheel + 3-Button Dock + Quote */}
      <main className="relative z-10 max-w-2xl w-full mx-auto my-auto py-4 flex flex-col items-center text-center cp-wheel-enter">
        <div className="relative w-[290px] h-[290px] sm:w-[350px] sm:h-[350px] flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-6 rounded-full cp-wheel-breathe pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${accentGlow} 0%, transparent 70%)`,
            }}
          />

          <svg
            viewBox="0 0 360 360"
            className="w-full h-full overflow-visible select-none"
            aria-hidden="true"
          >
            {/* 60-Tick Chronograph Bezel */}
            <g>
              {TICKS.map((tickIdx) => {
                const deg = tickIdx * 6;
                const isMajor = tickIdx % 5 === 0;
                const isLit = deg <= metrics.angleDeg + 0.5 && metrics.fraction > 0;
                return (
                  <line
                    key={tickIdx}
                    x1="180"
                    y1={isMajor ? 14 : 18}
                    x2="180"
                    y2={isMajor ? 25 : 23}
                    stroke={
                      isLit
                        ? accentHex
                        : isMajor
                          ? 'rgba(255,255,255,0.28)'
                          : 'rgba(255,255,255,0.12)'
                    }
                    strokeWidth={isMajor ? 2 : 1.1}
                    strokeLinecap="round"
                    transform={`rotate(${deg} 180 180)`}
                    style={{ transition: 'stroke 240ms ease' }}
                  />
                );
              })}
            </g>

            {/* Main Luminous Progress Ring */}
            <circle
              cx="180"
              cy="180"
              r={OUTER_RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.11)"
              strokeWidth="9.5"
            />
            <circle
              cx="180"
              cy="180"
              r={OUTER_RADIUS}
              fill="none"
              stroke={accentHex}
              strokeWidth="9.5"
              strokeLinecap="round"
              strokeDasharray={OUTER_CIRCUMFERENCE}
              strokeDashoffset={outerOffset}
              transform="rotate(-90 180 180)"
              style={{
                transition: 'stroke-dashoffset 220ms linear, stroke 300ms ease',
                filter: `drop-shadow(0 0 12px ${accentGlow})`,
              }}
            />

            {/* Rotating Orbital Marker Bead */}
            <g
              transform={`rotate(${metrics.angleDeg} 180 180)`}
              style={{ transition: 'transform 220ms linear' }}
            >
              <circle
                cx="180"
                cy={180 - OUTER_RADIUS}
                r="9"
                fill={accentHex}
                fillOpacity="0.26"
              />
              <circle
                cx="180"
                cy={180 - OUTER_RADIUS}
                r="5"
                fill="#ffffff"
                stroke={accentHex}
                strokeWidth="2.5"
              />
            </g>
          </svg>

          {/* Center Time Readout + Glass Status Pill + Cycle Dots */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-8 pointer-events-none">
            <div className="font-bold tracking-[-0.055em] leading-none tabular-nums text-[3.4rem] sm:text-[4.4rem] flex items-center select-none">
              <span>{minsPart}</span>
              <span className="text-white/45 mx-0.5">:</span>
              <span>{secsPart}</span>
            </div>

            {isStopwatch && (
              <span className="mono-label text-xs text-white/55 tabular-nums mt-1">
                .{stopwatchText.split('.')[1] ?? '0'}s
              </span>
            )}

            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] backdrop-blur-md px-3.5 py-1 text-xs font-medium text-white/90">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: accentHex,
                  boxShadow: `0 0 8px ${accentHex}`,
                }}
              />
              <span>{phaseLabel}</span>
            </div>

            {/* Cycle Dots (● ● ○ ○) for non-color progress */}
            {!isStopwatch && (
              <div
                className="mt-2 flex items-center gap-1.5"
                aria-label={`Cycle ${cyclesCompletedInSet} of ${interval}`}
              >
                {cycleDots.map((filled, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full transition ${
                      filled ? 'scale-110' : 'border border-white/35 bg-transparent'
                    }`}
                    style={filled ? { backgroundColor: accentHex } : undefined}
                  />
                ))}
              </div>
            )}

            {(endsAtText || linkedTask) && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 mono-label text-[10px] text-white/55">
                {endsAtText && <span>Ends at {endsAtText}</span>}
                {endsAtText && linkedTask && <span>·</span>}
                {linkedTask && (
                  <span className="text-white/80 max-w-[150px] truncate">{linkedTask.title}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Control Dock: Give up/Stop | Pause/Resume | Mini Player PiP + Break Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {isStopwatch ? (
            <>
              {onSwReset && (
                <HoldToConfirmButton
                  onConfirm={onSwReset}
                  holdMs={650}
                  holdLabel="Hold…"
                  title="Press and hold to reset stopwatch"
                  fillClassName="bg-white/25"
                  className="w-12 h-12 rounded-full border border-white/20 bg-white/[0.07] hover:bg-white/15 inline-flex items-center justify-center transition"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </HoldToConfirmButton>
              )}

              {onSwStartPause && (
                <button
                  type="button"
                  onClick={onSwStartPause}
                  className="px-8 py-3.5 rounded-full text-[#07090d] mono-label text-xs font-bold tracking-[0.14em] uppercase inline-flex items-center gap-2.5 shadow-[0_0_24px_rgba(91,197,255,0.35)] hover:brightness-105 transition"
                  style={{ backgroundColor: accentHex }}
                >
                  {timerState.swRunning ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                      PAUSE
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      RESUME
                    </>
                  )}
                </button>
              )}

              {supportsAnyPip() && (
                <button
                  type="button"
                  onClick={onTogglePip}
                  title="Pop out floating mini player across tabs"
                  aria-label="Pop out floating mini player"
                  className={`w-12 h-12 rounded-full border inline-flex items-center justify-center transition ${
                    pipOpen
                      ? 'border-[#d6ff4d] bg-[#d6ff4d]/20 text-[#d6ff4d]'
                      : 'border-white/20 bg-white/[0.07] hover:bg-white/15 text-white'
                  }`}
                >
                  <PictureInPicture2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              {onSwLap && (
                <button
                  type="button"
                  disabled={!timerState.swRunning}
                  onClick={onSwLap}
                  className="px-4 py-2.5 rounded-full border border-white/20 bg-white/[0.05] hover:bg-white/15 disabled:opacity-40 mono-label text-xs inline-flex items-center gap-1.5 transition"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  Lap
                </button>
              )}

              {onSwLog && elapsedSecs >= 10 && (
                <button
                  type="button"
                  disabled={savingSw}
                  onClick={onSwLog}
                  className="px-4 py-2.5 rounded-full bg-[#d6ff4d] text-[#07090d] mono-label text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  {savingSw ? 'Logging…' : 'Log Study'}
                </button>
              )}
            </>
          ) : (
            <>
              {/* Give Up / Stop Button (abandoned focus isn't counted per spec) */}
              {canStop && (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label={isBreak ? 'End break' : 'Give up session'}
                  title={
                    isBreak
                      ? 'End break'
                      : 'Give up (abandoned sessions do not count toward your Pomodoro cycle)'
                  }
                  className="w-12 h-12 rounded-full border border-white/20 bg-white/[0.07] hover:bg-white/15 inline-flex items-center justify-center transition"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              {/* Center Pause / Resume / Hard Lock Pill */}
              {canPause ? (
                <button
                  type="button"
                  onClick={onPauseResume}
                  className="px-9 py-3.5 rounded-full text-[#07090d] mono-label text-xs font-bold tracking-[0.14em] uppercase inline-flex items-center gap-2.5 hover:brightness-105 transition"
                  style={{
                    backgroundColor: accentHex,
                    boxShadow: `0 0 28px ${accentGlow}`,
                  }}
                >
                  {timerState.timerRunning ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                      PAUSE
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      RESUME
                    </>
                  )}
                </button>
              ) : (
                <>
                  <div className="px-7 py-3.5 rounded-full border border-[#d6ff4d]/40 bg-[#d6ff4d]/15 text-[#d6ff4d] mono-label text-xs font-bold tracking-[0.12em] uppercase inline-flex items-center gap-2">
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    FOCUS LOCKED
                  </div>
                  {emergenciesRemaining > 0 && onEmergencyExit ? (
                    <HoldToConfirmButton
                      onConfirm={onEmergencyExit}
                      holdMs={1200}
                      holdLabel="Hold for Emergency…"
                      ariaLabel={`Emergency exit (${emergenciesRemaining} of ${DAILY_EMERGENCY_LIMIT} left today)`}
                      title="Hold to use 1 of 2 daily emergency exits (abandoned session won't count)"
                      fillClassName="bg-amber-400/35"
                      className="px-4 py-3 rounded-full border border-amber-300/40 bg-amber-400/10 text-amber-200 mono-label text-xs font-medium inline-flex items-center gap-1.5 hover:bg-amber-400/20 transition"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Emergency ({emergenciesRemaining}/{DAILY_EMERGENCY_LIMIT})
                    </HoldToConfirmButton>
                  ) : (
                    <span className="px-3.5 py-2.5 rounded-full border border-white/15 bg-white/[0.04] text-white/50 mono-label text-[11px]">
                      Emergency 0/{DAILY_EMERGENCY_LIMIT} left today
                    </span>
                  )}
                </>
              )}

              {/* Right Mini Player / PiP Button */}
              {supportsAnyPip() && (
                <button
                  type="button"
                  onClick={onTogglePip}
                  aria-label="Pop out floating mini player"
                  title="Pop out floating YouTube/Spotify-style mini player across tabs"
                  className={`w-12 h-12 rounded-full border inline-flex items-center justify-center transition ${
                    pipOpen
                      ? 'border-[#d6ff4d] bg-[#d6ff4d]/20 text-[#d6ff4d]'
                      : 'border-white/20 bg-white/[0.07] hover:bg-white/15 text-white'
                  }`}
                >
                  <PictureInPicture2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              {/* Research Spec Break Controls: +1 min & Skip Break */}
              {isBreak && onAddOneMinuteBreak && (
                <button
                  type="button"
                  onClick={onAddOneMinuteBreak}
                  className="px-3.5 py-2.5 rounded-full border border-white/20 bg-white/[0.05] hover:bg-white/15 mono-label text-xs inline-flex items-center gap-1 transition"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  1m
                </button>
              )}

              {isBreak && (
                <button
                  type="button"
                  onClick={onSkipBreak}
                  className="px-4 py-2.5 rounded-full border border-white/20 bg-white/[0.05] hover:bg-white/15 mono-label text-xs inline-flex items-center gap-1.5 transition"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                  Skip Break
                </button>
              )}
            </>
          )}
        </div>

        {/* Break Guidance Suggestion or Focus Quote */}
        {isBreak ? (
          <p className="mt-6 max-w-md mx-auto px-4 text-xs sm:text-sm text-[#7cc6ff]/90 leading-relaxed">
            Real break tip: stand up, stretch your shoulders, drink water, and look away from the screen.
          </p>
        ) : null}

        <button
          type="button"
          onClick={onCycleQuote}
          title="Click for next quote"
          className="mt-5 max-w-lg mx-auto px-4 group cursor-pointer"
        >
          <blockquote className="font-serif italic text-base sm:text-lg text-white/75 group-hover:text-white/95 leading-relaxed transition-colors">
            “{activeQuote.text}”
          </blockquote>
          {activeQuote.author && (
            <span className="mt-1.5 inline-flex items-center gap-1 mono-label text-[10px] text-white/40 group-hover:text-white/65 transition-colors">
              <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
              {activeQuote.author}
            </span>
          )}
        </button>

        {isStopwatch && timerState.swLaps.length > 0 && (
          <div className="mt-5 w-full max-w-xs rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-left">
            <ol className="max-h-20 overflow-y-auto space-y-1 text-xs font-mono tabular-nums text-white/80">
              {timerState.swLaps.slice(0, 4).map((lap, idx) => (
                <li key={`${lap}-${idx}`} className="flex justify-between">
                  <span className="text-white/45">Lap {timerState.swLaps.length - idx}</span>
                  <span>{lap}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </main>

      {/* Subtle Footer Meta */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto flex flex-wrap items-center justify-center gap-2 mono-label text-[10px] text-white/45">
        {timerState.pausesCount > 0 && (
          <>
            <span>{timerState.pausesCount} pauses</span>
            <span>·</span>
          </>
        )}
        <span>
          {hardLocked
            ? 'Hard Mode active: Pause, Stop & Minimize unlock during Break'
            : 'Space: Pause/Resume · 1/2/3: Switch mode · Esc: Mini Player'}
        </span>
      </footer>

      {/* Expandable Slide-Over Task & Distraction Pad */}
      {padOpen && (
        <div
          role="region"
          aria-label="Task steps and distraction pad"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[95] w-[calc(100vw-2rem)] max-w-sm rounded-3xl border border-white/15 bg-[#0e121b]/95 backdrop-blur-xl p-5 shadow-2xl space-y-4 cp-menu-in"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="mono-label text-[11px] text-white/75 inline-flex items-center gap-1.5">
              {isBreak ? <Coffee className="w-3.5 h-3.5 text-[#5bc5ff]" /> : <NotebookPen className="w-3.5 h-3.5 text-[#d6ff4d]" />}
              Distraction & Task Pad
            </span>
            <button
              type="button"
              onClick={() => setPadOpen(false)}
              className="w-7 h-7 rounded-full border border-white/15 hover:bg-white/10 inline-flex items-center justify-center"
              aria-label="Close session pad"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {linkedTask && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-medium text-white break-words">{linkedTask.title}</h3>
                {onCompleteLinkedTask && linkedTask.status !== 'done' && (
                  <button
                    type="button"
                    disabled={completingTask}
                    onClick={() => void handleCompleteTask()}
                    className="shrink-0 rounded-full bg-[#d6ff4d] text-[#07090d] px-3 py-1 mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-95"
                  >
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    {completingTask ? 'Done…' : 'Complete'}
                  </button>
                )}
              </div>

              {subtasks.length > 0 && (
                <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {subtasks.map((sub) => (
                    <li key={sub.id}>
                      <button
                        type="button"
                        disabled={!onToggleSubtask || togglingSubId === sub.id}
                        onClick={async () => {
                          if (!onToggleSubtask) return;
                          setTogglingSubId(sub.id);
                          try {
                            await onToggleSubtask(linkedTask, sub.id);
                          } finally {
                            setTogglingSubId(null);
                          }
                        }}
                        className={`w-full text-left flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs border transition ${
                          sub.done
                            ? 'border-white/10 bg-white/[0.02] text-white/45 line-through'
                            : 'border-white/15 bg-white/[0.05] text-white/90 hover:bg-white/10'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                            sub.done
                              ? 'border-[#d6ff4d] bg-[#d6ff4d] text-[#07090d]'
                              : 'border-white/40'
                          }`}
                        >
                          {sub.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                        </span>
                        <span className="truncate">{sub.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {onParkThought && (
            <form onSubmit={handleParkSubmit} className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="fs-park-thought" className="mono-label text-[10px] text-white/65">
                  Note an interruption and return to work
                </label>
                {parkedConfirm && (
                  <span className="mono-label text-[10px] text-[#d6ff4d]">Saved!</span>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  ref={thoughtInputRef}
                  id="fs-park-thought"
                  type="text"
                  value={thought}
                  onChange={(e) => setThought(e.target.value)}
                  placeholder="Save thought for after this block…"
                  className="flex-1 min-w-0 rounded-full border border-white/20 bg-black/40 px-3.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#d6ff4d]"
                />
                <button
                  type="submit"
                  disabled={!thought.trim() || savingThought}
                  className="shrink-0 rounded-full bg-white text-[#07090d] px-3.5 py-1.5 mono-label text-[10px] font-semibold disabled:opacity-40"
                >
                  {savingThought ? '…' : 'Park'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
