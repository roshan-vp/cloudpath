import type { EffortBucket } from './executionPlan';
import { formatLocalDate } from './dates';

export type TimerPreset = '10m' | '25/5' | '50/10';
export type TimerPhase = 'work' | 'short_break' | 'long_break';
export type TimerLockMode = 'standard' | 'hard';

export interface SessionCycleCounts {
  date: string;
  focus: number;
  shortBreak: number;
  longBreak: number;
}

export interface PersistedTimerState {
  activeTab: 'timer' | 'stopwatch';
  preset: TimerPreset;
  phase: TimerPhase;
  lockMode: TimerLockMode;
  longBreakInterval: number;
  sessionCounts: SessionCycleCounts;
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

export function isBreakPhase(phase: TimerPhase): boolean {
  return phase === 'short_break' || phase === 'long_break';
}

export function getPresetDurations(preset: TimerPreset): {
  workSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
} {
  if (preset === '10m') {
    return { workSeconds: 10 * 60, shortBreakSeconds: 2 * 60, longBreakSeconds: 8 * 60 };
  }
  if (preset === '50/10') {
    return { workSeconds: 50 * 60, shortBreakSeconds: 10 * 60, longBreakSeconds: 25 * 60 };
  }
  return { workSeconds: 25 * 60, shortBreakSeconds: 5 * 60, longBreakSeconds: 15 * 60 };
}

export function getPhaseDurationSeconds(preset: TimerPreset, phase: TimerPhase): number {
  const { workSeconds, shortBreakSeconds, longBreakSeconds } = getPresetDurations(preset);
  if (phase === 'short_break') return shortBreakSeconds;
  if (phase === 'long_break') return longBreakSeconds;
  return workSeconds;
}

export function getDefaultSessionCounts(dateStr = formatLocalDate(new Date())): SessionCycleCounts {
  return { date: dateStr, focus: 0, shortBreak: 0, longBreak: 0 };
}

export function normalizeSessionCounts(
  counts: Partial<SessionCycleCounts> | undefined,
  todayStr = formatLocalDate(new Date()),
): SessionCycleCounts {
  if (!counts || counts.date !== todayStr) {
    return getDefaultSessionCounts(todayStr);
  }
  return {
    date: todayStr,
    focus: typeof counts.focus === 'number' && counts.focus >= 0 ? Math.floor(counts.focus) : 0,
    shortBreak:
      typeof counts.shortBreak === 'number' && counts.shortBreak >= 0
        ? Math.floor(counts.shortBreak)
        : 0,
    longBreak:
      typeof counts.longBreak === 'number' && counts.longBreak >= 0
        ? Math.floor(counts.longBreak)
        : 0,
  };
}

export function getDefaultPersistedTimerState(): PersistedTimerState {
  return {
    activeTab: 'timer',
    preset: '25/5',
    phase: 'work',
    lockMode: 'standard',
    longBreakInterval: 4,
    sessionCounts: getDefaultSessionCounts(),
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
    const rawPhase = (parsed as { phase?: string }).phase;
    const preset: TimerPreset =
      parsed.preset === '10m' || parsed.preset === '50/10' || parsed.preset === '25/5'
        ? parsed.preset
        : defaults.preset;

    // Migrate legacy 'break' phase cleanly to 'short_break'
    let phase: TimerPhase = 'work';
    if (rawPhase === 'short_break' || rawPhase === 'break') phase = 'short_break';
    else if (rawPhase === 'long_break') phase = 'long_break';

    const lockMode: TimerLockMode = parsed.lockMode === 'hard' ? 'hard' : 'standard';
    const longBreakInterval =
      typeof parsed.longBreakInterval === 'number' &&
      parsed.longBreakInterval >= 2 &&
      parsed.longBreakInterval <= 8
        ? Math.round(parsed.longBreakInterval)
        : 4;
    const phaseSecs = getPhaseDurationSeconds(preset, phase);
    const timerRunning = Boolean(
      parsed.timerRunning && typeof parsed.endAtMs === 'number' && parsed.endAtMs > 0,
    );
    const hardLocked = timerRunning && phase === 'work' && lockMode === 'hard';

    return {
      activeTab: parsed.activeTab === 'stopwatch' ? 'stopwatch' : 'timer',
      preset,
      phase,
      lockMode,
      longBreakInterval,
      sessionCounts: normalizeSessionCounts(parsed.sessionCounts),
      timerRunning,
      fullscreenMinimized: hardLocked ? false : Boolean(parsed.fullscreenMinimized),
      endAtMs: typeof parsed.endAtMs === 'number' ? parsed.endAtMs : 0,
      pausedSecondsLeft:
        typeof parsed.pausedSecondsLeft === 'number' && parsed.pausedSecondsLeft >= 0
          ? parsed.pausedSecondsLeft
          : phaseSecs,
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

export function isHardFocusLocked(
  state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>,
): boolean {
  return state.timerRunning && state.phase === 'work' && state.lockMode === 'hard';
}

export function canPauseTimer(
  state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>,
): boolean {
  return !isHardFocusLocked(state);
}

export function canStopOrResetTimer(
  state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>,
): boolean {
  return !isHardFocusLocked(state);
}

export function canMinimizeFullscreen(
  state: Pick<PersistedTimerState, 'timerRunning' | 'phase' | 'lockMode'>,
): boolean {
  return !isHardFocusLocked(state);
}

export function shouldShowFullscreenOverlay(
  state: Pick<
    PersistedTimerState,
    'activeTab' | 'timerRunning' | 'swRunning' | 'phase' | 'lockMode' | 'fullscreenMinimized'
  >,
): boolean {
  if (isHardFocusLocked(state)) return true;
  const active =
    (state.activeTab === 'timer' && state.timerRunning) ||
    (state.activeTab === 'stopwatch' && state.swRunning);
  if (!active) return false;
  return !state.fullscreenMinimized;
}

export function shouldShowMiniPlayer(
  state: Pick<
    PersistedTimerState,
    'activeTab' | 'timerRunning' | 'swRunning' | 'phase' | 'lockMode' | 'fullscreenMinimized'
  >,
): boolean {
  if (isHardFocusLocked(state)) return false;
  const active =
    (state.activeTab === 'timer' && state.timerRunning) ||
    (state.activeTab === 'stopwatch' && state.swRunning);
  return active && state.fullscreenMinimized;
}

export function getWheelSweepMetrics(
  state: Pick<PersistedTimerState, 'activeTab' | 'preset' | 'phase'>,
  secondsLeft: number,
  elapsedMs: number,
): {
  fraction: number;
  pct: number;
  angleDeg: number;
} {
  if (state.activeTab === 'stopwatch') {
    const cycleMs = 60_000;
    const fraction = (((elapsedMs % cycleMs) + cycleMs) % cycleMs) / cycleMs;
    return {
      fraction,
      pct: Math.round(fraction * 100),
      angleDeg: fraction * 360,
    };
  }
  const total = getPhaseDurationSeconds(state.preset, state.phase);
  if (total <= 0) return { fraction: 0, pct: 0, angleDeg: 0 };
  const clamped = Math.max(0, Math.min(total, secondsLeft));
  const fraction = Math.max(0, Math.min(1, (total - clamped) / total));
  return {
    fraction,
    pct: Math.round(fraction * 100),
    angleDeg: fraction * 360,
  };
}

export function getNextBreakPhase(
  focusCountAfterCompletion: number,
  longBreakInterval: number,
): 'short_break' | 'long_break' {
  const interval = Math.max(2, Math.round(longBreakInterval || 4));
  return focusCountAfterCompletion > 0 && focusCountAfterCompletion % interval === 0
    ? 'long_break'
    : 'short_break';
}

export function switchTimerPhase(
  state: PersistedTimerState,
  targetPhase: TimerPhase,
  autoStart = false,
  nowMs = Date.now(),
): { nextState: PersistedTimerState; secondsLeft: number } {
  if (isHardFocusLocked(state)) {
    return { nextState: state, secondsLeft: Math.max(0, (state.endAtMs - nowMs) / 1000) };
  }
  const secs = getPhaseDurationSeconds(state.preset, targetPhase);
  const nextState: PersistedTimerState = {
    ...state,
    activeTab: 'timer',
    phase: targetPhase,
    timerRunning: autoStart,
    endAtMs: autoStart ? nowMs + secs * 1000 : 0,
    pausedSecondsLeft: secs,
    activeCycleId: autoStart && targetPhase === 'work' ? `cycle-${nowMs}` : null,
  };
  return { nextState, secondsLeft: secs };
}

export interface TimerResolution {
  nextState: PersistedTimerState;
  secondsLeft: number;
  finishedWorkCycleId: string | null;
  finishedBreak: boolean;
  transitionedBreakKind: 'short_break' | 'long_break' | null;
}

/**
 * Resolves elapsed time cleanly across live ticks AND browser tab close/reopen.
 * Automatically alternates Focus -> Short Break and triggers Long Break every `longBreakInterval` focus sessions.
 */
export function resolveTimerState(state: PersistedTimerState, nowMs: number): TimerResolution {
  const workSeconds = getPhaseDurationSeconds(state.preset, 'work');
  const todayStr = formatLocalDate(new Date(nowMs));
  const counts = normalizeSessionCounts(state.sessionCounts, todayStr);

  if (!state.timerRunning) {
    return {
      nextState: counts === state.sessionCounts ? state : { ...state, sessionCounts: counts },
      secondsLeft: Math.max(0, state.pausedSecondsLeft),
      finishedWorkCycleId: null,
      finishedBreak: false,
      transitionedBreakKind: null,
    };
  }

  const remainingMs = state.endAtMs - nowMs;
  if (remainingMs > 0) {
    return {
      nextState: counts === state.sessionCounts ? state : { ...state, sessionCounts: counts },
      secondsLeft: remainingMs / 1000,
      finishedWorkCycleId: null,
      finishedBreak: false,
      transitionedBreakKind: null,
    };
  }

  if (state.phase === 'work') {
    const cycleId = state.activeCycleId;
    const isFreshCompletion = Boolean(cycleId && cycleId !== state.loggedCycleId);
    const finishedWorkCycleId = isFreshCompletion ? cycleId : null;
    const nextFocusCount = isFreshCompletion ? counts.focus + 1 : counts.focus;
    const nextBreakKind = getNextBreakPhase(nextFocusCount, state.longBreakInterval);
    const breakSeconds = getPhaseDurationSeconds(state.preset, nextBreakKind);
    const breakEndAtMs = state.endAtMs + breakSeconds * 1000;

    if (nowMs < breakEndAtMs) {
      const nextState: PersistedTimerState = {
        ...state,
        phase: nextBreakKind,
        sessionCounts: { ...counts, focus: nextFocusCount },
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
        transitionedBreakKind: nextBreakKind,
      };
    }

    const updatedCounts: SessionCycleCounts = {
      ...counts,
      focus: nextFocusCount,
      shortBreak: nextBreakKind === 'short_break' ? counts.shortBreak + 1 : counts.shortBreak,
      longBreak: nextBreakKind === 'long_break' ? counts.longBreak + 1 : counts.longBreak,
    };
    const nextState: PersistedTimerState = {
      ...state,
      phase: 'work',
      sessionCounts: updatedCounts,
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
      transitionedBreakKind: nextBreakKind,
    };
  }

  // Short break or long break finished -> return cleanly to Work (idle) and bump break counter
  const updatedCounts: SessionCycleCounts = {
    ...counts,
    shortBreak: state.phase === 'short_break' ? counts.shortBreak + 1 : counts.shortBreak,
    longBreak: state.phase === 'long_break' ? counts.longBreak + 1 : counts.longBreak,
  };
  const nextState: PersistedTimerState = {
    ...state,
    phase: 'work',
    sessionCounts: updatedCounts,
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
    transitionedBreakKind: null,
  };
}
