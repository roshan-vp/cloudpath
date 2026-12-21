import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Maximize2, Save, Shield, Square } from 'lucide-react';
import { formatStudyDuration, pad2 } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import {
  EFFORT_BUCKET_META,
  inferEffortBucketFromCategory,
  type EffortBucket,
} from '../lib/executionPlan';
import {
  canPauseTimer,
  canStopOrResetTimer,
  getPresetDurations,
  isHardFocusLocked,
  loadPersistedTimerState,
  resolveTimerState,
  savePersistedTimerState,
  shouldShowFullscreenOverlay,
  type PersistedTimerState,
  type TimerLockMode,
  type TimerPreset,
} from '../lib/focusTimerState';
import type { Task } from '../types';
import { FocusFullscreenOverlay } from './FocusFullscreenOverlay';
import { GlidingTabs, HoldToConfirmButton } from './MotionPrimitives';

export interface ExternalFocusTrigger {
  key: number;
  minutes: 10 | 25 | 50;
  taskId: string | null;
}

interface FocusTimerCardProps {
  tasks: Task[];
  studyTotals: StudyTotals;
  externalTrigger?: ExternalFocusTrigger | null;
  onSessionComplete: (params: {
    minutes: number;
    durationSeconds: number;
    source: 'pomodoro' | 'stopwatch';
    taskId?: string | null;
    effortBucket?: EffortBucket;
  }) => Promise<unknown>;
  onAfterWorkSession?: (taskTitle: string) => void;
  onUpdateTask?: (id: string, patch: Partial<Task>) => Promise<boolean>;
  onCompleteTask?: (id: string) => Promise<unknown>;
  onParkThought?: (thought: string, linkedTask: Task | null) => Promise<void>;
}

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.14;
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
  } catch {
    // ignore audio block
  }
}

function formatStopwatch(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const secs = Math.floor(tenths / 10) % 60;
  const mins = Math.floor(tenths / 600) % 60;
  const hrs = Math.floor(tenths / 36000);
  return `${hrs > 0 ? `${hrs}:` : ''}${pad2(mins)}:${pad2(secs)}.${tenths % 10}`;
}

function newCycleId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

