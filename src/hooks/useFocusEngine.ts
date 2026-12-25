import { useCallback, useEffect, useRef, useState } from 'react';
import { pad2 } from '../lib/dates';
import { inferEffortBucketFromCategory, type EffortBucket } from '../lib/executionPlan';
import { pickFocusQuote } from '../lib/focusQuotes';
import {
  canPauseTimer,
  canStopOrResetTimer,
  clampCustomDurations,
  consumeEmergencyExit,
  extendBreakByOneMinute,
  getEmergenciesRemaining,
  getPhaseDurationSeconds,
  getPresetDurations,
  getWheelSweepMetrics,
  isHardFocusLocked,
  loadPersistedTimerState,
  mergeRemoteTimerState,
  resolveTimerState,
  savePersistedTimerState,
  shouldShowFullscreenOverlay,
  shouldShowMiniPlayer,
  switchTimerPhase,
  type CustomTimerDurations,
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
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Task } from '../types';

export interface ExternalFocusTrigger {
  key: number;
  minutes: 10 | 12 | 25 | 50;
  taskId: string | null;
}

export type TimerSyncStatus = 'local' | 'live' | 'setup_needed';

export interface PendingStartRequest {
  mode: 'timer' | 'stopwatch';
  minutes: number;
  seconds: number;
  phase: TimerPhase;
  taskId: string | null;
  taskTitle: string;
  lockMode: TimerLockMode;
  overridePreset?: TimerPreset;
  overrideCustom?: CustomTimerDurations;
}

interface UseFocusEngineOptions {
  userId?: string;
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

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'ssr-device';
  try {
    const key = 'cloudpath:device-id';
    const existing = window.sessionStorage?.getItem(key);
    if (existing) return existing;
    const created = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage?.setItem(key, created);
    return created;
  } catch {
    return `dev-${Math.random().toString(36).slice(2, 9)}`;
  }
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

function requestNotificationPermissionLazily(): void {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') {
    void Notification.requestPermission().catch(() => {});
  }
}

