import { describe, expect, it } from 'vitest';
import { computeHabitStreak, computeXpSummary, getLevelProgress, xpRequiredForLevel } from './xp';
import type { HabitLog, XpEvent } from '../types';

describe('xp math and gamification rules', () => {
  it('computes level curve 100 * N^1.5 and titles accurately', () => {
    expect(xpRequiredForLevel(1)).toBe(0);
    expect(xpRequiredForLevel(2)).toBe(283);
    expect(xpRequiredForLevel(5)).toBe(1118);
    expect(xpRequiredForLevel(10)).toBe(3162);

    expect(getLevelProgress(0).level).toBe(1);
    expect(getLevelProgress(0).title).toBe('Beginner');

    expect(getLevelProgress(1118).level).toBe(5);
    expect(getLevelProgress(1118).title).toBe('Builder');

    expect(getLevelProgress(3162).level).toBe(10);
    expect(getLevelProgress(3162).title).toBe('Engineer');
  });

  it('keeps Skill XP separate from negative Weekly Balance penalties', () => {
    const now = new Date('2026-12-16T14:00:00');
    const events: XpEvent[] = [
      {
        id: '1',
        created_at: '2026-12-15T10:00:00',
        source: 'focus',
        ref_id: 'f1',
        points: 30,
        counts_toward_level: true,
        note: '50m focus',
      },
      {
        id: '2',
        created_at: '2026-12-16T13:00:00',
        source: 'slip',
        ref_id: 'h1:2026-12-16',
        points: -10,
        counts_toward_level: false,
        note: 'Slip',
      },
      {
        id: '3',
        created_at: '2026-12-09T10:00:00',
        source: 'task',
        ref_id: 't1',
        points: 20,
        counts_toward_level: true,
        note: 'Last week task',
      },
    ];

    const summary = computeXpSummary(events, now);
    expect(summary.skillXp).toBe(50);
    expect(summary.weeklyBalance).toBe(20);
    expect(summary.lastWeekBalance).toBe(20);
    expect(summary.todayPenaltyTotal).toBe(-10);
    expect(summary.recentSlipAt).toBe('2026-12-16T13:00:00');
  });

  it('resets avoid habit current clean streak on slip without losing best streak', () => {
    const logs: HabitLog[] = [
      { id: '1', habit_id: 'h1', date: '2026-12-12', status: 'clean', created_at: '' },
      { id: '2', habit_id: 'h1', date: '2026-12-13', status: 'clean', created_at: '' },
      { id: '3', habit_id: 'h1', date: '2026-12-14', status: 'clean', created_at: '' },
      { id: '4', habit_id: 'h1', date: '2026-12-15', status: 'slip', created_at: '' },
    ];

    const stats = computeHabitStreak(logs, 'h1', 'avoid', '2026-12-15');
    expect(stats.best).toBe(3);
    expect(stats.current).toBe(0);
    expect(stats.todayStatus).toBe('slip');
  });
});
