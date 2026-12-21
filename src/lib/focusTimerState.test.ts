import { describe, expect, it } from 'vitest';
import {
  canMinimizeFullscreen,
  canPauseTimer,
  canStopOrResetTimer,
  getDefaultPersistedTimerState,
  getTimerProgressPct,
  isHardFocusLocked,
  resolveTimerState,
  shouldShowFullscreenOverlay,
} from './focusTimerState';

describe('focusTimerState persistence and hard/standard mode rules', () => {
  it('locks pause/stop/minimize during hard mode focus, unlocks during break and in standard mode', () => {
    expect(isHardFocusLocked({ timerRunning: true, phase: 'work', lockMode: 'hard' })).toBe(true);
    expect(canPauseTimer({ timerRunning: true, phase: 'work', lockMode: 'hard' })).toBe(false);
    expect(canStopOrResetTimer({ timerRunning: true, phase: 'work', lockMode: 'hard' })).toBe(false);
    expect(canMinimizeFullscreen({ timerRunning: true, phase: 'work', lockMode: 'hard' })).toBe(false);
    expect(
      shouldShowFullscreenOverlay({
        activeTab: 'timer',
        timerRunning: true,
        phase: 'work',
        lockMode: 'hard',
        fullscreenMinimized: true,
      }),
    ).toBe(true);

    // During break in hard mode, user CAN stop and minimize
    expect(isHardFocusLocked({ timerRunning: true, phase: 'break', lockMode: 'hard' })).toBe(false);
    expect(canStopOrResetTimer({ timerRunning: true, phase: 'break', lockMode: 'hard' })).toBe(true);
    expect(canMinimizeFullscreen({ timerRunning: true, phase: 'break', lockMode: 'hard' })).toBe(true);

    // In standard mode, pause, stop, and minimize always work
    expect(canPauseTimer({ timerRunning: true, phase: 'work', lockMode: 'standard' })).toBe(true);
    expect(canStopOrResetTimer({ timerRunning: true, phase: 'work', lockMode: 'standard' })).toBe(true);
    expect(canMinimizeFullscreen({ timerRunning: true, phase: 'work', lockMode: 'standard' })).toBe(true);
    expect(
      shouldShowFullscreenOverlay({
        activeTab: 'timer',
        timerRunning: true,
        phase: 'work',
        lockMode: 'standard',
        fullscreenMinimized: true,
      }),
    ).toBe(false);
  });

  it('computes accurate timer completion percentage', () => {
    expect(getTimerProgressPct({ preset: '25/5', phase: 'work' }, 15 * 60)).toBe(40);
    expect(getTimerProgressPct({ preset: '25/5', phase: 'break' }, 2.5 * 60)).toBe(50);
  });

  it('continues counting down accurately across tab close and transitions to break when reopened', () => {
    const start = Date.UTC(2026, 11, 20, 10, 0, 0);
    const focusEnd = start + 25 * 60 * 1000;
    const base = {
      ...getDefaultPersistedTimerState(),
      preset: '25/5' as const,
      phase: 'work' as const,
      lockMode: 'hard' as const,
      timerRunning: true,
      endAtMs: focusEnd,
      activeCycleId: 'cycle-1',
    };

    // Reopened 10 minutes into focus: 15 minutes left
    const midFocus = resolveTimerState(base, start + 10 * 60 * 1000);
    expect(midFocus.secondsLeft).toBe(15 * 60);
    expect(midFocus.finishedWorkCycleId).toBeNull();
    expect(midFocus.nextState.phase).toBe('work');

    // Reopened 27 minutes after start (2m into 5m break): enters break with 3m left and reports completed focus cycle
    const midBreak = resolveTimerState(base, start + 27 * 60 * 1000);
    expect(midBreak.finishedWorkCycleId).toBe('cycle-1');
    expect(midBreak.nextState.phase).toBe('break');
    expect(midBreak.nextState.timerRunning).toBe(true);
    expect(midBreak.secondsLeft).toBe(3 * 60);

    // Reopened 40 minutes later (after break ended too): resets cleanly to ready work state and logs work once
    const afterAll = resolveTimerState(base, start + 40 * 60 * 1000);
    expect(afterAll.finishedWorkCycleId).toBe('cycle-1');
    expect(afterAll.nextState.phase).toBe('work');
    expect(afterAll.nextState.timerRunning).toBe(false);
    expect(afterAll.secondsLeft).toBe(25 * 60);
  });
});
