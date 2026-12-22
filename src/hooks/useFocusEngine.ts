import { useCallback, useEffect, useRef, useState } from 'react';
import { pad2 } from '../lib/dates';
import { inferEffortBucketFromCategory, type EffortBucket } from '../lib/executionPlan';
import { pickFocusQuote } from '../lib/focusQuotes';
import {
  canPauseTimer,
  canStopOrResetTimer,
  getPhaseDurationSeconds,
  getPresetDurations,
  getWheelSweepMetrics,
  isHardFocusLocked,
  loadPersistedTimerState,
  resolveTimerState,
  savePersistedTimerState,
  shouldShowFullscreenOverlay,
  shouldShowMiniPlayer,
  switchTimerPhase,
  type PersistedTimerState,
  type TimerLockMode,
  type TimerPhase,
  type TimerPreset,
} from '../lib/focusTimerState';
import {
  FloatingPipController,
  syncBrowserTabIndicators,
  syncMediaSessionControls,
  type PipSnapshot,
} from '../lib/pipMiniPlayer';
import type { Task } from '../types';

export interface ExternalFocusTrigger {
  key: number;
  minutes: 10 | 25 | 50;
  taskId: string | null;
}

interface UseFocusEngineOptions {
  tasks: Task[];
  externalTrigger?: ExternalFocusTrigger | null;
  onSessionComplete: (payload: {
    minutes: number;
    durationSeconds: number;
    source: 'pomodoro' | 'stopwatch';
    taskId?: string | null;
    effortBucket?: EffortBucket;
  }) => Promise<unknown>;
  onAfterWorkSession?: (linkedTaskTitle: string) => void;
  onFocusCardScroll?: () => void;
}

