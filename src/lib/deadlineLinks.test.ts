import { describe, expect, it } from 'vitest';
import type { Deadline, Task } from '../types';
import {
  buildTaskDeadlineDefault,
  findDeadlineForTask,
  findTaskForDeadline,
  linkDeadlineToTask,
  pruneDeadlineTaskLinks,
  toLocalDateStr,
  unlinkDeadline,
} from './deadlineLinks';

function makeTask(partial: Partial<Task> = {}): Task {
  return {
    id: partial.id ?? 't1',
    title: partial.title ?? 'Write Terraform VPC module',
    notes: '',
    status: 'todo',
    priority: 'high',
    category: partial.category ?? 'AWS',
    due_date: partial.due_date ?? null,
    position: 0,
    is_must_do: false,
    recurrence: null,
    labels: [],
    subtasks: [],
    completed_at: null,
    created_at: '2026-12-18T10:00:00.000Z',
  };
}

describe('deadlineLinks', () => {
  it('links one deadline cleanly per task and unlinks on demand', () => {
    let links = linkDeadlineToTask({}, 'd1', 't1');
    links = linkDeadlineToTask(links, 'd2', 't1');
    expect(links).toEqual({ d2: 't1' });

    const unlinked = unlinkDeadline(links, 'd2');
    expect(unlinked).toEqual({});
  });

  it('prunes links whose deadline or task no longer exists', () => {
    const links = { d1: 't1', d2: 't2', d3: 't3' };
    const pruned = pruneDeadlineTaskLinks(
      links,
      new Set(['d1', 'd3']),
      new Set(['t1', 't2']),
    );
    expect(pruned).toEqual({ d1: 't1' });
  });

  it('finds matching deadline for task and task for deadline', () => {
    const deadlines: Deadline[] = [
      { id: 'd1', title: 'Exam', target_at: '2026-12-20T18:29:00.000Z', category: 'AWS' },
    ];
    const tasks = [makeTask({ id: 't1', title: 'Finish practice test' })];
    const links = { d1: 't1' };

    expect(findDeadlineForTask(deadlines, links, 't1')?.id).toBe('d1');
    expect(findTaskForDeadline(tasks, links, 'd1')?.title).toBe('Finish practice test');
    expect(findDeadlineForTask(deadlines, links, 'missing')).toBeNull();
  });

  it('builds default deadline timestamp from task due_date or todayStr', () => {
    const withDue = buildTaskDeadlineDefault(
      makeTask({ title: 'Deploy EKS', category: 'Kubernetes', due_date: '2026-12-25' }),
      '2026-12-19',
    );
    expect(withDue.dueDate).toBe('2026-12-25');
    expect(withDue.targetLocal).toBe('2026-12-25T23:59');
    expect(withDue.category).toBe('Kubernetes');
    expect(toLocalDateStr(withDue.targetIso)).toBe('2026-12-25');

    const withoutDue = buildTaskDeadlineDefault(makeTask({ due_date: null }), '2026-12-19');
    expect(withoutDue.dueDate).toBe('2026-12-19');
    expect(withoutDue.targetLocal).toBe('2026-12-19T23:59');
  });
});
