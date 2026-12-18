import { describe, expect, it } from 'vitest';
import { compute702010Split, inferEffortBucketFromCategory } from './executionPlan';
import type { FocusSession } from '../types';

describe('execution plan 70-20-10 split and bucket inference', () => {
  it('infers building, fundamentals, and exploration from task categories', () => {
    expect(inferEffortBucketFromCategory('AWS')).toBe('building');
    expect(inferEffortBucketFromCategory('Coding')).toBe('building');
    expect(inferEffortBucketFromCategory('Networking')).toBe('fundamentals');
    expect(inferEffortBucketFromCategory('Core Concepts')).toBe('fundamentals');
    expect(inferEffortBucketFromCategory('AI')).toBe('exploration');
  });

  it('computes 70-20-10 percentages across weekly focus sessions', () => {
    const sessions: FocusSession[] = [
      { id: 's1', started_at: '2026-12-16T10:00:00Z', minutes: 70, duration_seconds: 4200, source: 'pomodoro', task_id: null },
      { id: 's2', started_at: '2026-12-16T12:00:00Z', minutes: 20, duration_seconds: 1200, source: 'pomodoro', task_id: null },
      { id: 's3', started_at: '2026-12-16T14:00:00Z', minutes: 10, duration_seconds: 600, source: 'stopwatch', task_id: null },
      // Prior week session ignored
      { id: 's0', started_at: '2026-12-01T10:00:00Z', minutes: 50, duration_seconds: 3000, source: 'pomodoro', task_id: null },
    ];

    const split = compute702010Split(
      sessions,
      { s1: 'building', s2: 'fundamentals', s3: 'exploration' },
      '2026-12-14',
    );

    expect(split.totalMinutes).toBe(100);
    expect(split.buildingPct).toBe(70);
    expect(split.fundamentalsPct).toBe(20);
    expect(split.explorationPct).toBe(10);
  });
});