export function formatStopwatch(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${pad2(mins)}:${pad2(secs)}.${tenths}`;
}

function playChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 0.36);
    });
  } catch {
    // ignore audio block
  }
}

function newCycleId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getPhaseAccentHex(
  activeTab: 'timer' | 'stopwatch',
  phase: TimerPhase,
): string {
  if (activeTab === 'stopwatch') return '#5bc5ff';
  if (phase === 'long_break') return '#a78bfa';
  if (phase === 'short_break') return '#5bc5ff';
  return '#d6ff4d';
}

export function getPhaseLabel(
  activeTab: 'timer' | 'stopwatch',
  phase: TimerPhase,
): string {
  if (activeTab === 'stopwatch') return 'Stopwatch';
  if (phase === 'long_break') return 'Long Break';
  if (phase === 'short_break') return 'Short Break';
  return 'Focus session';
}

export function useFocusEngine({
  tasks,
  externalTrigger,
  onSessionComplete,
  onAfterWorkSession,
  onFocusCardScroll,
}: UseFocusEngineOptions) {
  const initialRef = useRef<{
    nextState: PersistedTimerState;
    secondsLeft: number;
    finishedWorkCycleId: string | null;
  } | null>(null);
  if (initialRef.current === null) {
    const loaded = loadPersistedTimerState();
    initialRef.current = resolveTimerState(loaded, Date.now());
  }

  const [timerState, setTimerState] = useState<PersistedTimerState>(
    () => initialRef.current!.nextState,
  );
  const timerStateRef = useRef<PersistedTimerState>(timerState);
  timerStateRef.current = timerState;

  const [secondsLeft, setSecondsLeft] = useState<number>(() => initialRef.current!.secondsLeft);
  const [elapsedMs, setElapsedMs] = useState<number>(() => {
    const s = initialRef.current!.nextState;
    return s.swRunning ? s.swBaseMs + Math.max(0, Date.now() - s.swStartAtMs) : s.swBaseMs;
  });
  const [savingSw, setSavingSw] = useState(false);
  const [quoteIndex, setQuoteIndex] = useState<number>(() => Math.floor(Date.now() / 60_000));
  const [pipOpen, setPipOpen] = useState(false);

  const pipRef = useRef<FloatingPipController | null>(null);
  if (!pipRef.current) {
    pipRef.current = new FloatingPipController();
  }

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const onSessionCompleteRef = useRef(onSessionComplete);
  onSessionCompleteRef.current = onSessionComplete;
  const onAfterWorkSessionRef = useRef(onAfterWorkSession);
  onAfterWorkSessionRef.current = onAfterWorkSession;
  const onFocusCardScrollRef = useRef(onFocusCardScroll);
  onFocusCardScrollRef.current = onFocusCardScroll;

  const commitState = useCallback((next: PersistedTimerState, nextSecs?: number) => {
    timerStateRef.current = next;
    setTimerState(next);
    if (typeof nextSecs === 'number') setSecondsLeft(nextSecs);
    savePersistedTimerState(next);
  }, []);

  const handleWorkCompleted = useCallback((snapshot: PersistedTimerState) => {
    const { workSeconds } = getPresetDurations(snapshot.preset);
    const mins = Math.round(workSeconds / 60);
    void onSessionCompleteRef.current({
      minutes: mins,
      durationSeconds: workSeconds,
      source: 'pomodoro',
      taskId: snapshot.linkedTaskId || null,
      effortBucket: snapshot.effortBucket,
    });
    const linkedTitle =
      tasksRef.current.find((t) => t.id === snapshot.linkedTaskId)?.title ?? 'Study session';
    onAfterWorkSessionRef.current?.(linkedTitle);
    setQuoteIndex((q) => q + 1);
  }, []);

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

  // Handle "Do this now" external Start triggers
  useEffect(() => {
    if (!externalTrigger) return;
    const cur = timerStateRef.current;
    if (isHardFocusLocked(cur)) {
      onFocusCardScrollRef.current?.();
      return;
    }

    const nextPreset: TimerPreset =
      externalTrigger.minutes === 10 ? '10m' : externalTrigger.minutes === 50 ? '50/10' : '25/5';
    const nextSecs = externalTrigger.minutes * 60;
    const nextTaskId = externalTrigger.taskId ?? cur.linkedTaskId;
    const matchedTask = tasksRef.current.find((row) => row.id === nextTaskId);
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
    onFocusCardScrollRef.current?.();
  }, [externalTrigger, commitState]);

  // Countdown tick + visibility resume sync
  useEffect(() => {
    const syncNow = () => {
      const cur = timerStateRef.current;
      if (!cur.timerRunning) return;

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
        setQuoteIndex((q) => q + 1);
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

  // Gentle quote rotation every 90s while timer is running
  useEffect(() => {
    if (!timerState.timerRunning && !timerState.swRunning) return;
    const id = window.setInterval(() => {
      setQuoteIndex((q) => q + 1);
    }, 90_000);
    return () => window.clearInterval(id);
  }, [timerState.timerRunning, timerState.swRunning]);

  const toggleTimer = useCallback(() => {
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
      const defaultSecs = getPhaseDurationSeconds(cur.preset, cur.phase);
      const secs = Math.max(1, cur.pausedSecondsLeft > 0 ? cur.pausedSecondsLeft : defaultSecs);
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
    }
  }, [commitState]);

  const stopTimer = useCallback(() => {
    const cur = timerStateRef.current;
    if (!canStopOrResetTimer(cur)) return;
    const workSeconds = getPhaseDurationSeconds(cur.preset, 'work');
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
  }, [commitState]);

  const skipBreak = useCallback(() => {
    const cur = timerStateRef.current;
    const workSeconds = getPhaseDurationSeconds(cur.preset, 'work');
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
  }, [commitState]);

  const setActiveTab = useCallback(
    (tab: 'timer' | 'stopwatch') => {
      const cur = timerStateRef.current;
      if (isHardFocusLocked(cur)) return;
      commitState({ ...cur, activeTab: tab });
    },
    [commitState],
  );

  const setPreset = useCallback(
    (next: TimerPreset) => {
      const cur = timerStateRef.current;
      if (isHardFocusLocked(cur)) return;
      const nextWork = getPhaseDurationSeconds(next, 'work');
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
    },
    [commitState],
  );

  const setPhase = useCallback(
    (nextPhase: TimerPhase) => {
      const cur = timerStateRef.current;
      if (isHardFocusLocked(cur)) return;
      const { nextState, secondsLeft: nextSecs } = switchTimerPhase(
        cur,
        nextPhase,
        cur.timerRunning,
        Date.now(),
      );
      commitState(nextState, nextSecs);
      setQuoteIndex((q) => q + 1);
    },
    [commitState],
  );

  const setLockMode = useCallback(
    (nextLock: TimerLockMode) => {
      const cur = timerStateRef.current;
      if (isHardFocusLocked(cur) && nextLock !== 'hard') return;
      commitState({ ...cur, lockMode: nextLock });
    },
    [commitState],
  );

  const setLongBreakInterval = useCallback(
    (interval: number) => {
      const cur = timerStateRef.current;
      if (isHardFocusLocked(cur)) return;
      const safe = Math.max(2, Math.min(8, Math.round(interval)));
      commitState({ ...cur, longBreakInterval: safe });
    },
    [commitState],
  );

  const setLinkedTaskId = useCallback(
    (nextId: string) => {
      const cur = timerStateRef.current;
      const t = tasks.find((row) => row.id === nextId);
      commitState({
        ...cur,
        linkedTaskId: nextId,
        effortBucket: t ? inferEffortBucketFromCategory(t.category) : cur.effortBucket,
      });
    },
    [commitState, tasks],
  );

  const setEffortBucket = useCallback(
    (bucket: EffortBucket) => {
      const cur = timerStateRef.current;
      commitState({ ...cur, effortBucket: bucket });
    },
    [commitState],
  );

  const minimizeFullscreen = useCallback(() => {
    const cur = timerStateRef.current;
    if (isHardFocusLocked(cur)) return;
    commitState({ ...cur, fullscreenMinimized: true });
  }, [commitState]);

  const expandFullscreen = useCallback(() => {
    const cur = timerStateRef.current;
    commitState({ ...cur, fullscreenMinimized: false });
  }, [commitState]);

  const swStartPause = useCallback(() => {
    const cur = timerStateRef.current;
    if (cur.swRunning) {
      const current = cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs);
      setElapsedMs(current);
      commitState({ ...cur, swRunning: false, swBaseMs: current, swStartAtMs: 0 });
    } else {
      commitState({
        ...cur,
        activeTab: 'stopwatch',
        swRunning: true,
        swStartAtMs: Date.now(),
        fullscreenMinimized: false,
      });
    }
  }, [commitState]);

  const swLap = useCallback(() => {
    const cur = timerStateRef.current;
    if (!cur.swRunning) return;
    const current = cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs);
    commitState({ ...cur, swLaps: [formatStopwatch(current), ...cur.swLaps] });
  }, [commitState]);

  const swReset = useCallback(() => {
    const cur = timerStateRef.current;
    setElapsedMs(0);
    commitState({ ...cur, swRunning: false, swBaseMs: 0, swStartAtMs: 0, swLaps: [] });
  }, [commitState]);

  const logStopwatch = useCallback(async () => {
    const cur = timerStateRef.current;
    const current = cur.swRunning
      ? cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs)
      : cur.swBaseMs;
    const secs = Math.floor(current / 1000);
    if (secs < 10) return;

    setSavingSw(true);
    await onSessionCompleteRef.current({
      minutes: Math.max(1, Math.round(secs / 60)),
      durationSeconds: secs,
      source: 'stopwatch',
      taskId: cur.linkedTaskId || null,
      effortBucket: cur.effortBucket,
    });
    setSavingSw(false);
    swReset();
  }, [swReset]);

  const displaySecs = Math.max(0, Math.ceil(secondsLeft));
  const timeText = `${pad2(Math.floor(displaySecs / 60))}:${pad2(displaySecs % 60)}`;
  const stopwatchText = formatStopwatch(elapsedMs);
  const linkedTask = tasks.find((t) => t.id === timerState.linkedTaskId) ?? null;

  const isStopwatch = timerState.activeTab === 'stopwatch';
  const runningAny = isStopwatch ? timerState.swRunning : timerState.timerRunning;
  const hardLocked = isHardFocusLocked(timerState);
  const canPause = canPauseTimer(timerState);
  const canStopOrReset = canStopOrResetTimer(timerState);
  const showFullscreen = shouldShowFullscreenOverlay(timerState);
  const showMiniPlayer = shouldShowMiniPlayer(timerState);

  const metrics = getWheelSweepMetrics(timerState, secondsLeft, elapsedMs);
  const activeQuote = pickFocusQuote(isStopwatch ? 'stopwatch' : timerState.phase, quoteIndex);

  const pipSnapshot: PipSnapshot | null =
    runningAny || showMiniPlayer || pipOpen
      ? {
          timeText: isStopwatch ? stopwatchText.slice(0, 5) : timeText,
          phaseLabel: getPhaseLabel(timerState.activeTab, timerState.phase),
          taskTitle: linkedTask?.title || 'Deep Work Session',
          fraction: metrics.fraction,
          accentHex: getPhaseAccentHex(timerState.activeTab, timerState.phase),
          running: runningAny,
          canPause: isStopwatch ? true : canPause,
          hardLocked,
          isStopwatch,
          quoteText: activeQuote.text,
        }
      : null;

  // Sync live browser tab title, circular favicon ring, MediaSession & floating PiP window
  useEffect(() => {
    const pip = pipRef.current!;
    if (!runningAny) {
      syncBrowserTabIndicators(null);
      if (pip.isOpen() && pipSnapshot) {
        pip.update(pipSnapshot);
      }
      return;
    }

    if (pipSnapshot) {
      syncBrowserTabIndicators(pipSnapshot);
      syncMediaSessionControls(pipSnapshot, {
        onTogglePause: isStopwatch ? swStartPause : toggleTimer,
        onStop: isStopwatch ? swReset : stopTimer,
      });
      if (pip.isOpen()) {
        pip.update(pipSnapshot);
      }
    }
  }, [
    runningAny,
    pipSnapshot,
    isStopwatch,
    swStartPause,
    toggleTimer,
    swReset,
    stopTimer,
  ]);

  // Cleanup tab indicators & PiP window when unmounted
  useEffect(() => {
    const pip = pipRef.current!;
    return () => {
      syncBrowserTabIndicators(null);
      pip.close();
    };
  }, []);

  const togglePip = useCallback(async () => {
    const pip = pipRef.current!;
    if (pip.isOpen()) {
      pip.close();
      setPipOpen(false);
      return;
    }
    const snap: PipSnapshot = pipSnapshot ?? {
      timeText: isStopwatch ? stopwatchText.slice(0, 5) : timeText,
      phaseLabel: getPhaseLabel(timerState.activeTab, timerState.phase),
      taskTitle: linkedTask?.title || 'Deep Work Session',
      fraction: metrics.fraction,
      accentHex: getPhaseAccentHex(timerState.activeTab, timerState.phase),
      running: runningAny,
      canPause: isStopwatch ? true : canPause,
      hardLocked,
      isStopwatch,
      quoteText: activeQuote.text,
    };

    const opened = await pip.open(snap, {
      onTogglePause: () => {
        if (timerStateRef.current.activeTab === 'stopwatch') swStartPause();
        else toggleTimer();
      },
      onStop: () => {
        if (timerStateRef.current.activeTab === 'stopwatch') swReset();
        else stopTimer();
      },
      onFocusApp: () => {
        expandFullscreen();
      },
      onClose: () => {
        setPipOpen(false);
      },
    });
    setPipOpen(opened);
    if (opened && !hardLocked) {
      // Minimize full screen so user can immediately navigate tabs or switch browser windows cleanly
      commitState({ ...timerStateRef.current, fullscreenMinimized: true });
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
    }
  }, [
    pipSnapshot,
    isStopwatch,
    stopwatchText,
    timeText,
    timerState.activeTab,
    timerState.phase,
    linkedTask?.title,
    metrics.fraction,
    runningAny,
    canPause,
    hardLocked,
    activeQuote.text,
    swStartPause,
    toggleTimer,
    swReset,
    stopTimer,
    expandFullscreen,
    commitState,
  ]);

  return {
    timerState,
    secondsLeft,
    elapsedMs,
    timeText,
    stopwatchText,
    linkedTask,
    savingSw,
    activeQuote,
    pipOpen,
    hardLocked,
    canPause,
    canStopOrReset,
    showFullscreen,
    showMiniPlayer,
    setActiveTab,
    setPreset,
    setPhase,
    setLockMode,
    setLongBreakInterval,
    setLinkedTaskId,
    setEffortBucket,
    toggleTimer,
    stopTimer,
    skipBreak,
    minimizeFullscreen,
    expandFullscreen,
    cycleQuote: () => setQuoteIndex((q) => q + 1),
    togglePip,
    swStartPause,
    swLap,
    swReset,
    logStopwatch,
  };
}
