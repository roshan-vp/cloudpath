import { addDaysStr, formatLocalDate, getWeekStartStr } from './dates';
import { DEFAULT_XP_TITLES } from './xpConfig';
import type { HabitLog, HabitLogStatus, HabitType, XpEvent, XpSource, XpTitleTier } from '../types';

export interface LevelProgress {
  level: number;
  title: string;
  skillXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPct: number;
}

/** Total Skill XP required to reach `level` (Level 1 = 0, Level N >= 2 = round(100 * N^1.5)). */
export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(100 * Math.pow(level, 1.5));
}

export function getTitleForLevel(level: number, titles: XpTitleTier[] = DEFAULT_XP_TITLES): string {
  const sorted = [...titles].sort((a, b) => a.minLevel - b.minLevel);
  let chosen = sorted[0]?.title ?? 'Beginner';
  for (const tier of sorted) {
    if (level >= tier.minLevel) {
      chosen = tier.title;
    }
  }
  return chosen;
}

export function getLevelProgress(
  skillXpInput: number,
  titles: XpTitleTier[] = DEFAULT_XP_TITLES,
): LevelProgress {
  const skillXp = Math.max(0, Math.round(skillXpInput));
  let level = 1;
  while (level < 100 && skillXp >= xpRequiredForLevel(level + 1)) {
    level++;
  }

  const currentLevelXp = xpRequiredForLevel(level);
  const nextLevelXp = xpRequiredForLevel(level + 1);
  const xpIntoLevel = Math.max(0, skillXp - currentLevelXp);
  const xpNeededForNext = Math.max(1, nextLevelXp - currentLevelXp);
  const progressPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / xpNeededForNext) * 100)));

  return {
    level,
    title: getTitleForLevel(level, titles),
    skillXp,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeededForNext,
    progressPct,
  };
}

export type XpCategoryBucket =
  | 'Focus'
  | 'Tasks'
  | 'Habits'
  | 'Learning'
  | 'Reviews & Proofs'
  | 'Bonuses';

export function mapSourceToCategory(source: XpSource): XpCategoryBucket {
  if (source === 'focus') return 'Focus';
  if (source === 'task') return 'Tasks';
  if (source === 'habit' || source === 'avoid_clean' || source === 'checklist') return 'Habits';
  if (source === 'flashcard') return 'Learning';
  if (source === 'review' || source === 'proof') return 'Reviews & Proofs';
  return 'Bonuses';
}

export interface XpSummary {
  skillXp: number;
  weeklyBalance: number;
  lastWeekBalance: number;
  todayPenaltyTotal: number;
  focusCountToday: number;
  taskCountToday: number;
  flashcardXpToday: number;
  recentSlipAt: string | null;
  last7Days: Array<{ date: string; label: string; earned: number; penalties: number; net: number }>;
  byCategory: Array<{ category: XpCategoryBucket; points: number }>;
}

