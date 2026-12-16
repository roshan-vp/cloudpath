import { describe, expect, it } from 'vitest';
import { calculateStreakStats } from './streaks';

describe('calculateStreakStats', () => {
  it('returns zero stats when no checkins exist', () => {
    const res = calculateStreakStats([], '2026-12-15');
    expect(res.current).toBe(0);
    expect(res.best).toBe(0);
    expect(res.total).toBe(0);
    expect(res.checkedToday).toBe(false);
    expect(res.missedYesterday).toBe(false);
    expect(res.last7Days).toHaveLength(7);
  });

  it('computes current, best, total, and never-miss-twice flag accurately', () => {
    const res = calculateStreakStats(
      ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-14', '2026-12-15'],
      '2026-12-15',
    );
    expect(res.current).toBe(2);
    expect(res.best).toBe(3);
    expect(res.total).toBe(5);
    expect(res.checkedToday).toBe(true);
    expect(res.missedYesterday).toBe(false);
  });

  it('flags missedYesterday when yesterday is missing and user has prior history', () => {
    const res = calculateStreakStats(['2026-12-12', '2026-12-13'], '2026-12-15');
    expect(res.current).toBe(0);
    expect(res.best).toBe(2);
    expect(res.checkedToday).toBe(false);
    expect(res.missedYesterday).toBe(true);
    expect(res.canUseShield).toBe(true);
  });

  it('preserves streak when weekly shield protects yesterday', () => {
    const res = calculateStreakStats(
      ['2026-12-12', '2026-12-13', '2026-12-15'],
      '2026-12-15',
      ['2026-12-14'],
    );
    expect(res.current).toBe(4);
    expect(res.shieldUsedThisWeek).toBe(true);
    expect(res.canUseShield).toBe(false);
    expect(res.last7Days.find((d) => d.date === '2026-12-14')?.shielded).toBe(true);
  });
});
