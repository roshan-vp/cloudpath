import { describe, expect, it } from 'vitest';
import type { FocusSession, Task } from '../types';
import { computeStudyTotals } from './dates';

function makeTask(id: string, category: string): Task {
  return {
    id,
    title: `Task ${id}`,
    notes: '',
    status: 'todo',
    priority: 'medium',
    category,
    due_date: null,
    position: 0,
    is_must_do: false,
    completed_at: null,
    created_at: '2027-01-01T00:00:00Z',
  };
}

describe('computeStudyTotals category breakdown', () => {
  it('aggregates study seconds by linked task category for week and all-time', () => {
    const now = new Date('2027-01-01T12:00:00');
    const tasks = [makeTask('t1', 'AWS'), makeTask('t2', 'Networking')];
    const sessions: FocusSession[] = [
      {
        id: 's1',
        started_at: '2027-01-01T09:00:00',
        minutes: 50,
        duration_seconds: 3000,
        source: 'pomodoro',
        task_id: 't1',
      },
      {
        id: 's2',
        started_at: '2027-01-01T10:30:00',
        minutes: 25,
        duration_seconds: 1500,
        source: 'pomodoro',
        task_id: 't2',
      },
      {
        id: 's3',
        started_at: '2026-12-01T10:00:00',
        minutes: 30,
        duration_seconds: 1800,
        source: 'stopwatch',
        task_id: null,
      },
    ];

    const totals = computeStudyTotals(sessions, now, tasks);

    expect(totals.todaySeconds).toBe(4500);
    expect(totals.byCategoryWeekSeconds).toEqual({
      AWS: 3000,
      Networking: 1500,
    });
    expect(totals.byCategoryAllTimeSeconds).toEqual({
      AWS: 3000,
      Networking: 1500,
      Unlinked: 1800,
    });
  });
});
