import { addDaysStr, getWeekStartStr } from './dates';

export interface StreakDayDot {
  date: string;
  label: string;
  done: boolean;
  shielded: boolean;
  isToday: boolean;
}

export interface StreakStats {
  current: number;
  best: number;
  total: number;
  checkedToday: boolean;
  missedYesterday: boolean;
  canUseShield: boolean;
  shieldUsedThisWeek: boolean;
  last7Days: StreakDayDot[];
}

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function calculateStreakStats(
  doneDatesInput: Iterable<string>,
  todayStr: string,
  shieldDatesInput: Iterable<string> = [],
): StreakStats {
  const doneSet = new Set(Array.from(doneDatesInput).filter(Boolean));
  const shieldSet = new Set(Array.from(shieldDatesInput).filter(Boolean));
  const protectedSet = new Set([...doneSet, ...shieldSet]);

  const checkedToday = doneSet.has(todayStr);
  const yesterdayStr = addDaysStr(todayStr, -1);
  const missedYesterday =
    !doneSet.has(yesterdayStr) && !shieldSet.has(yesterdayStr) && doneSet.size > 0;

  const weekStart = getWeekStartStr(new Date(`${todayStr}T00:00:00`));
  const weekEnd = addDaysStr(weekStart, 6);
  const shieldUsedThisWeek = Array.from(shieldSet).some(
    (d) => d >= weekStart && d <= weekEnd,
  );
  const dayBeforeYesterday = addDaysStr(todayStr, -2);
  const canUseShield =
    missedYesterday && !shieldUsedThisWeek && protectedSet.has(dayBeforeYesterday);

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
    last7Days,
  };
}
