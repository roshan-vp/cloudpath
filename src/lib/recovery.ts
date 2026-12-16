import { addDaysStr } from './dates';
import type { RecoveryCheckin, RecoveryCheckinStatus, RecoverySlip, RecoveryUrge } from '../types';

export const RECOVERY_TIMEZONE = 'Asia/Kolkata';

/** Returns YYYY-MM-DD in Asia/Kolkata regardless of device timezone. */
export function getKolkataDateStr(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: RECOVERY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/** Returns HH:MM (24h) in Asia/Kolkata. */
export function getKolkataTimeStr(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: RECOVERY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export type RecoveryDayCellStatus = RecoveryCheckinStatus | 'not_logged';

export interface RecoveryCalendarDay {
  date: string;
  dayNum: string;
  shortLabel: string;
  status: RecoveryDayCellStatus;
  note: string;
  isToday: boolean;
}

export interface RecoveryStats {
  currentStreak: number;
  bestStreak: number;
  totalCleanDays: number;
  urgesResisted: number;
  todayStatus: RecoveryDayCellStatus;
  calendar30Days: RecoveryCalendarDay[];
}

const SHORT_DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function calculateRecoveryStats(
  checkins: RecoveryCheckin[],
  urges: RecoveryUrge[],
  todayStr: string = getKolkataDateStr(),
): RecoveryStats {
  const byDate = new Map<string, RecoveryCheckin>();
  for (const row of checkins) {
    if (row.date) byDate.set(row.date, row);
  }

  const todayEntry = byDate.get(todayStr);
  const todayStatus: RecoveryDayCellStatus = todayEntry?.status ?? 'not_logged';

  // Current streak:
  // - If today is 'slip', current streak is 0.
  // - If today is 'clean', walk backward from today counting consecutive 'clean' days.
  // - If today is 'not_logged', walk backward from yesterday (missed today is not a slip).
  let currentStreak = 0;
  if (todayStatus !== 'slip') {
    let cursor = todayStatus === 'clean' ? todayStr : addDaysStr(todayStr, -1);
    while (byDate.get(cursor)?.status === 'clean') {
      currentStreak++;
      cursor = addDaysStr(cursor, -1);
    }
  }

  // Best streak & total clean days (a slip never erases bestStreak or totalCleanDays)
  const cleanDates = Array.from(byDate.values())
    .filter((c) => c.status === 'clean')
    .map((c) => c.date)
    .sort();

  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const dateStr of cleanDates) {
    if (prev && addDaysStr(prev, 1) === dateStr) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = dateStr;
  }

  const totalCleanDays = cleanDates.length;
  const urgesResisted = urges.filter((u) => u.resisted).length;

  const calendar30Days: RecoveryCalendarDay[] = [];
  for (let offset = -29; offset <= 0; offset++) {
    const date = addDaysStr(todayStr, offset);
    const entry = byDate.get(date);
    const dayIdx = new Date(`${date}T00:00:00`).getDay();
    calendar30Days.push({
      date,
      dayNum: date.slice(8, 10),
      shortLabel: SHORT_DAY_NAMES[dayIdx] ?? '',
      status: entry?.status ?? 'not_logged',
      note: entry?.note ?? '',
      isToday: offset === 0,
    });
  }

  return {
    currentStreak,
    bestStreak,
    totalCleanDays,
    urgesResisted,
    todayStatus,
    calendar30Days,
  };
}

export const RECOVERY_INSIGHTS_MIN_ENTRIES = 5;

export interface RecoveryPatternCount {
  label: string;
  count: number;
  percent: number;
}

export interface RecoveryInsights {
  ready: boolean;
  entryCount: number;
  minRequired: number;
  topTimes: RecoveryPatternCount[];
  topTriggers: RecoveryPatternCount[];
  topPlaces: RecoveryPatternCount[];
  topFeelings: RecoveryPatternCount[];
  bestUrgeAction: { label: string; resistedCount: number; totalCount: number } | null;
}

function rankBuckets(values: string[], limit = 4): RecoveryPatternCount[] {
  const counts = new Map<string, number>();
  let total = 0;

  for (const raw of values) {
    const label = raw.trim();
    if (!label) continue;
    total++;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  if (total === 0) return [];

  return Array.from(counts.entries())
    .map(([label, count]) => ({
      label,
      count,
      percent: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/**
 * Computes slip time & trigger insights once at least 5 slip entries exist.
 */
export function calculateRecoveryInsights(
  slips: Pick<RecoverySlip, 'time_of_day' | 'trigger' | 'place' | 'feeling'>[],
  urges: Pick<RecoveryUrge, 'action_taken' | 'resisted'>[] = [],
  minRequired: number = RECOVERY_INSIGHTS_MIN_ENTRIES,
): RecoveryInsights {
  const entryCount = slips.length;
  if (entryCount < minRequired) {
    return {
      ready: false,
      entryCount,
      minRequired,
      topTimes: [],
      topTriggers: [],
      topPlaces: [],
      topFeelings: [],
      bestUrgeAction: null,
    };
  }

  const urgeActionMap = new Map<string, { resisted: number; total: number }>();
  for (const urge of urges) {
    const action = urge.action_taken.trim();
    if (!action) continue;
    const prev = urgeActionMap.get(action) ?? { resisted: 0, total: 0 };
    prev.total += 1;
    if (urge.resisted) prev.resisted += 1;
    urgeActionMap.set(action, prev);
  }

  let bestUrgeAction: RecoveryInsights['bestUrgeAction'] = null;
  for (const [label, stats] of urgeActionMap.entries()) {
    if (stats.resisted === 0) continue;
    if (
      !bestUrgeAction ||
      stats.resisted > bestUrgeAction.resistedCount ||
      (stats.resisted === bestUrgeAction.resistedCount && stats.total < bestUrgeAction.totalCount)
    ) {
      bestUrgeAction = {
        label,
        resistedCount: stats.resisted,
        totalCount: stats.total,
      };
    }
  }

  return {
    ready: true,
    entryCount,
    minRequired,
    topTimes: rankBuckets(slips.map((s) => s.time_of_day)),
    topTriggers: rankBuckets(slips.map((s) => s.trigger)),
    topPlaces: rankBuckets(slips.map((s) => s.place), 3),
    topFeelings: rankBuckets(slips.map((s) => s.feeling), 3),
    bestUrgeAction,
  };
}