const SHORT_DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function computeXpSummary(events: XpEvent[], now: Date = new Date()): XpSummary {
  const todayStr = formatLocalDate(now);
  const thisWeekStart = getWeekStartStr(now);
  const lastWeekStart = addDaysStr(thisWeekStart, -7);
  const twoHoursAgoMs = now.getTime() - 2 * 60 * 60 * 1000;

  let skillXp = 0;
  let weeklyBalance = 0;
  let lastWeekBalance = 0;
  let todayPenaltyTotal = 0;
  let focusCountToday = 0;
  let taskCountToday = 0;
  let flashcardXpToday = 0;
  let recentSlipAt: string | null = null;

  const dayMap = new Map<string, { earned: number; penalties: number }>();
  const categoryTotals: Record<XpCategoryBucket, number> = {
    Focus: 0,
    Tasks: 0,
    Habits: 0,
    Learning: 0,
    'Reviews & Proofs': 0,
    Bonuses: 0,
  };

  for (const ev of events) {
    const dt = new Date(ev.created_at);
    const dayStr = Number.isNaN(dt.getTime()) ? todayStr : formatLocalDate(dt);

    if (ev.counts_toward_level && ev.points > 0) {
      skillXp += ev.points;
    }

    if (dayStr >= thisWeekStart && dayStr <= addDaysStr(thisWeekStart, 6)) {
      weeklyBalance += ev.points;
    } else if (dayStr >= lastWeekStart && dayStr < thisWeekStart) {
      lastWeekBalance += ev.points;
    }

    if (dayStr === todayStr) {
      if (ev.source === 'slip') todayPenaltyTotal += ev.points;
      if (ev.source === 'focus' && ev.points > 0) focusCountToday++;
      if (ev.source === 'task' && ev.points > 0) taskCountToday++;
      if (ev.source === 'flashcard' && ev.points > 0) flashcardXpToday += ev.points;
    }

    if (ev.source === 'slip' && !Number.isNaN(dt.getTime()) && dt.getTime() >= twoHoursAgoMs) {
      if (!recentSlipAt || dt.getTime() > new Date(recentSlipAt).getTime()) {
        recentSlipAt = ev.created_at;
      }
    }

    const bucket = dayMap.get(dayStr) ?? { earned: 0, penalties: 0 };
    if (ev.points >= 0) bucket.earned += ev.points;
    else bucket.penalties += ev.points;
    dayMap.set(dayStr, bucket);

    if (ev.points > 0) {
      const cat = mapSourceToCategory(ev.source);
      categoryTotals[cat] += ev.points;
    }
  }

  const last7Days: XpSummary['last7Days'] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const date = addDaysStr(todayStr, offset);
    const dayIdx = new Date(`${date}T00:00:00`).getDay();
    const bucket = dayMap.get(date) ?? { earned: 0, penalties: 0 };
    last7Days.push({
      date,
      label: SHORT_DAY_NAMES[dayIdx] ?? '',
      earned: bucket.earned,
      penalties: bucket.penalties,
      net: bucket.earned + bucket.penalties,
    });
  }

  const byCategory = (Object.entries(categoryTotals) as Array<[XpCategoryBucket, number]>)
    .filter(([, pts]) => pts > 0)
    .map(([category, points]) => ({ category, points }))
    .sort((a, b) => b.points - a.points);

  return {
    skillXp,
    weeklyBalance,
    lastWeekBalance,
    todayPenaltyTotal,
    focusCountToday,
    taskCountToday,
    flashcardXpToday,
    recentSlipAt,
    last7Days,
    byCategory,
  };
}

export interface HabitStreakStats {
  current: number;
  best: number;
  todayStatus: HabitLogStatus | null;
}

export function computeHabitStreak(
  logs: HabitLog[],
  habitId: string,
  type: HabitType,
  todayStr: string,
): HabitStreakStats {
  const positiveStatus: HabitLogStatus = type === 'build' ? 'done' : 'clean';
  const relevant = logs.filter((l) => l.habit_id === habitId);
  const byDate = new Map<string, HabitLogStatus>();
  for (const log of relevant) {
    byDate.set(log.date, log.status);
  }

  const todayStatus = byDate.get(todayStr) ?? null;
  const yesterdayStr = addDaysStr(todayStr, -1);

  let current = 0;
  let cursor =
    todayStatus === positiveStatus
      ? todayStr
      : todayStatus === 'slip'
        ? ''
        : yesterdayStr;

  while (cursor && byDate.get(cursor) === positiveStatus) {
    current++;
    cursor = addDaysStr(cursor, -1);
  }

  const positiveDates = Array.from(byDate.entries())
    .filter(([, status]) => status === positiveStatus)
    .map(([date]) => date)
    .sort();

  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of positiveDates) {
    if (prev && addDaysStr(prev, 1) === d && byDate.get(d) !== 'slip') {
      run++;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  return { current, best, todayStatus };
}
