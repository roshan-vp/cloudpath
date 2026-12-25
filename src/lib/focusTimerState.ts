import type { EffortBucket } from './executionPlan';
import { formatLocalDate } from './dates';

export type TimerPreset = '12/3' | '25/5' | '50/10' | 'custom';
export type TimerPhase = 'work' | 'short_break' | 'long_break';
export type TimerLockMode = 'standard' | 'hard';

export interface CustomTimerDurations {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
}

export interface SessionCycleCounts {
  date: string;
  focus: number;
  shortBreak: number;
  longBreak: number;
}

export const DAILY_EMERGENCY_LIMIT = 2;

export interface EmergencyUsage {
  date: string;
  used: number;
}

export interface PersistedTimerState {
  activeTab: 'timer' | 'stopwatch';
  preset: TimerPreset;
  customDurations: CustomTimerDurations;
  phase: TimerPhase;
  lockMode: TimerLockMode;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  soundEnabled: boolean;
  sessionCounts: SessionCycleCounts;
  emergencyUsage: EmergencyUsage;
  timerRunning: boolean;
  fullscreenMinimized: boolean;
  endAtMs: number;
  pausedSecondsLeft: number;
  pausesCount: number;
  distractionsCount: number;
  linkedTaskId: string;
  effortBucket: EffortBucket;
  loggedCycleId: string | null;
  activeCycleId: string | null;
  swRunning: boolean;
  swBaseMs: number;
  swStartAtMs: number;
  swLaps: string[];
  updatedAtMs: number;
  updatedByDeviceId: string;
}

const STORAGE_KEY = 'cloudpath:focus-timer-v1';

export function isBreakPhase(phase: TimerPhase): boolean {
  return phase === 'short_break' || phase === 'long_break';
}

export function clampCustomDurations(
  custom?: Partial<CustomTimerDurations>,
): CustomTimerDurations {
  const clamp = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
  return {
    workMinutes: clamp(custom?.workMinutes, 1, 180, 25),
    shortBreakMinutes: clamp(custom?.shortBreakMinutes, 1, 30, 5),
    longBreakMinutes: clamp(custom?.longBreakMinutes, 5, 60, 15),
  };
}

export function getPresetDurations(
  preset: TimerPreset,
  custom?: Partial<CustomTimerDurations>,
): {
  workSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
} {
  if (preset === '12/3') {
    return { workSeconds: 12 * 60, shortBreakSeconds: 3 * 60, longBreakSeconds: 10 * 60 };
  }
  if (preset === '50/10') {
    return { workSeconds: 50 * 60, shortBreakSeconds: 10 * 60, longBreakSeconds: 25 * 60 };
  }
  if (preset === 'custom') {
    const c = clampCustomDurations(custom);
    return {
      workSeconds: c.workMinutes * 60,
      shortBreakSeconds: c.shortBreakMinutes * 60,
      longBreakSeconds: c.longBreakMinutes * 60,
    };
  }
  return { workSeconds: 25 * 60, shortBreakSeconds: 5 * 60, longBreakSeconds: 15 * 60 };
}

