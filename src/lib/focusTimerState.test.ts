import { describe, expect, it } from 'vitest';
import {
  canMinimizeFullscreen,
  canPauseTimer,
  canStopOrResetTimer,
  getDefaultPersistedTimerState,
  getNextBreakPhase,
  getWheelSweepMetrics,
  isHardFocusLocked,
  resolveTimerState,
  shouldShowFullscreenOverlay,
  shouldShowMiniPlayer,
  switchTimerPhase,
} from './focusTimerState';

describe('focusTimerState', () => {
  it('locks pause, stop, minimize, and mini-player during Hard Mode Focus but unlocks on Break', () => {
    const base = getDefaultPersistedTimerState();
    const hardFocus = {
      ...base,
      lockMode: 'hard' as const,
      phase: 'work' as const,
      timerRunning: true,
      endAtMs: Date.now() + 60_000,
    };

    expect(isHardFocusLocked(hardFocus)).toBe(true);
    expect(canPauseTimer(hardFocus)).toBe(false);
    expect(canStopOrResetTimer(hardFocus)).toBe(false);
    expect(canMinimizeFullscreen(hardFocus)).toBe(false);
    expect(shouldShowFullscreenOverlay({ ...hardFocus, fullscreenMinimized: true })).toBe(true);
    expect(shouldShowMiniPlayer({ ...hardFocus, fullscreenMinimized: true })).toBe(false);

    const hardShortBreak = { ...hardFocus, phase: 'short_break' as const };
    expect(isHardFocusLocked(hardShortBreak)).toBe(false);
    expect(canPauseTimer(hardShortBreak)).toBe(true);
    expect(canStopOrResetTimer(hardShortBreak)).toBe(true);
    expect(canMinimizeFullscreen(hardShortBreak)).toBe(true);
    expect(shouldShowFullscreenOverlay({ ...hardShortBreak, fullscreenMinimized: true })).toBe(false);
    expect(shouldShowMiniPlayer({ ...hardShortBreak, fullscreenMinimized: true })).toBe(true);
  });

  it('auto-triggers short breaks first and long break on every Nth completed focus session', () => {
    expect(getNextBreakPhase(1, 4)).toBe('short_break');
    expect(getNextBreakPhase(3, 4)).toBe('short_break');
    expect(getNextBreakPhase(4, 4)).toBe('long_break');
    expect(getNextBreakPhase(8, 4)).toBe('long_break');

    const now = Date.now();
    const base = getDefaultPersistedTimerState();
    const almostLongBreak = {
      ...base,
      preset: '25/5' as const,
      phase: 'work' as const,
      longBreakInterval: 4,
      sessionCounts: { ...base.sessionCounts, focus: 3 },
      timerRunning: true,
      endAtMs: now - 5_000,
      activeCycleId: 'c4',
    };

    const res = resolveTimerState(almostLongBreak, now);
    expect(res.finishedWorkCycleId).toBe('c4');
    expect(res.transitionedBreakKind).toBe('long_break');
    expect(res.nextState.phase).toBe('long_break');
    expect(res.nextState.sessionCounts.focus).toBe(4);
    expect(Math.round(res.secondsLeft)).toBe(15 * 60 - 5);
  });

  it('supports Stopwatch full-screen/mini-player and smooth wheel sweep math', () => {
    const base = getDefaultPersistedTimerState();
    const swActive = { ...base, activeTab: 'stopwatch' as const, swRunning: true };
    expect(shouldShowFullscreenOverlay(swActive)).toBe(true);
    expect(shouldShowMiniPlayer(swActive)).toBe(false);
    expect(shouldShowFullscreenOverlay({ ...swActive, fullscreenMinimized: true })).toBe(false);
    expect(shouldShowMiniPlayer({ ...swActive, fullscreenMinimized: true })).toBe(true);

    const pomodoroHalf = getWheelSweepMetrics({ activeTab: 'timer', preset: '10m', phase: 'work' }, 300, 0);
    expect(pomodoroHalf.pct).toBe(50);
    expect(pomodoroHalf.angleDeg).toBe(180);

    const swQuarter = getWheelSweepMetrics({ activeTab: 'stopwatch', preset: '25/5', phase: 'work' }, 0, 15_000);
    expect(swQuarter.pct).toBe(25);
    expect(swQuarter.angleDeg).toBe(90);

    const switched = switchTimerPhase(base, 'long_break', true, 1_000_000);
    expect(switched.nextState.phase).toBe('long_break');
    expect(switched.secondsLeft).toBe(15 * 60);
  });
});
