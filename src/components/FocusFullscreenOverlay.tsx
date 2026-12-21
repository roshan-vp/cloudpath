import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Coffee,
  Lock,
  Maximize2,
  Minimize2,
  NotebookPen,
  Pause,
  Play,
  Shield,
  SkipForward,
  Square,
} from 'lucide-react';
import { EFFORT_BUCKET_META } from '../lib/executionPlan';
import {
  canMinimizeFullscreen,
  canPauseTimer,
  canStopOrResetTimer,
  getTimerProgressPct,
  isHardFocusLocked,
  type PersistedTimerState,
} from '../lib/focusTimerState';
import type { Task } from '../types';

interface FocusFullscreenOverlayProps {
  open: boolean;
  timerState: PersistedTimerState;
  timeText: string;
  secondsLeft: number;
  linkedTask: Task | null;
  onPauseResume: () => void;
  onStop: () => void;
  onSkipBreak: () => void;
  onMinimize: () => void;
  onToggleSubtask?: (task: Task, subtaskId: string) => Promise<unknown>;
  onCompleteLinkedTask?: (taskId: string) => Promise<unknown>;
  onParkThought?: (thought: string, linkedTask: Task | null) => Promise<void>;
}

export function FocusFullscreenOverlay({
  open,
  timerState,
  timeText,
  secondsLeft,
  linkedTask,
  onPauseResume,
  onStop,
  onSkipBreak,
  onMinimize,
  onToggleSubtask,
  onCompleteLinkedTask,
  onParkThought,
}: FocusFullscreenOverlayProps) {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [thoughtDraft, setThoughtDraft] = useState('');
  const [thoughtSavedMsg, setThoughtSavedMsg] = useState(false);

  const hardLocked = isHardFocusLocked(timerState);
  const canPause = canPauseTimer(timerState);
  const canStop = canStopOrResetTimer(timerState);
  const canMinimize = canMinimizeFullscreen(timerState);
  const isBreak = timerState.phase === 'break';
  const progressPct = getTimerProgressPct(timerState, secondsLeft);
  const bucketLabel =
    EFFORT_BUCKET_META.find((b) => b.id === timerState.effortBucket)?.label ??
    timerState.effortBucket;

  useEffect(() => {
    const syncFs = () => setIsNativeFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  const toggleNativeFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore if browser blocks fullscreen outside gesture
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (typing) return;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleNativeFullscreen();
      } else if (e.key === ' ') {
        if (canPause) {
          e.preventDefault();
          onPauseResume();
        }
      } else if (e.key === 'Escape') {
        if (canMinimize) {
          e.preventDefault();
          onMinimize();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, canPause, canMinimize, onPauseResume, onMinimize]);

  if (!open) return null;

  const nextSubtask = linkedTask?.subtasks?.find((s) => !s.done) ?? null;

  async function handleParkSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = thoughtDraft.trim();
    if (!clean || !onParkThought) return;
    setThoughtDraft('');
    await onParkThought(clean, linkedTask);
    setThoughtSavedMsg(true);
    window.setTimeout(() => setThoughtSavedMsg(false), 1800);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen focus timer"
      className={`fixed inset-0 z-50 h-[100dvh] w-full flex flex-col justify-between p-4 sm:p-8 text-white transition-colors duration-300 cp-handoff ${
        isBreak
          ? 'bg-gradient-to-b from-[#07182b] via-[#09121e] to-[#0b0d12]'
          : 'bg-[#0b0d12]'
      }`}
    >
      {/* Top Minimal Bar */}
      <div className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`mono-label px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
              isBreak
                ? 'bg-[#7cc6ff] text-[#0b0d12]'
                : 'bg-[#d6ff4d] text-[#0b0d12]'
            }`}
          >
            {isBreak ? <Coffee className="w-3.5 h-3.5" aria-hidden="true" /> : null}
            {isBreak ? 'BREAK' : 'FOCUS'}
          </span>

          <span className="mono-label px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/85 text-[11px] inline-flex items-center gap-1.5">
            {timerState.lockMode === 'hard' ? (
              <Lock className="w-3 h-3 text-[#d6ff4d]" aria-hidden="true" />
            ) : (
              <Shield className="w-3 h-3 text-[#7cc6ff]" aria-hidden="true" />
            )}
            {timerState.lockMode === 'hard' ? 'Hard Mode' : 'Standard'}
          </span>

          <span className="hidden sm:inline-flex mono-label px-3 py-1 rounded-full border border-white/10 text-white/65 text-[11px]">
            {timerState.preset} · {bucketLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleNativeFullscreen()}
            title="Toggle browser fullscreen (F)"
            aria-label={isNativeFullscreen ? 'Exit browser fullscreen' : 'Enter browser fullscreen'}
            className="px-3 py-1.5 rounded-full border border-white/20 bg-white/5 hover:bg-white/15 mono-label text-[11px] text-white/90 inline-flex items-center gap-1.5 transition"
          >
            {isNativeFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isNativeFullscreen ? 'Exit Fullscreen' : 'Browser Fullscreen (F)'}
            </span>
          </button>

          {canMinimize && (
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  void document.exitFullscreen().catch(() => {});
                }
                onMinimize();
              }}
              title="Minimize to dashboard (Esc)"
              className="px-3.5 py-1.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 mono-label text-[11px] text-white inline-flex items-center gap-1.5 transition"
            >
              Minimize
            </button>
          )}
        </div>
      </div>

      {/* Center Sanctuary Stage */}
      <div className="max-w-3xl w-full mx-auto flex flex-col items-center text-center gap-5 my-auto px-2">
        {/* Linked Task Anchor */}
        <div className="space-y-2 max-w-xl w-full">
          {linkedTask ? (
            <>
              <span className="mono-label text-[11px] text-[#7cc6ff] tracking-widest">
                {linkedTask.category || 'Active Task'}
              </span>
              <h2 className="text-xl sm:text-3xl font-medium tracking-tight text-white break-words">
                {linkedTask.title}
              </h2>
              {nextSubtask && onToggleSubtask && !isBreak && (
                <button
                  type="button"
                  onClick={() => void onToggleSubtask(linkedTask, nextSubtask.id)}
                  className="mx-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/20 bg-white/5 hover:border-[#d6ff4d] text-xs text-white/90 transition"
                >
                  <span className="w-4 h-4 rounded-full border border-white/40 flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 opacity-50" />
                  </span>
                  <span className="truncate max-w-xs">Next step: {nextSubtask.title}</span>
                </button>
              )}
            </>
          ) : (
            <p className="text-lg sm:text-2xl font-medium text-white/85">
              {isBreak ? 'Recovery Break' : 'Deep Work Session'}
            </p>
          )}
        </div>

        {/* Giant Countdown */}
        <div className="w-full max-w-lg space-y-4">
          <div
            aria-live="off"
            className={`font-medium text-7xl sm:text-8xl md:text-[8.75rem] tracking-[-0.06em] leading-none tabular-nums select-none ${
              isBreak ? 'text-[#7cc6ff]' : 'text-[#d6ff4d]'
            }`}
          >
            {timeText}
          </div>

          {/* Smooth Progress Bar */}
          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  isBreak ? 'bg-[#7cc6ff]' : 'bg-[#d6ff4d]'
                }`}
                style={{ width: `${Math.max(2, progressPct)}%` }}
              />
            </div>
            <p className="mono-label text-[11px] text-white/60 tabular-nums">
              {isBreak
                ? 'Step away, drink water, rest your eyes — no scrolling'
                : `${progressPct}% complete · Runs even if tab closes`}
            </p>
          </div>
        </div>

        {/* 1-Line Thought Parking Lot */}
        {!isBreak && onParkThought && (
          <form onSubmit={handleParkSubmit} className="w-full max-w-md pt-2">
            <div className="relative flex items-center gap-2">
              <NotebookPen className="w-4 h-4 text-white/45 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={thoughtDraft}
                onChange={(e) => setThoughtDraft(e.target.value)}
                placeholder="Distraction popped up? Park it here & stay on task…"
                aria-label="Thought parking lot"
                className="w-full pl-10 pr-20 py-2.5 rounded-full border border-white/15 bg-white/5 text-xs sm:text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#d6ff4d]"
              />
              <button
                type="submit"
                disabled={!thoughtDraft.trim()}
                className="absolute right-1.5 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 mono-label text-[10px] text-white transition"
              >
                {thoughtSavedMsg ? 'Parked ✓' : 'Park'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Bottom Rule-Aware Dock */}
      <div className="max-w-md w-full mx-auto flex flex-col items-center gap-2.5">
        {isBreak ? (
          <div className="w-full flex flex-wrap gap-2.5 justify-center">
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  void document.exitFullscreen().catch(() => {});
                }
                onStop();
              }}
              className="flex-1 min-w-[130px] py-3 px-5 rounded-full border border-white/30 bg-white/10 hover:bg-white/20 mono-label text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
            >
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              Stop Session
            </button>
            <button
              type="button"
              onClick={onSkipBreak}
              className="flex-1 min-w-[150px] py-3 px-5 rounded-full bg-[#7cc6ff] text-[#0b0d12] hover:brightness-105 mono-label text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
            >
              <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              Skip Break
            </button>
          </div>
        ) : hardLocked ? (
          <div className="w-full flex flex-col items-center gap-2.5">
            <div className="w-full rounded-2xl border border-[#d6ff4d]/35 bg-[#d6ff4d]/10 px-4 py-3 text-xs text-[#d6ff4d] flex items-center justify-center gap-2">
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">
                Hard Mode Active · Stop unlocks when Break starts
              </span>
            </div>
            {linkedTask && linkedTask.status !== 'done' && onCompleteLinkedTask && (
              <button
                type="button"
                onClick={() => void onCompleteLinkedTask(linkedTask.id)}
                className="px-4 py-2 rounded-full border border-white/20 bg-white/5 hover:border-[#d6ff4d] text-white/85 hover:text-[#d6ff4d] mono-label text-[11px] inline-flex items-center gap-1.5 transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Mark task done
              </button>
            )}
          </div>
        ) : (
          <div className="w-full flex flex-wrap gap-2.5 justify-center">
            {canPause && (
              <button
                type="button"
                onClick={onPauseResume}
                className="flex-1 min-w-[130px] py-3 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] hover:brightness-95 mono-label text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                {timerState.timerRunning ? (
                  <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                )}
                {timerState.timerRunning ? 'Pause' : 'Resume'}
              </button>
            )}
            {canStop && (
              <button
                type="button"
                onClick={() => {
                  if (document.fullscreenElement) {
                    void document.exitFullscreen().catch(() => {});
                  }
                  onStop();
                }}
                className="flex-1 min-w-[130px] py-3 px-5 rounded-full border border-white/30 bg-white/10 hover:bg-white/20 mono-label text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                Stop
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
