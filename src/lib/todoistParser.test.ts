import { describe, expect, it } from 'vitest';
import { computeNextDueDate, formatRecurrenceLabel, parseQuickTask } from './todoistParser';

describe('Todoist natural-language parser & recurrence', () => {
  const today = '2026-12-16'; // Wednesday

  it('parses priority, #project, @labels, tomorrow, and recurrence from quick add', () => {
    const parsed = parseQuickTask(
      'Deploy VPC lab tomorrow p1 #AWS @lab @hands-on every week',
      today,
    );
    expect(parsed.title).toBe('Deploy VPC lab');
    expect(parsed.priority).toBe('high');
    expect(parsed.category).toBe('AWS');
    expect(parsed.labels).toEqual(['lab', 'hands-on']);
    expect(parsed.due_date).toBe('2026-12-17');
    expect(parsed.recurrence).toBe('weekly');
  });

  it('defaults due_date to today when recurrence is specified without explicit date', () => {
    const parsed = parseQuickTask('Review flashcards every day p2', today);
    expect(parsed.title).toBe('Review flashcards');
    expect(parsed.priority).toBe('medium');
    expect(parsed.due_date).toBe(today);
    expect(parsed.recurrence).toBe('daily');
  });

  it('computes next due dates for daily, weekdays, custom days, and multi-weekday rules', () => {
    expect(computeNextDueDate('2026-12-16', 'daily', today)).toBe('2026-12-17');
    expect(computeNextDueDate('2026-12-18', 'weekdays', '2026-12-18')).toBe('2026-12-21'); // Fri -> Mon
    expect(computeNextDueDate('2026-12-16', 'every 3 days', today)).toBe('2026-12-19');
    expect(computeNextDueDate('2026-12-16', 'mon,wed,fri', today)).toBe('2026-12-18'); // Wed -> Fri
    expect(formatRecurrenceLabel('mon,wed,fri')).toBe('Mon/Wed/Fri');
  });
});
