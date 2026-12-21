import type { EffortBucket } from './executionPlan';

export type TimerPreset = '10m' | '25/5' | '50/10';
export type TimerPhase = 'work' | 'break';
export type TimerLockMode = 'standard' | 'hard';

export interface PersistedTimerState {
  activeTab: 'timer' | 'stopwatch';
  preset: TimerPreset;
  phase: TimerPhase;
  lockMode: TimerLockMode;
  timerRunning: boolean;
  fullscreenMinimized: boolean;
  endAtMs: number;
  pausedSecondsLeft: number;
  linkedTaskId: string;
  effortBucket: EffortBucket;
  loggedCycleId: string | null;
  activeCycleId: string | null;
  swRunning: boolean;
  swBaseMs: number;
  swStartAtMs: number;
  swLaps: string[];
}

const STORAGE_KEY = 'cloudpath:focus-timer-v1';

export function getPresetDurations(preset: TimerPreset): {
  workSeconds: number;
  breakSeconds: number;
} {
  if (preset === '10m') return { workSeconds: 10 * 60, breakSeconds: 2 * 60 };
  if (preset === '50/10') return { workSeconds: 50 * 60, breakSeconds: 10 * 60 };
  return { workSeconds: 25 * 60, breakSeconds: 5 * 60 };
}

export function getDefaultPersistedTimerState(): PersistedTimerState {
  return {
    activeTab: 'timer',
    preset: '25/5',
    phase: 'work',
    lockMode: 'standard',
    timerRunning: false,
    fullscreenMinimized: false,
    endAtMs: 0,
    pausedSecondsLeft: 25 * 60,
    linkedTaskId: '',
    effortBucket: 'building',
    loggedCycleId: null,
    activeCycleId: null,
    swRunning: false,
    swBaseMs: 0,
    swStartAtMs: 0,
    swLaps: [],
  };
}

export function loadPersistedTimerState(): PersistedTimerState {
  const defaults = getDefaultPersistedTimerState();
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    const preset: TimerPreset =
      parsed.preset === '10m' || parsed.preset === '50/10' || parsed.preset === '25/5'
        ? parsed.preset
        : defaults.preset;
    const { workSeconds } = getPresetDurations(preset);
    const phase: TimerPhase = parsed.phase === 'break' ? 'break' : 'work';
    const lockMode: TimerLockMode = parsed.lockMode === 'hard' ? 'hard' : 'standard';
    const timerRunning = Boolean(
      parsed.timerRunning && typeof parsed.endAtMs === 'number' && parsed.endAtMs > 0,
    );
    const hardLocked = timerRunning && phase === 'work' && lockMode === 'hard';

    return {
      activeTab: parsed.activeTab === 'stopwatch' ? 'stopwatch' : 'timer',
      preset,
      phase,
      lockMode,
      timerRunning,
      fullscreenMinimized: hardLocked ? false : Boolean(parsed.fullscreenMinimized),
      endAtMs: typeof parsed.endAtMs === 'number' ? parsed.endAtMs : 0,
      pausedSecondsLeft:
        typeof parsed.pausedSecondsLeft === 'number' && parsed.pausedSecondsLeft >= 0
          ? parsed.pausedSecondsLeft
          : workSeconds,
      linkedTaskId: typeof parsed.linkedTaskId === 'string' ? parsed.linkedTaskId : '',
      effortBucket:
        parsed.effortBucket === 'fundamentals' || parsed.effortBucket === 'exploration'
          ? parsed.effortBucket
          : 'building',
      loggedCycleId: typeof parsed.loggedCycleId === 'string' ? parsed.loggedCycleId : null,
      activeCycleId: typeof parsed.activeCycleId === 'string' ? parsed.activeCycleId : null,
      swRunning: Boolean(parsed.swRunning && typeof parsed.swStartAtMs === 'number' && parsed.swStartAtMs > 0),
      swBaseMs: typeof parsed.swBaseMs === 'number' && parsed.swBaseMs >= 0 ? parsed.swBaseMs : 0,
      swStartAtMs: typeof parsed.swStartAtMs === 'number' ? parsed.swStartAtMs : 0,
      swLaps: Array.isArray(parsed.swLaps)
        ? parsed.swLaps.filter((l): l is string => typeof l === 'string')
        : [],
    };
  } catch {
    return defaults;
  }
}

