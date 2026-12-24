import { addDaysStr, getWeekStartStr } from './dates';

export const DAILY_STREAK_TARGET_MINUTES = 120;
export const LATE_NIGHT_FALLBACK_HOUR = 23; // 11:00 PM
export const LATE_NIGHT_TARGET_MINUTES = 10;
export type WeeklyFreezeThresholdHours = 1 | 1.5;

export function isLateNightStreakWindow(d: Date = new Date()): boolean {
  return d.getHours() >= LATE_NIGHT_FALLBACK_HOUR;
}

export interface StreakDayDot {
  date: string;
  label: string;
  done: boolean;
  shielded: boolean;
  isToday: boolean;
  minutes: number;
}

export interface StreakFocusOptions {
  byDayMinutes?: Record<string, number>;
  dailyTargetMinutes?: number;
  weeklyAvgHoursRequired?: WeeklyFreezeThresholdHours;
  badDayDates?: Iterable<string>;
  lateNightTodayMinutes?: number;
  isLateNightWindow?: boolean;
}

export interface StreakStats {
  current: number;
  best: number;
  total: number;
  checkedToday: boolean;
  missedYesterday: boolean;
  canUseShield: boolean;
  shieldUsedThisWeek: boolean;
  todayFocusMinutes: number;
  lateNightTodayMinutes: number;
  lateNightWindowOpen: boolean;
  savedByLateNightFallback: boolean;
  dailyTargetMinutes: number;
  weeklyAvgHours: number;
  weeklyAvgHoursRequired: WeeklyFreezeThresholdHours;
  freezeQualified: boolean;
  last7Days: StreakDayDot[];
}

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const FREEZE_THRESHOLD_KEY = 'cloudpath:streak-freeze-avg-hours';

export function loadFreezeThresholdHours(): WeeklyFreezeThresholdHours {
  if (typeof window === 'undefined' || !window.localStorage) return 1.5;
  try {
    const raw = Number(window.localStorage.getItem(FREEZE_THRESHOLD_KEY));
    if (raw === 1 || raw === 1.5) return raw;
  } catch {
    // ignore storage errors
  }
  return 1.5;
}

export function saveFreezeThresholdHours(hours: WeeklyFreezeThresholdHours): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(FREEZE_THRESHOLD_KEY, String(hours));
  } catch {
    // ignore storage errors
  }
}

export function calculateStreakStats(
  doneDatesInput: Iterable<string>,
  todayStr: string,
  shieldDatesInput: Iterable<string> = [],
  options: StreakFocusOptions = {},
): StreakStats {
  const dailyTargetMinutes = options.dailyTargetMinutes ?? DAILY_STREAK_TARGET_MINUTES;
  const weeklyAvgHoursRequired: WeeklyFreezeThresholdHours =
    options.weeklyAvgHoursRequired ?? 1.5;
  const byDayMinutes = options.byDayMinutes;
  const badDaySet = new Set(Array.from(options.badDayDates ?? []).filter(Boolean));
  const lateNightWindowOpen = options.isLateNightWindow ?? isLateNightStreakWindow();
  const lateNightTodayMinutes = Math.max(0, Math.round(options.lateNightTodayMinutes ?? 0));

  const doneSet = new Set(Array.from(doneDatesInput).filter(Boolean));
  if (byDayMinutes) {
    for (const [dateStr, mins] of Object.entries(byDayMinutes)) {
      if (dateStr === todayStr) {
        if (
          mins >= dailyTargetMinutes ||
          (lateNightWindowOpen && lateNightTodayMinutes >= LATE_NIGHT_TARGET_MINUTES)
        ) {
          doneSet.add(dateStr);
        }
      } else {
        const target = badDaySet.has(dateStr) ? LATE_NIGHT_TARGET_MINUTES : dailyTargetMinutes;
        if (mins >= target) {
          doneSet.add(dateStr);
        }
      }
    }
  } else if (lateNightWindowOpen && lateNightTodayMinutes >= LATE_NIGHT_TARGET_MINUTES) {
    doneSet.add(todayStr);
  }

  const shieldSet = new Set(Array.from(shieldDatesInput).filter(Boolean));
  const protectedSet = new Set([...doneSet, ...shieldSet]);

  const todayFocusMinutes = Math.round(byDayMinutes?.[todayStr] ?? 0);
  const checkedToday = doneSet.has(todayStr);
  const savedByLateNightFallback =
    checkedToday &&
    todayFocusMinutes < dailyTargetMinutes &&
    lateNightWindowOpen &&
    lateNightTodayMinutes >= LATE_NIGHT_TARGET_MINUTES;
  const yesterdayStr = addDaysStr(todayStr, -1);
  const missedYesterday =
    !doneSet.has(yesterdayStr) && !shieldSet.has(yesterdayStr) && doneSet.size > 0;

  let weeklyAvgHours = 0;
  let freezeQualified = true;
  if (byDayMinutes) {
    let sumCurrent7 = 0;
    let sumPrior7 = 0;
    for (let offset = 0; offset < 7; offset++) {
      sumCurrent7 += byDayMinutes[addDaysStr(todayStr, -offset)] ?? 0;
      sumPrior7 += byDayMinutes[addDaysStr(todayStr, -1 - offset)] ?? 0;
    }
    const avgCurrent = sumCurrent7 / 60 / 7;
    const avgPrior = sumPrior7 / 60 / 7;
    weeklyAvgHours = Math.round(Math.max(avgCurrent, avgPrior) * 10) / 10;
    freezeQualified = Math.max(avgCurrent, avgPrior) >= weeklyAvgHoursRequired;
  }

  const weekStart = getWeekStartStr(new Date(`${todayStr}T00:00:00`));
  const weekEnd = addDaysStr(weekStart, 6);
  const shieldUsedThisWeek = Array.from(shieldSet).some(
    (d) => d >= weekStart && d <= weekEnd,
  );
  const dayBeforeYesterday = addDaysStr(todayStr, -2);
  const canUseShield =
    missedYesterday &&
    !shieldUsedThisWeek &&
    protectedSet.has(dayBeforeYesterday) &&
    freezeQualified;

  let current = 0;
  let cursor = checkedToday ? todayStr : yesterdayStr;
  while (protectedSet.has(cursor)) {
    current++;
    cursor = addDaysStr(cursor, -1);
  }

  const sorted = Array.from(protectedSet).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const dateStr of sorted) {
    if (prev && addDaysStr(prev, 1) === dateStr) {
      run++;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = dateStr;
  }

  const last7Days: StreakDayDot[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const date = addDaysStr(todayStr, offset);
    const dayIdx = new Date(`${date}T00:00:00`).getDay();
    last7Days.push({
      date,
      label: DAY_NAMES[dayIdx] ?? '',
      done: doneSet.has(date),
      shielded: !doneSet.has(date) && shieldSet.has(date),
      isToday: offset === 0,
      minutes: Math.round(byDayMinutes?.[date] ?? 0),
    });
  }

  return {
    current,
    best,
    total: doneSet.size,
    checkedToday,
    missedYesterday,
    canUseShield,
    shieldUsedThisWeek,
    todayFocusMinutes,
    lateNightTodayMinutes,
    lateNightWindowOpen,
    savedByLateNightFallback,
    dailyTargetMinutes,
    weeklyAvgHours,
    weeklyAvgHoursRequired,
    freezeQualified,
    last7Days,
  };
}
