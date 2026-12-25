import { describe, expect, it } from 'vitest';
import {
  canMinimizeFullscreen,
  canPauseTimer,
  canStopOrResetTimer,
  consumeEmergencyExit,
  DAILY_EMERGENCY_LIMIT,
  extendBreakByOneMinute,
  getDefaultPersistedTimerState,
  getEmergenciesRemaining,
  getNextBreakPhase,
  getPresetDurations,
  getWheelSweepMetrics,
  isHardFocusLocked,
  mergeRemoteTimerState,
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

  it('auto-triggers short breaks first, long break on every Nth completion, and respects autoStartBreaks off', () => {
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

    const manualBreak = resolveTimerState({ ...almostLongBreak, autoStartBreaks: false }, now);
    expect(manualBreak.nextState.timerRunning).toBe(false);
    expect(manualBreak.nextState.phase).toBe('long_break');
    expect(Math.round(manualBreak.secondsLeft)).toBe(15 * 60);
  });

  it('supports 12/3 and custom presets, +1m break extension, and cross-device remote state merge', () => {
    expect(getPresetDurations('12/3')).toEqual({
      workSeconds: 12 * 60,
      shortBreakSeconds: 3 * 60,
      longBreakSeconds: 10 * 60,
    });
    expect(getPresetDurations('custom', { workMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20 })).toEqual({
      workSeconds: 40 * 60,
      shortBreakSeconds: 8 * 60,
      longBreakSeconds: 20 * 60,
    });

    const base = getDefaultPersistedTimerState();
    const inBreak = switchTimerPhase(base, 'short_break', false, 1_000_000).nextState;
    const extended = extendBreakByOneMinute(inBreak, 1_000_000);
    expect(extended.secondsLeft).toBe(5 * 60 + 60);

    // Cross-device merge: accepts newer remote state from another device, ignores own echo or older state
    const local = { ...base, updatedAtMs: 1000, updatedByDeviceId: 'dev-mobile', fullscreenMinimized: true };
    expect(
      mergeRemoteTimerState(local, { ...base, updatedAtMs: 900, updatedByDeviceId: 'dev-desktop' }, 'dev-mobile'),
    ).toBeNull();
    expect(
      mergeRemoteTimerState(local, { ...base, updatedAtMs: 2000, updatedByDeviceId: 'dev-mobile' }, 'dev-mobile'),
    ).toBeNull();

    const accepted = mergeRemoteTimerState(
      local,
      { ...base, timerRunning: true, endAtMs: 500_000, updatedAtMs: 2000, updatedByDeviceId: 'dev-desktop' },
      'dev-mobile',
    );
    expect(accepted).not.toBeNull();
    expect(accepted?.timerRunning).toBe(true);
    expect(accepted?.fullscreenMinimized).toBe(false);

    const pomodoroHalf = getWheelSweepMetrics(
      { activeTab: 'timer', preset: '12/3', phase: 'work', customDurations: base.customDurations },
      360,
      0,
    );
    expect(pomodoroHalf.pct).toBe(50);
    expect(pomodoroHalf.angleDeg).toBe(180);

    const swQuarter = getWheelSweepMetrics(
      { activeTab: 'stopwatch', preset: '25/5', phase: 'work', customDurations: base.customDurations },
      0,
      15_000,
    );
    expect(swQuarter.pct).toBe(25);
    expect(swQuarter.angleDeg).toBe(90);
  });

  it('allows up to 2 emergency exits per day in Hard Mode and resets daily', () => {
    const base = getDefaultPersistedTimerState();
    const locked = {
      ...base,
      lockMode: 'hard' as const,
      timerRunning: true,
      endAtMs: Date.now() + 600_000,
      activeCycleId: 'c-emergency',
    };

    expect(getEmergenciesRemaining(locked)).toBe(DAILY_EMERGENCY_LIMIT);

    const first = consumeEmergencyExit(locked, Date.now());
    expect(first.ok).toBe(true);
    expect(first.nextState.timerRunning).toBe(false);
    expect(first.nextState.activeCycleId).toBeNull();
    expect(getEmergenciesRemaining(first.nextState)).toBe(1);

    const second = consumeEmergencyExit({ ...first.nextState, timerRunning: true, endAtMs: Date.now() + 600_000 }, Date.now());
    expect(second.ok).toBe(true);
    expect(getEmergenciesRemaining(second.nextState)).toBe(0);

    const third = consumeEmergencyExit({ ...second.nextState, timerRunning: true, endAtMs: Date.now() + 600_000 }, Date.now());
    expect(third.ok).toBe(false);
    expect(third.nextState.timerRunning).toBe(true);
  });
});
