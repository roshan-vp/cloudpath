import { describe, expect, it } from 'vitest';
import {
  calculateRecoveryInsights,
  calculateRecoveryStats,
  getKolkataDateStr,
} from './recovery';
import { getRecoveryArticles, getUnlockedRecoveryDay, parseRecoveryArticle } from './recoveryArticles';
import type { RecoveryCheckin, RecoverySlip, RecoveryUrge } from '../types';

describe('recovery streaks and Asia/Kolkata date handling', () => {
  it('formats dates in Asia/Kolkata timezone accurately', () => {
    // 2026-12-16 20:00 UTC is 2026-12-17 01:30 IST (+05:30)
    const utcNight = new Date('2026-12-16T20:00:00.000Z');
    expect(getKolkataDateStr(utcNight)).toBe('2026-12-17');
  });

  it('resets only currentStreak on slip while keeping bestStreak and totalCleanDays', () => {
    const checkins: RecoveryCheckin[] = [
      { id: '1', date: '2026-12-10', status: 'clean', note: '', created_at: '' },
      { id: '2', date: '2026-12-11', status: 'clean', note: '', created_at: '' },
      { id: '3', date: '2026-12-12', status: 'clean', note: '', created_at: '' },
      { id: '4', date: '2026-12-13', status: 'clean', note: '', created_at: '' },
      { id: '5', date: '2026-12-14', status: 'slip', note: '', created_at: '' },
      { id: '6', date: '2026-12-15', status: 'clean', note: '', created_at: '' },
    ];
    const urges: RecoveryUrge[] = [
      {
        id: 'u1',
        occurred_at: '',
        local_date: '2026-12-15',
        intensity_before: 4,
        intensity_after: 1,
        action_taken: 'Walk',
        resisted: true,
        created_at: '',
      },
    ];

    const stats = calculateRecoveryStats(checkins, urges, '2026-12-16');
    expect(stats.todayStatus).toBe('not_logged');
    expect(stats.currentStreak).toBe(1); // yesterday clean, today not logged yet
    expect(stats.bestStreak).toBe(4);
    expect(stats.totalCleanDays).toBe(5);
    expect(stats.urgesResisted).toBe(1);
    expect(stats.calendar30Days).toHaveLength(30);
  });

  it('treats missed check-in as not_logged (not a slip)', () => {
    const checkins: RecoveryCheckin[] = [
      { id: '1', date: '2026-12-12', status: 'clean', note: '', created_at: '' },
      // 2026-12-13 missed
      { id: '2', date: '2026-12-14', status: 'clean', note: '', created_at: '' },
    ];

    const stats = calculateRecoveryStats(checkins, [], '2026-12-16');
    const dec13 = stats.calendar30Days.find((d) => d.date === '2026-12-13');
    expect(dec13?.status).toBe('not_logged');
    expect(stats.currentStreak).toBe(0); // gap on 15th
    expect(stats.bestStreak).toBe(1);
    expect(stats.totalCleanDays).toBe(2);
  });

  it('parses local recovery markdown without external links or stray read-time in body', () => {
    const raw = `# Day 02: Urge Surfing

*4 min read*

Read [this guide](https://example.com/bad) or visit https://bad.test for more.

## Today's Action
Stand up and leave your phone outside for 10 minutes.`;

    const parsed = parseRecoveryArticle(2, raw);
    expect(parsed.dayNumber).toBe(2);
    expect(parsed.title).toBe('Day 02: Urge Surfing');
    expect(parsed.readTime).toBe('4 min read');
    expect(parsed.body).not.toContain('min read');
    expect(parsed.body).not.toContain('https://');
    expect(parsed.body).toContain('this guide');
    expect(parsed.action).toBe('Stand up and leave your phone outside for 10 minutes.');
  });

  it('loads all 30 offline recovery articles with actions and zero URLs', () => {
    const articles = getRecoveryArticles();
    expect(articles).toHaveLength(30);
    for (let i = 0; i < 30; i++) {
      const a = articles[i];
      expect(a.dayNumber).toBe(i + 1);
      expect(a.title.length).toBeGreaterThan(5);
      expect(a.body.length).toBeGreaterThan(200);
      expect(a.body).not.toMatch(/https?:\/\//i);
      expect(a.body).not.toContain('Placeholder');
      expect(a.action.length).toBeGreaterThan(10);
    }
  });

  it('unlocks one article per day and keeps older days readable', () => {
    const unlocked = getUnlockedRecoveryDay(
      [{ day_number: 1, read_date: '2026-12-10' }],
      [{ date: '2026-12-12' }],
      '2026-12-14',
    );
    expect(unlocked).toBe(5);

    const capped = getUnlockedRecoveryDay(
      [{ day_number: 1, read_date: '2026-01-01' }],
      [],
      '2026-12-14',
    );
    expect(capped).toBe(30);
  });

  it('keeps insights locked until 5 entries and summarizes top times & triggers afterward', () => {
    const fourSlips: Pick<RecoverySlip, 'time_of_day' | 'trigger' | 'place' | 'feeling'>[] = [
      { time_of_day: 'Late night (11 pm–5 am)', trigger: 'Phone in bed', place: 'Bedroom', feeling: 'Tired' },
      { time_of_day: 'Late night (11 pm–5 am)', trigger: 'Phone in bed', place: 'Bedroom', feeling: 'Tired' },
      { time_of_day: 'Evening (6–11 pm)', trigger: 'Stress', place: 'Desk', feeling: 'Stressed' },
      { time_of_day: 'Late night (11 pm–5 am)', trigger: 'Boredom', place: 'Bedroom', feeling: 'Bored' },
    ];

    const locked = calculateRecoveryInsights(fourSlips, []);
    expect(locked.ready).toBe(false);
    expect(locked.entryCount).toBe(4);
    expect(locked.minRequired).toBe(5);
    expect(locked.topTimes).toEqual([]);

    const fiveSlips = [
      ...fourSlips,
      { time_of_day: 'Late night (11 pm–5 am)', trigger: 'Phone in bed', place: 'Bedroom', feeling: 'Tired' },
    ];
    const urges: Pick<RecoveryUrge, 'action_taken' | 'resisted'>[] = [
      { action_taken: 'Stand up & leave room', resisted: true },
      { action_taken: 'Drink water', resisted: false },
    ];

    const ready = calculateRecoveryInsights(fiveSlips, urges);
    expect(ready.ready).toBe(true);
    expect(ready.entryCount).toBe(5);
    expect(ready.topTimes[0]).toEqual({ label: 'Late night (11 pm–5 am)', count: 4, percent: 80 });
    expect(ready.topTriggers[0]).toEqual({ label: 'Phone in bed', count: 3, percent: 60 });
    expect(ready.bestUrgeAction).toEqual({ label: 'Stand up & leave room', resistedCount: 1, totalCount: 1 });
  });
});