export function getPhaseDurationSeconds(
  preset: TimerPreset,
  phase: TimerPhase,
  custom?: Partial<CustomTimerDurations>,
): number {
  const { workSeconds, shortBreakSeconds, longBreakSeconds } = getPresetDurations(preset, custom);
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

export function getDefaultEmergencyUsage(dateStr = formatLocalDate(new Date())): EmergencyUsage {
  return { date: dateStr, used: 0 };
}

export function normalizeEmergencyUsage(
  usage: Partial<EmergencyUsage> | undefined,
  todayStr = formatLocalDate(new Date()),
): EmergencyUsage {
  if (!usage || usage.date !== todayStr) {
    return getDefaultEmergencyUsage(todayStr);
  }
  const used =
    typeof usage.used === 'number' && Number.isFinite(usage.used)
      ? Math.min(DAILY_EMERGENCY_LIMIT, Math.max(0, Math.floor(usage.used)))
      : 0;
  return { date: todayStr, used };
}

export function getEmergenciesRemaining(
  state: Pick<PersistedTimerState, 'emergencyUsage'>,
  todayStr = formatLocalDate(new Date()),
): number {
  const norm = normalizeEmergencyUsage(state.emergencyUsage, todayStr);
  return Math.max(0, DAILY_EMERGENCY_LIMIT - norm.used);
}

export function getDefaultPersistedTimerState(): PersistedTimerState {
  return {
    activeTab: 'timer',
    preset: '25/5',
    customDurations: { workMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15 },
    phase: 'work',
    lockMode: 'standard',
    longBreakInterval: 4,
    autoStartBreaks: true,
    autoStartFocus: false,
    soundEnabled: true,
    sessionCounts: getDefaultSessionCounts(),
    emergencyUsage: getDefaultEmergencyUsage(),
    timerRunning: false,
    fullscreenMinimized: false,
    endAtMs: 0,
    pausedSecondsLeft: 25 * 60,
    pausesCount: 0,
    distractionsCount: 0,
    linkedTaskId: '',
    effortBucket: 'building',
    loggedCycleId: null,
    activeCycleId: null,
    swRunning: false,
    swBaseMs: 0,
    swStartAtMs: 0,
    swLaps: [],
    updatedAtMs: 0,
    updatedByDeviceId: '',
  };
}

export function sanitizePersistedTimerState(rawInput: unknown): PersistedTimerState {
  const defaults = getDefaultPersistedTimerState();
  if (!rawInput || typeof rawInput !== 'object') return defaults;

  const parsed = rawInput as Partial<PersistedTimerState>;
  const rawPreset = (parsed as { preset?: string }).preset;
  const rawPhase = (parsed as { phase?: string }).phase;

  let customDurations = clampCustomDurations(parsed.customDurations);
  let preset: TimerPreset = defaults.preset;
  if (rawPreset === '12/3' || rawPreset === '50/10' || rawPreset === '25/5' || rawPreset === 'custom') {
    preset = rawPreset;
  } else if (rawPreset === '10m') {
    preset = 'custom';
    customDurations = { ...customDurations, workMinutes: 10, shortBreakMinutes: 2 };
  }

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
  const phaseSecs = getPhaseDurationSeconds(preset, phase, customDurations);
  const timerRunning = Boolean(
    parsed.timerRunning && typeof parsed.endAtMs === 'number' && parsed.endAtMs > 0,
  );
  const hardLocked = timerRunning && phase === 'work' && lockMode === 'hard';

  return {
    activeTab: parsed.activeTab === 'stopwatch' ? 'stopwatch' : 'timer',
    preset,
    customDurations,
    phase,
    lockMode,
    longBreakInterval,
    autoStartBreaks: typeof parsed.autoStartBreaks === 'boolean' ? parsed.autoStartBreaks : true,
    autoStartFocus: typeof parsed.autoStartFocus === 'boolean' ? parsed.autoStartFocus : false,
    soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    sessionCounts: normalizeSessionCounts(parsed.sessionCounts),
    emergencyUsage: normalizeEmergencyUsage(parsed.emergencyUsage),
    timerRunning,
    fullscreenMinimized: hardLocked ? false : Boolean(parsed.fullscreenMinimized),
    endAtMs: typeof parsed.endAtMs === 'number' ? parsed.endAtMs : 0,
    pausedSecondsLeft:
      typeof parsed.pausedSecondsLeft === 'number' && parsed.pausedSecondsLeft >= 0
        ? parsed.pausedSecondsLeft
        : phaseSecs,
    pausesCount:
      typeof parsed.pausesCount === 'number' && parsed.pausesCount >= 0
        ? Math.floor(parsed.pausesCount)
        : 0,
    distractionsCount:
      typeof parsed.distractionsCount === 'number' && parsed.distractionsCount >= 0
        ? Math.floor(parsed.distractionsCount)
        : 0,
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
    updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : 0,
    updatedByDeviceId: typeof parsed.updatedByDeviceId === 'string' ? parsed.updatedByDeviceId : '',
  };
}

export function loadPersistedTimerState(): PersistedTimerState {
  const defaults = getDefaultPersistedTimerState();
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return sanitizePersistedTimerState(JSON.parse(raw));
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
  state: Pick<PersistedTimerState, 'activeTab' | 'preset' | 'phase' | 'customDurations'>,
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
  const total = getPhaseDurationSeconds(state.preset, state.phase, state.customDurations);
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
  const secs = getPhaseDurationSeconds(state.preset, targetPhase, state.customDurations);
  const nextState: PersistedTimerState = {
    ...state,
    activeTab: 'timer',
    phase: targetPhase,
    timerRunning: autoStart,
    endAtMs: autoStart ? nowMs + secs * 1000 : 0,
    pausedSecondsLeft: secs,
    pausesCount: 0,
    distractionsCount: 0,
    activeCycleId: autoStart && targetPhase === 'work' ? `cycle-${nowMs}` : null,
  };
  return { nextState, secondsLeft: secs };
}

export function extendBreakByOneMinute(
  state: PersistedTimerState,
  nowMs = Date.now(),
): { nextState: PersistedTimerState; secondsLeft: number } {
  if (!isBreakPhase(state.phase)) {
    const currentSecs = state.timerRunning
      ? Math.max(0, (state.endAtMs - nowMs) / 1000)
      : state.pausedSecondsLeft;
    return { nextState: state, secondsLeft: currentSecs };
  }
  if (state.timerRunning) {
    const nextEnd = Math.max(nowMs, state.endAtMs) + 60_000;
    const rem = (nextEnd - nowMs) / 1000;
    return {
      nextState: { ...state, endAtMs: nextEnd, pausedSecondsLeft: rem },
      secondsLeft: rem,
    };
  }
  const rem = Math.max(0, state.pausedSecondsLeft) + 60;
  return {
    nextState: { ...state, pausedSecondsLeft: rem },
    secondsLeft: rem,
  };
}

export function consumeEmergencyExit(
  state: PersistedTimerState,
  nowMs = Date.now(),
): { ok: boolean; nextState: PersistedTimerState; secondsLeft: number } {
  const todayStr = formatLocalDate(new Date(nowMs));
  const norm = normalizeEmergencyUsage(state.emergencyUsage, todayStr);
  if (norm.used >= DAILY_EMERGENCY_LIMIT) {
    const currentSecs = state.timerRunning
      ? Math.max(0, (state.endAtMs - nowMs) / 1000)
      : state.pausedSecondsLeft;
    return { ok: false, nextState: { ...state, emergencyUsage: norm }, secondsLeft: currentSecs };
  }

  const workSeconds = getPhaseDurationSeconds(state.preset, 'work', state.customDurations);
  const nextState: PersistedTimerState = {
    ...state,
    phase: 'work',
    timerRunning: false,
    fullscreenMinimized: false,
    endAtMs: 0,
    pausedSecondsLeft: workSeconds,
    pausesCount: 0,
    distractionsCount: 0,
    activeCycleId: null,
    emergencyUsage: { date: todayStr, used: norm.used + 1 },
  };
  return { ok: true, nextState, secondsLeft: workSeconds };
}

/**
 * Merges a remote cross-device state into local state without overwriting newer local updates
 * and keeping per-device minimize state comfortable unless a timer was freshly started elsewhere.
 */
export function mergeRemoteTimerState(
  local: PersistedTimerState,
  rawRemote: unknown,
  localDeviceId: string,
): PersistedTimerState | null {
  const remote = sanitizePersistedTimerState(rawRemote);
  if (remote.updatedAtMs <= local.updatedAtMs) return null;
  if (remote.updatedByDeviceId && remote.updatedByDeviceId === localDeviceId) return null;

  const remoteJustStarted =
    (!local.timerRunning && remote.timerRunning) || (!local.swRunning && remote.swRunning);
  const hardLocked = isHardFocusLocked(remote);
  return {
    ...remote,
    fullscreenMinimized: hardLocked
      ? false
      : remoteJustStarted
        ? false
        : local.fullscreenMinimized,
  };
}

export interface TimerResolution {
  nextState: PersistedTimerState;
  secondsLeft: number;
  finishedWorkCycleId: string | null;
  finishedBreak: boolean;
  transitionedBreakKind: 'short_break' | 'long_break' | null;
}

/**
 * Resolves elapsed time cleanly across live ticks, browser tab close/reopen, AND cross-device handoff.
 * Enforces research checklist: counts a completed focus once, supports autoStartBreaks/autoStartFocus,
 * and never cascades multiple cycles while the app was closed.
 */
export function resolveTimerState(state: PersistedTimerState, nowMs: number): TimerResolution {
  const workSeconds = getPhaseDurationSeconds(state.preset, 'work', state.customDurations);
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
    const breakSeconds = getPhaseDurationSeconds(
      state.preset,
      nextBreakKind,
      state.customDurations,
    );

    if (!state.autoStartBreaks) {
      const nextState: PersistedTimerState = {
        ...state,
        phase: nextBreakKind,
        sessionCounts: { ...counts, focus: nextFocusCount },
        timerRunning: false,
        fullscreenMinimized: false,
        endAtMs: 0,
        pausedSecondsLeft: breakSeconds,
        pausesCount: 0,
        distractionsCount: 0,
        loggedCycleId: cycleId ?? state.loggedCycleId,
        activeCycleId: null,
      };
      return {
        nextState,
        secondsLeft: breakSeconds,
        finishedWorkCycleId,
        finishedBreak: false,
        transitionedBreakKind: nextBreakKind,
      };
    }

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
        pausesCount: 0,
        distractionsCount: 0,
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

    // Both work & auto-started break elapsed while away -> mark single cycle complete and land Idle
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
      pausesCount: 0,
      distractionsCount: 0,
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

  // Short break or long break finished -> return to Work (or auto-start if configured & within 1 cycle)
  const updatedCounts: SessionCycleCounts = {
    ...counts,
    shortBreak: state.phase === 'short_break' ? counts.shortBreak + 1 : counts.shortBreak,
    longBreak: state.phase === 'long_break' ? counts.longBreak + 1 : counts.longBreak,
  };
  const nextCycleEnd = state.endAtMs + workSeconds * 1000;
  const shouldAutoStart = state.autoStartFocus && nowMs < nextCycleEnd;
  const nextState: PersistedTimerState = {
    ...state,
    phase: 'work',
    sessionCounts: updatedCounts,
    timerRunning: shouldAutoStart,
    fullscreenMinimized: false,
    endAtMs: shouldAutoStart ? nextCycleEnd : 0,
    pausedSecondsLeft: shouldAutoStart ? (nextCycleEnd - nowMs) / 1000 : workSeconds,
    pausesCount: 0,
    distractionsCount: 0,
    activeCycleId: shouldAutoStart ? `cycle-${nowMs}` : null,
  };
  return {
    nextState,
    secondsLeft: nextState.pausedSecondsLeft,
    finishedWorkCycleId: null,
    finishedBreak: true,
    transitionedBreakKind: null,
  };
}