export function savePersistedTimerState(state: PersistedTimerState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function isHardFocusLocked(state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>): boolean {
  return state.timerRunning && state.phase === 'work' && state.lockMode === 'hard';
}

export function canPauseTimer(state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>): boolean {
  return !isHardFocusLocked(state);
}

export function canStopOrResetTimer(state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>): boolean {
  return !isHardFocusLocked(state);
}

export function canMinimizeFullscreen(
  state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>,
): boolean {
  return !isHardFocusLocked(state);
}

export function shouldShowFullscreenOverlay(
  state: Pick<PersistedTimerState, 'activeTab' | 'timerRunning' | 'phase' | 'lockMode' | 'fullscreenMinimized'>,
): boolean {
  if (state.activeTab !== 'timer' || !state.timerRunning) return false;
  if (isHardFocusLocked(state)) return true;
  return !state.fullscreenMinimized;
}

export function getTimerProgressPct(
  state: Pick<PersistedTimerState, 'preset' | 'phase'>,
  secondsLeft: number,
): number {
  const { workSeconds, breakSeconds } = getPresetDurations(state.preset);
  const total = state.phase === 'work' ? workSeconds : breakSeconds;
  if (total <= 0) return 0;
  const clamped = Math.max(0, Math.min(total, secondsLeft));
  return Math.round(((total - clamped) / total) * 100);
}

export interface TimerResolution {
  nextState: PersistedTimerState;
  secondsLeft: number;
  finishedWorkCycleId: string | null;
  finishedBreak: boolean;
}

/**
 * Resolves elapsed time cleanly across live ticks AND browser tab close/reopen.
 * If Focus ended while tab was closed, transitions to Break (or Idle if Break also elapsed)
 * and reports finishedWorkCycleId once so the session is logged accurately.
 */
export function resolveTimerState(state: PersistedTimerState, nowMs: number): TimerResolution {
  const { workSeconds, breakSeconds } = getPresetDurations(state.preset);

  if (!state.timerRunning) {
    return {
      nextState: state,
      secondsLeft: Math.max(0, state.pausedSecondsLeft),
      finishedWorkCycleId: null,
      finishedBreak: false,
    };
  }

  const remainingMs = state.endAtMs - nowMs;
  if (remainingMs > 0) {
    return {
      nextState: state,
      secondsLeft: remainingMs / 1000,
      finishedWorkCycleId: null,
      finishedBreak: false,
    };
  }

  if (state.phase === 'work') {
    const cycleId = state.activeCycleId;
    const finishedWorkCycleId =
      cycleId && cycleId !== state.loggedCycleId ? cycleId : null;
    const breakEndAtMs = state.endAtMs + breakSeconds * 1000;

    if (nowMs < breakEndAtMs) {
      const nextState: PersistedTimerState = {
        ...state,
        phase: 'break',
        timerRunning: true,
        fullscreenMinimized: false,
        endAtMs: breakEndAtMs,
        pausedSecondsLeft: (breakEndAtMs - nowMs) / 1000,
        loggedCycleId: cycleId ?? state.loggedCycleId,
        activeCycleId: null,
      };
      return {
        nextState,
        secondsLeft: (breakEndAtMs - nowMs) / 1000,
        finishedWorkCycleId,
        finishedBreak: false,
      };
    }

    const nextState: PersistedTimerState = {
      ...state,
      phase: 'work',
      timerRunning: false,
      fullscreenMinimized: false,
      endAtMs: 0,
      pausedSecondsLeft: workSeconds,
      loggedCycleId: cycleId ?? state.loggedCycleId,
      activeCycleId: null,
    };
    return {
      nextState,
      secondsLeft: workSeconds,
      finishedWorkCycleId,
      finishedBreak: true,
    };
  }

  const nextState: PersistedTimerState = {
    ...state,
    phase: 'work',
    timerRunning: false,
    fullscreenMinimized: false,
    endAtMs: 0,
    pausedSecondsLeft: workSeconds,
    activeCycleId: null,
  };
  return {
    nextState,
    secondsLeft: workSeconds,
    finishedWorkCycleId: null,
    finishedBreak: true,
  };
}
