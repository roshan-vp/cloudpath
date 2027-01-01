import type { FocusSession, Task } from '../types';

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatLocalDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

const KOLKATA_TIMEZONE = 'Asia/Kolkata';

/** Returns YYYY-MM-DD in Asia/Kolkata regardless of device timezone. */
export function getKolkataDateStr(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KOLKATA_TIMEZONE,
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
    timeZone: KOLKATA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function addDaysToDate(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

export function getWeekStartStr(d: Date = new Date()): string {
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  return formatLocalDate(addDaysToDate(d, -diffToMon));
}

export function formatClockHMS(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function formatCountdown(targetIso: string, nowMs: number): {
  expired: boolean;
  days: number;
  hms: string;
} {
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return { expired: true, days: 0, hms: '00:00:00' };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const rem = totalSec % 86400;
  const hrs = Math.floor(rem / 3600);
  const mins = Math.floor((rem % 3600) / 60);
  const secs = rem % 60;
  return {
    expired: false,
    days,
    hms: `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`,
  };
}

export function formatStudyDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${pad2(mins)}m`;
}

export function formatHoursDecimal(totalSeconds: number): string {
  return (Math.max(0, totalSeconds) / 3600).toFixed(1);
}

export interface StudyTotals {
  todaySeconds: number;
  lateNightTodaySeconds: number;
  weekSeconds: number;
  monthSeconds: number;
  allTimeSeconds: number;
  todayPomodoroCount: number;
  byTaskSeconds: Record<string, number>;
  byCategoryWeekSeconds: Record<string, number>;
  byCategoryAllTimeSeconds: Record<string, number>;
  byDayMinutes: Record<string, number>;
}

export function computeStudyTotals(
  sessions: FocusSession[],
  now: Date = new Date(),
  tasks: Task[] = [],
): StudyTotals {
  const todayStr = formatLocalDate(now);
  const weekStartStr = getWeekStartStr(now);
  const monthPrefix = todayStr.slice(0, 7);
  const lateStartMs = new Date(`${todayStr}T23:00:00`).getTime();
  const dayEndMs = new Date(`${addDaysStr(todayStr, 1)}T00:00:00`).getTime();

  const taskCategoryById = new Map<string, string>();
  for (const t of tasks) {
    taskCategoryById.set(t.id, t.category?.trim() || 'General');
  }

  let todaySeconds = 0;
  let lateNightTodaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let allTimeSeconds = 0;
  let todayPomodoroCount = 0;
  const byTaskSeconds: Record<string, number> = {};
  const byCategoryWeekSeconds: Record<string, number> = {};
  const byCategoryAllTimeSeconds: Record<string, number> = {};
  const byDayMinutes: Record<string, number> = {};

  for (const s of sessions) {
    const secs =
      s.duration_seconds && s.duration_seconds > 0
        ? s.duration_seconds
        : (s.minutes || 0) * 60;
    const d = new Date(s.started_at);
    const dayStr = Number.isNaN(d.getTime()) ? todayStr : formatLocalDate(d);
    const inWeek = dayStr >= weekStartStr && dayStr <= todayStr;

    allTimeSeconds += secs;
    if (dayStr === todayStr) {
      todaySeconds += secs;
      if (s.source === 'pomodoro') {
        todayPomodoroCount++;
      }
    }
    if (!Number.isNaN(d.getTime()) && !Number.isNaN(lateStartMs) && !Number.isNaN(dayEndMs)) {
      const startMs = d.getTime();
      const endMs = startMs + secs * 1000;
      const overlapMs = Math.max(0, Math.min(endMs, dayEndMs) - Math.max(startMs, lateStartMs));
      lateNightTodaySeconds += Math.round(overlapMs / 1000);
    }
    if (inWeek) {
      weekSeconds += secs;
    }
    if (dayStr.startsWith(monthPrefix)) {
      monthSeconds += secs;
    }
    if (s.task_id) {
      byTaskSeconds[s.task_id] = (byTaskSeconds[s.task_id] || 0) + secs;
    }
    const category = s.task_id ? taskCategoryById.get(s.task_id) ?? 'General' : 'Unlinked';
    byCategoryAllTimeSeconds[category] = (byCategoryAllTimeSeconds[category] || 0) + secs;
    if (inWeek) {
      byCategoryWeekSeconds[category] = (byCategoryWeekSeconds[category] || 0) + secs;
    }
    byDayMinutes[dayStr] = (byDayMinutes[dayStr] || 0) + Math.round(secs / 60);
  }

  return {
    todaySeconds,
    lateNightTodaySeconds,
    weekSeconds,
    monthSeconds,
    allTimeSeconds,
    todayPomodoroCount,
    byTaskSeconds,
    byCategoryWeekSeconds,
    byCategoryAllTimeSeconds,
    byDayMinutes,
  };
}
