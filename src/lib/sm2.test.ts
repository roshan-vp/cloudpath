import { describe, expect, it } from 'vitest';
import { calculateSM2, computeCalibration } from './sm2';

describe('calculateSM2', () => {
  it('schedules 1 day then 6 days for Good ratings', () => {
    const first = calculateSM2(
      { ease_factor: 2.5, interval_days: 0, repetitions: 0 },
      3,
      '2026-12-15',
    );
    expect(first.interval_days).toBe(1);
    expect(first.repetitions).toBe(1);
    expect(first.next_due).toBe('2026-12-16');

    const second = calculateSM2(first, 3, '2026-12-16');
    expect(second.interval_days).toBe(6);
    expect(second.repetitions).toBe(2);
    expect(second.next_due).toBe('2026-12-22');
  });

  it('resets repetitions on Again (rating 1)', () => {
    const reset = calculateSM2(
      { ease_factor: 2.5, interval_days: 10, repetitions: 3 },
      1,
      '2026-12-15',
    );
    expect(reset.repetitions).toBe(0);
    expect(reset.interval_days).toBe(1);
    expect(reset.ease_factor).toBeLessThan(2.5);
  });
});

describe('computeCalibration', () => {
  it('calculates accuracy by confidence bucket', () => {
    const buckets = computeCalibration([
      { confidence: 1, rating: 1 },
      { confidence: 1, rating: 3 },
      { confidence: 3, rating: 4 },
      { confidence: 3, rating: 3 },
    ]);
    expect(buckets[0].accuracyPct).toBe(50);
    expect(buckets[2].accuracyPct).toBe(100);
  });
});