function notifyPhaseFinished(title: string, body: string): void {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body });
  } catch {
    // ignore mobile notification restriction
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
  userId,
  tasks,
  externalTrigger,
  onSessionComplete,
  onAfterWorkSession,
  onFocusCardScroll,
}: UseFocusEngineOptions) {
  const deviceIdRef = useRef<string>(getOrCreateDeviceId());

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
  const [pendingStart, setPendingStart] = useState<PendingStartRequest | null>(null);
  const [syncStatus, setSyncStatus] = useState<TimerSyncStatus>(() =>
    userId && isSupabaseConfigured ? 'live' : 'local',
  );

  const pipRef = useRef<FloatingPipController | null>(null);
  if (!pipRef.current) {
    pipRef.current = new FloatingPipController();
  }

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const onSessionCompleteRef = useRef(onSessionComplete);
  onSessionCompleteRef.current = onSessionComplete;
  const onAfterWorkSessionRef = useRef(onAfterWorkSession);
  onAfterWorkSessionRef.current = onAfterWorkSession;
  const onFocusCardScrollRef = useRef(onFocusCardScroll);
  onFocusCardScrollRef.current = onFocusCardScroll;

  const pushToCloud = useCallback(async (snapshot: PersistedTimerState) => {
    const uid = userIdRef.current;
    if (!uid || !isSupabaseConfigured) return;
    try {
      const { error } = await supabase.from('focus_timer_state').upsert(
        {
          user_id: uid,
          state: snapshot,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
      if (error) {
        const msg = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase();
        if (msg.includes('42p01') || msg.includes('focus_timer_state') || msg.includes('does not exist')) {
          setSyncStatus('setup_needed');
        }
      } else {
        setSyncStatus('live');
      }
    } catch {
      // keep local state unaffected on transient offline failure
    }
  }, []);

  const commitState = useCallback(
    (next: PersistedTimerState, nextSecs?: number, options?: { skipCloud?: boolean }) => {
      const stamped: PersistedTimerState = options?.skipCloud
        ? next
        : {
            ...next,
            updatedAtMs: Date.now(),
            updatedByDeviceId: deviceIdRef.current,
          };
      timerStateRef.current = stamped;
      setTimerState(stamped);
      if (typeof nextSecs === 'number') setSecondsLeft(nextSecs);
      savePersistedTimerState(stamped);
      if (!options?.skipCloud) {
        void pushToCloud(stamped);
      }
    },
    [pushToCloud],
  );

  const applyRemoteSnapshot = useCallback(
    (rawRemote: unknown) => {
      const merged = mergeRemoteTimerState(timerStateRef.current, rawRemote, deviceIdRef.current);
      if (!merged) return;
      const resolved = resolveTimerState(merged, Date.now());
      commitState(resolved.nextState, resolved.secondsLeft, { skipCloud: true });
      if (resolved.nextState.swRunning) {
        setElapsedMs(
          resolved.nextState.swBaseMs +
            Math.max(0, Date.now() - resolved.nextState.swStartAtMs),
        );
      } else {
        setElapsedMs(resolved.nextState.swBaseMs);
      }
    },
    [commitState],
  );

  // Hydrate + subscribe to real-time cross-device changes via Supabase
  useEffect(() => {
    if (!userId || !isSupabaseConfigured) {
      setSyncStatus('local');
      return;
    }

    let cancelled = false;

    const pullLatest = async () => {
      try {
        const { data, error } = await supabase
          .from('focus_timer_state')
          .select('state')
          .eq('user_id', userId)
          .maybeSingle();

        if (cancelled) return;
        if (error) {
          const msg = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase();
          if (msg.includes('42p01') || msg.includes('focus_timer_state') || msg.includes('does not exist')) {
            setSyncStatus('setup_needed');
          }
          return;
        }
        setSyncStatus('live');
        if (data?.state) {
          applyRemoteSnapshot(data.state);
        }
      } catch {
        // ignore transient offline fetch
      }
    };

    void pullLatest();

    const channel = supabase
      .channel(`focus-timer-sync-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'focus_timer_state',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as { state?: unknown } | undefined;
          if (row?.state) {
            applyRemoteSnapshot(row.state);
          }
        },
      )
      .subscribe();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pullLatest();
      }
    };
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId, applyRemoteSnapshot]);

  const handleWorkCompleted = useCallback((snapshot: PersistedTimerState) => {
    const { workSeconds } = getPresetDurations(snapshot.preset, snapshot.customDurations);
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

  // If a session completed while browser tab/phone was closed, log once on mount
  const startupHandledRef = useRef(false);
  useEffect(() => {
    if (startupHandledRef.current) return;
    startupHandledRef.current = true;
    const init = initialRef.current;
    if (!init) return;
    savePersistedTimerState(init.nextState);
    if (init.finishedWorkCycleId) {
      if (init.nextState.soundEnabled) playChime();
      handleWorkCompleted(init.nextState);
    }
  }, [handleWorkCompleted]);

  // Handle "Do this now" / "Streak 10m" external Start triggers -> stage confirmation modal
  useEffect(() => {
    if (!externalTrigger) return;
    const cur = timerStateRef.current;
    if (isHardFocusLocked(cur)) {
      onFocusCardScrollRef.current?.();
      return;
    }

    const nextPreset: TimerPreset =
      externalTrigger.minutes === 12
        ? '12/3'
        : externalTrigger.minutes === 50
          ? '50/10'
          : externalTrigger.minutes === 10
            ? 'custom'
            : '25/5';
    const nextCustom =
      externalTrigger.minutes === 10
        ? { ...cur.customDurations, workMinutes: 10, shortBreakMinutes: 2 }
        : cur.customDurations;
    const nextSecs = externalTrigger.minutes * 60;
    const nextTaskId = externalTrigger.taskId ?? (cur.linkedTaskId || null);
    const matchedTask = tasksRef.current.find((row) => row.id === nextTaskId);

    setPendingStart({
      mode: 'timer',
      minutes: externalTrigger.minutes,
      seconds: nextSecs,
      phase: 'work',
      taskId: nextTaskId,
      taskTitle: matchedTask?.title || 'Deep Work Session',
      lockMode: cur.lockMode,
      overridePreset: nextPreset,
      overrideCustom: nextCustom,
    });
    onFocusCardScrollRef.current?.();
  }, [externalTrigger]);

  // Countdown tick + visibility resume sync
  useEffect(() => {
    const syncNow = () => {
      const cur = timerStateRef.current;
      if (!cur.timerRunning) return;

      const now = Date.now();
      const res = resolveTimerState(cur, now);
      if (res.finishedWorkCycleId || res.finishedBreak || res.nextState !== cur) {
        // Deduplicate cross-device completion: primary originator logs immediately; backup device only if > 2.5s overdue
        const isOriginator =
          !cur.updatedByDeviceId ||
          cur.updatedByDeviceId === deviceIdRef.current ||
          now - cur.endAtMs > 2500;

        commitState(res.nextState, res.secondsLeft);

        if (res.finishedWorkCycleId && isOriginator) {
          if (res.nextState.soundEnabled) playChime();
          notifyPhaseFinished(
            'Focus session complete',
            res.transitionedBreakKind === 'long_break'
              ? 'Time for a well-earned Long Break.'
              : 'Time for a Short Break — step away and stretch.',
          );
          handleWorkCompleted(res.nextState);
        } else if (res.finishedBreak) {
          if (res.nextState.soundEnabled) playChime();
          notifyPhaseFinished('Break complete', 'Ready to start your next focus round.');
          setQuoteIndex((q) => q + 1);
        }
      } else {
        setSecondsLeft(res.secondsLeft);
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
          pausesCount: cur.phase === 'work' ? cur.pausesCount + 1 : cur.pausesCount,
        },
        rem,
      );
    } else {
      requestNotificationPermissionLazily();
      const defaultSecs = getPhaseDurationSeconds(cur.preset, cur.phase, cur.customDurations);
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
    const workSeconds = getPhaseDurationSeconds(cur.preset, 'work', cur.customDurations);
    commitState(
      {
        ...cur,
        phase: 'work',
        timerRunning: false,
        fullscreenMinimized: false,
        endAtMs: 0,
        pausedSecondsLeft: workSeconds,
        pausesCount: 0,
        distractionsCount: 0,
        activeCycleId: null,
      },
      workSeconds,
    );
  }, [commitState]);

  const skipBreak = useCallback(() => {
    const cur = timerStateRef.current;
    const workSeconds = getPhaseDurationSeconds(cur.preset, 'work', cur.customDurations);
    commitState(
      {
        ...cur,
        phase: 'work',
        timerRunning: false,
        fullscreenMinimized: false,
        endAtMs: 0,
        pausedSecondsLeft: workSeconds,
        pausesCount: 0,
        distractionsCount: 0,
        activeCycleId: null,
      },
      workSeconds,
    );
  }, [commitState]);

  const addOneMinuteBreak = useCallback(() => {
    const cur = timerStateRef.current;
    const { nextState, secondsLeft: nextSecs } = extendBreakByOneMinute(cur, Date.now());
    commitState(nextState, nextSecs);
  }, [commitState]);

  const recordDistraction = useCallback(() => {
    const cur = timerStateRef.current;
    if (cur.phase !== 'work') return;
    commitState({ ...cur, distractionsCount: cur.distractionsCount + 1 });
  }, [commitState]);

  const requestStartTimer = useCallback(() => {
    const cur = timerStateRef.current;
    if (cur.timerRunning) {
      toggleTimer();
      return;
    }
    const defaultSecs = getPhaseDurationSeconds(cur.preset, cur.phase, cur.customDurations);
    const secs = Math.max(1, cur.pausedSecondsLeft > 0 ? cur.pausedSecondsLeft : defaultSecs);
    const matchedTask = tasksRef.current.find((t) => t.id === cur.linkedTaskId);
    setPendingStart({
      mode: 'timer',
      minutes: Math.max(1, Math.round(secs / 60)),
      seconds: secs,
      phase: cur.phase,
      taskId: cur.linkedTaskId || null,
      taskTitle: matchedTask?.title || 'Deep Work Session',
      lockMode: cur.lockMode,
    });
  }, [toggleTimer]);

  const requestStartStopwatch = useCallback(() => {
    const cur = timerStateRef.current;
    if (cur.swRunning) {
      const current = cur.swBaseMs + Math.max(0, Date.now() - cur.swStartAtMs);
      setElapsedMs(current);
      commitState({ ...cur, swRunning: false, swBaseMs: current, swStartAtMs: 0 });
      return;
    }
    const matchedTask = tasksRef.current.find((t) => t.id === cur.linkedTaskId);
    setPendingStart({
      mode: 'stopwatch',
      minutes: 0,
      seconds: Math.floor(cur.swBaseMs / 1000),
      phase: 'work',
      taskId: cur.linkedTaskId || null,
      taskTitle: matchedTask?.title || 'Deep Work Session',
      lockMode: cur.lockMode,
    });
  }, [commitState]);

  const confirmPendingStart = useCallback(
    (overrideLockMode?: TimerLockMode) => {
      const req = pendingStart;
      if (!req) return;
      setPendingStart(null);
      const cur = timerStateRef.current;
      requestNotificationPermissionLazily();

      if (req.mode === 'stopwatch') {
        commitState({
          ...cur,
          activeTab: 'stopwatch',
          swRunning: true,
          swStartAtMs: Date.now(),
          fullscreenMinimized: false,
        });
        return;
      }

      const nextTaskId = req.taskId ?? cur.linkedTaskId;
      const matchedTask = tasksRef.current.find((row) => row.id === nextTaskId);
      const nextBucket = matchedTask
        ? inferEffortBucketFromCategory(matchedTask.category)
        : cur.effortBucket;

      const secs = Math.max(1, req.seconds);
      const nextState: PersistedTimerState = {
        ...cur,
        activeTab: 'timer',
        preset: req.overridePreset ?? cur.preset,
        customDurations: req.overrideCustom ?? cur.customDurations,
        phase: req.phase,
        lockMode: overrideLockMode ?? req.lockMode,
        timerRunning: true,
        fullscreenMinimized: false,
        endAtMs: Date.now() + secs * 1000,
        pausedSecondsLeft: secs,
        pausesCount: req.overridePreset ? 0 : cur.pausesCount,
        distractionsCount: req.overridePreset ? 0 : cur.distractionsCount,
        linkedTaskId: nextTaskId || '',
        effortBucket: nextBucket,
        activeCycleId:
          req.phase === 'work' ? cur.activeCycleId ?? newCycleId() : null,
      };
      commitState(nextState, secs);
    },
    [pendingStart, commitState],
  );

  const cancelPendingStart = useCallback(() => {
    setPendingStart(null);
  }, []);

  const triggerEmergencyExit = useCallback((): boolean => {
    const cur = timerStateRef.current;
    const res = consumeEmergencyExit(cur, Date.now());
    if (!res.ok) return false;
    commitState(res.nextState, res.secondsLeft);
    return true;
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
      const nextWork = getPhaseDurationSeconds(next, 'work', cur.customDurations);
      commitState(
        {
          ...cur,
          preset: next,
          phase: 'work',
          timerRunning: false,
          endAtMs: 0,
          pausedSecondsLeft: nextWork,
          pausesCount: 0,
          distractionsCount: 0,
          activeCycleId: null,
        },
        nextWork,
      );
    },
    [commitState],
  );

  const setCustomDurations = useCallback(
    (patch: Partial<CustomTimerDurations>) => {
      const cur = timerStateRef.current;
      if (isHardFocusLocked(cur)) return;
      const mergedCustom = clampCustomDurations({ ...cur.customDurations, ...patch });
      const nextSecs = getPhaseDurationSeconds('custom', cur.phase, mergedCustom);
      commitState(
        {
          ...cur,
          preset: 'custom',
          customDurations: mergedCustom,
          timerRunning: false,
          endAtMs: 0,
          pausedSecondsLeft: nextSecs,
          activeCycleId: null,
        },
        nextSecs,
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

  const setAutoStartBreaks = useCallback(
    (val: boolean) => {
      const cur = timerStateRef.current;
      commitState({ ...cur, autoStartBreaks: val });
    },
    [commitState],
  );

  const setAutoStartFocus = useCallback(
    (val: boolean) => {
      const cur = timerStateRef.current;
      commitState({ ...cur, autoStartFocus: val });
    },
    [commitState],
  );

  const setSoundEnabled = useCallback(
    (val: boolean) => {
      const cur = timerStateRef.current;
      commitState({ ...cur, soundEnabled: val });
    },
    [commitState],
  );

  const setLinkedTaskId = useCallback(
    (nextId: string) => {
      const cur = timerStateRef.current;
      const t = tasksRef.current.find((row) => row.id === nextId);
      commitState({
        ...cur,
        linkedTaskId: nextId,
        effortBucket: t ? inferEffortBucketFromCategory(t.category) : cur.effortBucket,
      });
    },
    [commitState],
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
    const next = { ...cur, fullscreenMinimized: true };
    timerStateRef.current = next;
    setTimerState(next);
    savePersistedTimerState(next);
  }, []);

  const expandFullscreen = useCallback(() => {
    const cur = timerStateRef.current;
    const next = { ...cur, fullscreenMinimized: false };
    timerStateRef.current = next;
    setTimerState(next);
    savePersistedTimerState(next);
  }, []);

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
  const emergenciesRemaining = getEmergenciesRemaining(timerState);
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
  }, [runningAny, pipSnapshot, isStopwatch, swStartPause, toggleTimer, swReset, stopTimer]);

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
      minimizeFullscreen();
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
    minimizeFullscreen,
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
    pendingStart,
    emergenciesRemaining,
    syncStatus,
    hardLocked,
    canPause,
    canStopOrReset,
    showFullscreen,
    showMiniPlayer,
    setActiveTab,
    setPreset,
    setCustomDurations,
    setPhase,
    setLockMode,
    setLongBreakInterval,
    setAutoStartBreaks,
    setAutoStartFocus,
    setSoundEnabled,
    setLinkedTaskId,
    setEffortBucket,
    requestStartTimer,
    requestStartStopwatch,
    confirmPendingStart,
    cancelPendingStart,
    triggerEmergencyExit,
    toggleTimer,
    stopTimer,
    skipBreak,
    addOneMinuteBreak,
    recordDistraction,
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