export function FocusTimerCard({
  tasks,
  studyTotals,
  externalTrigger,
  onSessionComplete,
  onAfterWorkSession,
  onUpdateTask,
  onCompleteTask,
  onParkThought,
}: FocusTimerCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const initialRef = useRef<ReturnType<typeof resolveTimerState> | null>(null);
  if (!initialRef.current) {
    initialRef.current = resolveTimerState(loadPersistedTimerState(), Date.now());
  }

  const [timerState, setTimerState] = useState<PersistedTimerState>(initialRef.current.nextState);
  const [secondsLeft, setSecondsLeft] = useState<number>(initialRef.current.secondsLeft);
  const [elapsedMs, setElapsedMs] = useState<number>(() => {
    const st = initialRef.current!.nextState;
    return st.swRunning ? st.swBaseMs + Math.max(0, Date.now() - st.swStartAtMs) : st.swBaseMs;
  });
  const [savingSw, setSavingSw] = useState(false);

  const timerStateRef = useRef<PersistedTimerState>(timerState);
  timerStateRef.current = timerState;

  const commitState = useCallback((next: PersistedTimerState, nextSeconds?: number) => {
    timerStateRef.current = next;
    setTimerState(next);
    if (typeof nextSeconds === 'number') setSecondsLeft(nextSeconds);
    savePersistedTimerState(next);
  }, []);

  const handleWorkCompleted = useCallback(
    (snapshot: PersistedTimerState) => {
      const { workSeconds } = getPresetDurations(snapshot.preset);
      const mins = Math.round(workSeconds / 60);
      void onSessionComplete({
        minutes: mins,
        durationSeconds: workSeconds,
        source: 'pomodoro',
        taskId: snapshot.linkedTaskId || null,
        effortBucket: snapshot.effortBucket,
      });
      const linkedTitle =
        tasks.find((t) => t.id === snapshot.linkedTaskId)?.title ?? 'Study session';
      onAfterWorkSession?.(linkedTitle);
    },
    [onSessionComplete, onAfterWorkSession, tasks],
  );

  // If a session completed while the browser tab was closed, log it once on mount
  const startupHandledRef = useRef(false);
  useEffect(() => {
    if (startupHandledRef.current) return;
    startupHandledRef.current = true;
    const init = initialRef.current;
    if (!init) return;
    savePersistedTimerState(init.nextState);
    if (init.finishedWorkCycleId) {
      playChime();
      handleWorkCompleted(init.nextState);
    }
  }, [handleWorkCompleted]);

  // Handle "Do this now" external Start 25m / 10-min fallback triggers
  useEffect(() => {
    if (!externalTrigger) return;
    const cur = timerStateRef.current;
    if (isHardFocusLocked(cur)) {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    const nextPreset: TimerPreset =
      externalTrigger.minutes === 10 ? '10m' : externalTrigger.minutes === 50 ? '50/10' : '25/5';
    const nextSecs = externalTrigger.minutes * 60;
    const nextTaskId = externalTrigger.taskId ?? cur.linkedTaskId;
    const matchedTask = tasks.find((row) => row.id === nextTaskId);
    const nextBucket = matchedTask
      ? inferEffortBucketFromCategory(matchedTask.category)
      : cur.effortBucket;

    const nextState: PersistedTimerState = {
      ...cur,
      activeTab: 'timer',
      preset: nextPreset,
      phase: 'work',
      timerRunning: true,
      fullscreenMinimized: false,
      endAtMs: Date.now() + nextSecs * 1000,
      pausedSecondsLeft: nextSecs,
      linkedTaskId: nextTaskId,
      effortBucket: nextBucket,
      activeCycleId: newCycleId(),
    };
    commitState(nextState, nextSecs);
    try {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      }
    } catch {
      // ignore fullscreen restriction
    }
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [externalTrigger, tasks, commitState]);

  // Countdown tick + visibility resume sync
  useEffect(() => {
    const syncNow = () => {
      const cur = timerStateRef.current;
      if (!cur.timerRunning) {
        document.title = 'Cloudpath · Personal Cloud Career System';
        return;
      }

      const res = resolveTimerState(cur, Date.now());
      if (res.finishedWorkCycleId || res.finishedBreak || res.nextState !== cur) {
        commitState(res.nextState, res.secondsLeft);
      } else {
        setSecondsLeft(res.secondsLeft);
      }

      if (res.finishedWorkCycleId) {
        playChime();
        handleWorkCompleted(res.nextState);
      } else if (res.finishedBreak) {
        playChime();
      }

      if (res.nextState.timerRunning) {
        const s = Math.max(0, Math.ceil(res.secondsLeft));
        const clock = `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
        document.title = `${clock} · ${res.nextState.phase === 'work' ? 'Focus' : 'Break'} · Cloudpath`;
      } else {
        document.title = 'Cloudpath · Personal Cloud Career System';
      }
    };

    syncNow();
    if (!timerState.timerRunning) return;

    const intervalId = window.setInterval(syncNow, 250);
    window.addEventListener('visibilitychange', syncNow);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', syncNow);
    };
  }, [timerState.timerRunning, commitState, handleWorkCompleted]);

  // Stopwatch tick
  useEffect(() => {
    if (!timerState.swRunning) {
      setElapsedMs(timerState.swBaseMs);
      return;
    }
    const updateSw = () => {
      const cur = timerStateRef.current;
      if (cur.swRunning) {
        setElapsedMs(cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs));
      }
    };
    updateSw();
    const id = window.setInterval(updateSw, 100);
    return () => window.clearInterval(id);
  }, [timerState.swRunning, timerState.swBaseMs]);

  const { workSeconds } = getPresetDurations(timerState.preset);
  const hardLocked = isHardFocusLocked(timerState);
  const canPause = canPauseTimer(timerState);
  const canStopOrReset = canStopOrResetTimer(timerState);

  const handleTimerToggle = () => {
    const cur = timerStateRef.current;
    if (cur.timerRunning) {
      if (!canPauseTimer(cur)) return;
      const rem = Math.max(0, (cur.endAtMs - Date.now()) / 1000);
      commitState(
        {
          ...cur,
          timerRunning: false,
          endAtMs: 0,
          pausedSecondsLeft: rem,
        },
        rem,
      );
    } else {
      const secs = Math.max(1, secondsLeft);
      commitState(
        {
          ...cur,
          timerRunning: true,
          fullscreenMinimized: false,
          endAtMs: Date.now() + secs * 1000,
          pausedSecondsLeft: secs,
          activeCycleId: cur.phase === 'work' ? cur.activeCycleId ?? newCycleId() : null,
        },
        secs,
      );
      try {
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.().catch(() => {});
        }
      } catch {
        // ignore fullscreen restriction
      }
    }
  };

  const handleTimerStop = () => {
    const cur = timerStateRef.current;
    if (!canStopOrResetTimer(cur)) return;
    commitState(
      {
        ...cur,
        phase: 'work',
        timerRunning: false,
        fullscreenMinimized: false,
        endAtMs: 0,
        pausedSecondsLeft: workSeconds,
        activeCycleId: null,
      },
      workSeconds,
    );
  };

  const handleSkipBreak = () => {
    const cur = timerStateRef.current;
    commitState(
      {
        ...cur,
        phase: 'work',
        timerRunning: false,
        fullscreenMinimized: false,
        endAtMs: 0,
        pausedSecondsLeft: workSeconds,
        activeCycleId: null,
      },
      workSeconds,
    );
  };

  const handleToggleSubtask = async (task: Task, subtaskId: string) => {
    if (!onUpdateTask) return;
    const nextSubs = (task.subtasks ?? []).map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s,
    );
    await onUpdateTask(task.id, { subtasks: nextSubs });
  };

  const handlePreset = (next: TimerPreset) => {
    const cur = timerStateRef.current;
    if (isHardFocusLocked(cur)) return;
    const { workSeconds: nextWork } = getPresetDurations(next);
    commitState(
      {
        ...cur,
        preset: next,
        phase: 'work',
        timerRunning: false,
        endAtMs: 0,
        pausedSecondsLeft: nextWork,
        activeCycleId: null,
      },
      nextWork,
    );
  };

  const handleLockMode = (nextLock: TimerLockMode) => {
    const cur = timerStateRef.current;
    if (isHardFocusLocked(cur) && nextLock !== 'hard') return;
    commitState({ ...cur, lockMode: nextLock });
  };

  const handleSwStartPause = () => {
    const cur = timerStateRef.current;
    if (cur.swRunning) {
      const current = cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs);
      setElapsedMs(current);
      commitState({ ...cur, swRunning: false, swBaseMs: current, swStartAtMs: 0 });
    } else {
      commitState({ ...cur, swRunning: true, swStartAtMs: Date.now() });
    }
  };

  const handleSwLap = () => {
    const cur = timerStateRef.current;
    if (!cur.swRunning) return;
    const current = cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs);
    commitState({ ...cur, swLaps: [formatStopwatch(current), ...cur.swLaps] });
  };

  const handleSwReset = () => {
    const cur = timerStateRef.current;
    setElapsedMs(0);
    commitState({ ...cur, swRunning: false, swBaseMs: 0, swStartAtMs: 0, swLaps: [] });
  };

  const handleLogStopwatch = async () => {
    const cur = timerStateRef.current;
    const current = cur.swRunning
      ? cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs)
      : cur.swBaseMs;
    const secs = Math.floor(current / 1000);
    if (secs < 10) return;

    setSavingSw(true);
    await onSessionComplete({
      minutes: Math.max(1, Math.round(secs / 60)),
      durationSeconds: secs,
      source: 'stopwatch',
      taskId: cur.linkedTaskId || null,
      effortBucket: cur.effortBucket,
    });
    setSavingSw(false);
    handleSwReset();
  };

  const displaySecs = Math.max(0, Math.ceil(secondsLeft));
  const timeText = `${pad2(Math.floor(displaySecs / 60))}:${pad2(displaySecs % 60)}`;
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const elapsedSecs = Math.floor(elapsedMs / 1000);
  const linkedTask = tasks.find((t) => t.id === timerState.linkedTaskId) ?? null;
  const showFullscreen = shouldShowFullscreenOverlay(timerState);

  return (
    <>
      <FocusFullscreenOverlay
        open={showFullscreen}
        timerState={timerState}
        timeText={timeText}
        secondsLeft={secondsLeft}
        linkedTask={linkedTask}
        onPauseResume={handleTimerToggle}
        onStop={handleTimerStop}
        onSkipBreak={handleSkipBreak}
        onMinimize={() => commitState({ ...timerStateRef.current, fullscreenMinimized: true })}
        onToggleSubtask={onUpdateTask ? handleToggleSubtask : undefined}
        onCompleteLinkedTask={onCompleteTask}
        onParkThought={onParkThought}
      />

    <div
      ref={cardRef}
      className={`w-full rounded-[24px] p-6 flex flex-col justify-between transition-colors ${
        timerState.activeTab === 'timer'
          ? 'bg-[#d6ff4d] text-[#0b0d12]'
          : 'bg-[var(--blk)] text-white'
      }`}
    >
      <div>
        {/* Mode Tabs + Presets with Tap Pill Glide */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <GlidingTabs
            items={[
              { id: 'timer' as const, label: 'Timer' },
              { id: 'stopwatch' as const, label: 'Stopwatch' },
            ]}
            activeId={timerState.activeTab}
            onChange={(tab) => commitState({ ...timerState, activeTab: tab })}
            ariaLabel="Focus timer modes"
            containerClassName={`inline-flex rounded-full p-0.5 border ${
              timerState.activeTab === 'timer'
                ? 'border-[#0b0d12]/25 bg-black/10'
                : 'border-white/20 bg-white/10'
            }`}
            pillClassName={`rounded-full ${
              timerState.activeTab === 'timer' ? 'bg-[#0b0d12]' : 'bg-[#d6ff4d]'
            }`}
            getTabClassName={(active) =>
              `px-3 py-1 rounded-full mono-label text-xs transition-colors ${
                active
                  ? timerState.activeTab === 'timer'
                    ? 'text-[#d6ff4d] font-semibold'
                    : 'text-[#0b0d12] font-semibold'
                  : timerState.activeTab === 'timer'
                    ? 'text-[#0b0d12]/75 hover:text-[#0b0d12]'
                    : 'text-white/80 hover:text-white'
              }`
            }
          />

          {timerState.activeTab === 'timer' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <GlidingTabs
                items={(['10m', '25/5', '50/10'] as TimerPreset[]).map((p) => ({
                  id: p,
                  label: p,
                }))}
                activeId={timerState.preset}
                onChange={(p) => handlePreset(p)}
                ariaLabel="Timer duration preset"
                role="group"
                containerClassName={`inline-flex rounded-full p-0.5 border border-[#0b0d12]/30 bg-black/5 mono-label ${
                  hardLocked ? 'opacity-60 pointer-events-none' : ''
                }`}
                pillClassName="rounded-full bg-[#0b0d12]"
                getTabClassName={(active) =>
                  `px-2.5 py-1 rounded-full text-[11px] transition-colors ${
                    active ? 'text-[#d6ff4d] font-semibold' : 'text-[#0b0d12]/85 hover:text-[#0b0d12]'
                  }`
                }
              />
            </div>
          )}
        </div>

        {timerState.activeTab === 'timer' ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-1">
                  {timeText}
                </div>
                <span className="mono-label block mt-1.5 text-[#0b0d12]/80">
                  {timerState.phase === 'work' ? 'Focus' : 'Break'} · {studyTotals.todayPomodoroCount}{' '}
                  session
                  {studyTotals.todayPomodoroCount === 1 ? '' : 's'} today
                </span>
              </div>

              {/* Standard vs Hard Mode Switch */}
              <div
                role="group"
                aria-label="Timer lock mode"
                className="inline-flex rounded-full p-0.5 border border-[#0b0d12]/25 bg-black/10 mono-label shrink-0"
              >
                <button
                  type="button"
                  disabled={hardLocked}
                  onClick={() => handleLockMode('standard')}
                  title="Standard mode: pause or stop anytime"
                  className={`px-2 py-1 rounded-full text-[10px] inline-flex items-center gap-1 transition ${
                    timerState.lockMode === 'standard'
                      ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                      : 'text-[#0b0d12]/75 hover:text-[#0b0d12] disabled:opacity-40'
                  }`}
                >
                  <Shield className="w-2.5 h-2.5" aria-hidden="true" />
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => handleLockMode('hard')}
                  title="Hard mode: locks pause & stop during Focus; stop unlocks during Break"
                  className={`px-2 py-1 rounded-full text-[10px] inline-flex items-center gap-1 transition ${
                    timerState.lockMode === 'hard'
                      ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                      : 'text-[#0b0d12]/75 hover:text-[#0b0d12]'
                  }`}
                >
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  Hard
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-1">
              {formatStopwatch(elapsedMs)}
            </div>
            <span className="mono-label block mt-1.5 text-white/80">
              Combined today: {formatStudyDuration(studyTotals.todaySeconds)}
            </span>
          </>
        )}

        <div className="mt-3 space-y-2">
          <label htmlFor="focus-linked-task" className="sr-only">
            Link focus session to task
          </label>
          <select
            id="focus-linked-task"
            value={timerState.linkedTaskId}
            onChange={(e) => {
              const nextId = e.target.value;
              const t = tasks.find((row) => row.id === nextId);
              commitState({
                ...timerState,
                linkedTaskId: nextId,
                effortBucket: t ? inferEffortBucketFromCategory(t.category) : timerState.effortBucket,
              });
            }}
            className={`w-full rounded-xl px-3 py-2 text-xs font-medium border ${
              timerState.activeTab === 'timer'
                ? 'bg-black/10 border-black/20 text-[#0b0d12]'
                : 'bg-white/10 border-white/20 text-white'
            }`}
          >
            <option value="" className="text-black">
              Link to task (optional)…
            </option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id} className="text-black">
                {t.title.slice(0, 50)}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1" role="group" aria-label="70-20-10 effort split">
            {EFFORT_BUCKET_META.map((b) => {
              const active = timerState.effortBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => commitState({ ...timerState, effortBucket: b.id })}
                  title={b.hint}
                  className={`px-2.5 py-1 rounded-full mono-label text-[10px] border transition ${
                    active
                      ? timerState.activeTab === 'timer'
                        ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12] font-semibold'
                        : 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d] font-semibold'
                      : timerState.activeTab === 'timer'
                        ? 'border-black/20 text-[#0b0d12]/75 hover:bg-black/10'
                        : 'border-white/20 text-white/75 hover:bg-white/10'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        {timerState.activeTab === 'timer' ? (
          hardLocked ? (
            <div className="mt-3 rounded-2xl bg-[#0b0d12] text-[#d6ff4d] px-4 py-2.5 text-xs flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Hard Mode active · Locked until Break
              </span>
              <span className="mono-label text-[10px] text-white/80">Runs if tab closes</span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 mt-3">
              {canPause && (
                <button
                  type="button"
                  onClick={handleTimerToggle}
                  className="flex-1 py-2.5 px-4 rounded-full bg-[#0b0d12] text-white mono-label font-medium hover:opacity-90 transition"
                >
                  {timerState.timerRunning ? 'Pause' : 'Start'}
                </button>
              )}
              {timerState.timerRunning && (
                <button
                  type="button"
                  onClick={() => {
                    commitState({ ...timerStateRef.current, fullscreenMinimized: false });
                    try {
                      if (!document.fullscreenElement) {
                        void document.documentElement.requestFullscreen?.().catch(() => {});
                      }
                    } catch {
                      // ignore
                    }
                  }}
                  title="Expand to full-screen focus mode"
                  aria-label="Expand to full-screen focus mode"
                  className="py-2.5 px-3 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center justify-center transition"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {canStopOrReset &&
                (timerState.phase === 'break' || timerState.timerRunning ? (
                  <button
                    type="button"
                    onClick={handleTimerStop}
                    className="flex-1 py-2.5 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    Stop
                  </button>
                ) : (
                  <HoldToConfirmButton
                    onConfirm={handleTimerStop}
                    holdMs={650}
                    holdLabel="Hold to reset…"
                    title="Press and hold to reset timer"
                    fillClassName="bg-[#0b0d12]/20"
                    className="flex-1 py-2.5 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 transition"
                  >
                    Reset
                  </HoldToConfirmButton>
                ))}
            </div>
          )
        ) : (
          <>
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={handleSwStartPause}
                className="flex-1 py-2.5 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 transition"
              >
                {timerState.swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={handleSwLap}
                className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Lap
              </button>
              <HoldToConfirmButton
                onConfirm={handleSwReset}
                holdMs={650}
                holdLabel="Hold…"
                title="Press and hold to reset stopwatch"
                fillClassName="bg-white/25"
                className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Reset
              </HoldToConfirmButton>
            </div>

            {elapsedSecs >= 10 && (
              <button
                type="button"
                disabled={savingSw}
                onClick={handleLogStopwatch}
                className="mt-2.5 w-full py-2 px-3 rounded-full bg-white/15 hover:bg-white/25 mono-label text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-3.5 h-3.5 text-[#d6ff4d]" />
                {savingSw ? 'Logging…' : 'Log to combined study hours'}
              </button>
            )}

            {timerState.swLaps.length > 0 && (
              <ol className="mt-3 max-h-24 overflow-y-auto text-xs font-mono tabular-nums text-white/85 space-y-0.5">
                {timerState.swLaps.map((lap, idx) => (
                  <li key={`${lap}-${idx}`}>
                    Lap {timerState.swLaps.length - idx} · {lap}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>

      {/* Combined Pomodoro + Stopwatch Study Time Breakdown */}
      <div
        className={`mt-4 pt-3 border-t grid grid-cols-4 gap-1.5 text-center ${
          timerState.activeTab === 'timer' ? 'border-black/15' : 'border-white/15'
        }`}
      >
        {[
          ['Today', studyTotals.todaySeconds],
          ['Week', studyTotals.weekSeconds],
          ['Month', studyTotals.monthSeconds],
          ['Total', studyTotals.allTimeSeconds],
        ].map(([label, secs]) => (
          <div
            key={label as string}
            className={`rounded-xl px-1.5 py-1.5 ${
              timerState.activeTab === 'timer' ? 'bg-black/10' : 'bg-white/10'
            }`}
          >
            <span
              className={`mono-label text-[10px] block ${
                timerState.activeTab === 'timer' ? 'text-[#0b0d12]/80' : 'text-white/80'
              }`}
            >
              {label}
            </span>
            <b className="text-xs font-semibold tabular-nums">
              {formatStudyDuration(secs as number)}
            </b>
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
