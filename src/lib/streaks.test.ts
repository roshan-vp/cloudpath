import { describe, expect, it } from 'vitest';
import { calculateStreakStats, isLateNightStreakWindow } from './streaks';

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

  it('requires 2 hours of timer work per day and gates streak freeze on 1h or 1.5h weekly average', () => {
    // Missed 2026-12-14, prior days averaged < 1.5h/day -> NOT freeze qualified
    const lowWeek = calculateStreakStats([], '2026-12-15', [], {
      byDayMinutes: {
        '2026-12-12': 120,
        '2026-12-13': 120,
        '2026-12-15': 60, // only 1h today -> not done yet
      },
      weeklyAvgHoursRequired: 1.5,
    });
    expect(lowWeek.checkedToday).toBe(false);
    expect(lowWeek.todayFocusMinutes).toBe(60);
    expect(lowWeek.freezeQualified).toBe(false);
    expect(lowWeek.canUseShield).toBe(false);

    // High weekly avg (>= 1.5h/day = 630m over 7 days) + missed 1 day -> freeze qualified!
    const highWeek = calculateStreakStats([], '2026-12-15', [], {
      byDayMinutes: {
        '2026-12-08': 120,
        '2026-12-09': 120,
        '2026-12-10': 120,
        '2026-12-11': 120,
        '2026-12-12': 120,
        '2026-12-13': 120, // 720m / 7 = 1.7h/day
        '2026-12-15': 125, // >= 2h today -> done!
      },
      weeklyAvgHoursRequired: 1.5,
    });
    expect(highWeek.checkedToday).toBe(true);
    expect(highWeek.freezeQualified).toBe(true);
    expect(highWeek.canUseShield).toBe(true);
    expect(highWeek.weeklyAvgHours).toBeGreaterThanOrEqual(1.5);
  });

  it('permits 10-minute streak fallback ONLY after 11:00 PM when 2 hours were not completed', () => {
    expect(isLateNightStreakWindow(new Date('2026-12-24T22:59:00'))).toBe(false);
    expect(isLateNightStreakWindow(new Date('2026-12-24T23:00:00'))).toBe(true);

    // Before 11 PM with 30m logged (even if bad_day DB row existed): NOT allowed
    const before11 = calculateStreakStats([], '2026-12-24', [], {
      byDayMinutes: { '2026-12-24': 30 },
      badDayDates: ['2026-12-24'],
      lateNightTodayMinutes: 0,
      isLateNightWindow: false,
    });
    expect(before11.checkedToday).toBe(false);
    expect(before11.savedByLateNightFallback).toBe(false);

    // After 11 PM, still 0m logged after 11 PM (only 30m from afternoon): NOT enough yet
    const after11NeedWork = calculateStreakStats([], '2026-12-24', [], {
      byDayMinutes: { '2026-12-24': 30 },
      lateNightTodayMinutes: 0,
      isLateNightWindow: true,
    });
    expect(after11NeedWork.checkedToday).toBe(false);
    expect(after11NeedWork.lateNightWindowOpen).toBe(true);

    // After 11 PM with 10m done after 11 PM -> streak saved!
    const after11Saved = calculateStreakStats([], '2026-12-24', [], {
      byDayMinutes: { '2026-12-24': 40 },
      lateNightTodayMinutes: 10,
      isLateNightWindow: true,
    });
    expect(after11Saved.checkedToday).toBe(true);
    expect(after11Saved.savedByLateNightFallback).toBe(true);
  });
});
