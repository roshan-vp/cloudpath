import { addDaysStr, formatLocalDate } from './dates';
import type { TaskPriority } from '../types';

export interface ParsedQuickTask {
  title: string;
  priority?: TaskPriority;
  category?: string;
  labels: string[];
  due_date?: string | null;
  recurrence?: string | null;
}

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const WEEKDAY_SHORT = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function nextWeekdayStr(baseDateStr: string, targetDow: number, strictlyAfter = false): string {
  const d = new Date(`${baseDateStr}T00:00:00`);
  const currentDow = d.getDay();
  let diff = (targetDow - currentDow + 7) % 7;
  if (strictlyAfter && diff === 0) diff = 7;
  return addDaysStr(baseDateStr, diff);
}

/** Parse Todoist-style natural language tokens: p1/p2/p3, #Project, @label, dates, and recurrence. */
export function parseQuickTask(rawInput: string, todayStr: string = formatLocalDate()): ParsedQuickTask {
  let text = rawInput.trim();
  let priority: TaskPriority | undefined;
  let category: string | undefined;
  const labels: string[] = [];
  let due_date: string | null | undefined;
  let recurrence: string | null | undefined;

  // Priority: p1/p2/p3
  text = text.replace(/(^|\s)(p[123])(?=\s|$)/gi, (_m, lead: string, token: string) => {
    const low = token.toLowerCase();
    if (low === 'p1') priority = 'high';
    else if (low === 'p2') priority = 'medium';
    else if (low === 'p3') priority = 'low';
    return lead;
  });

  // Project / Category: #ProjectName
  text = text.replace(/(^|\s)#([A-Za-z0-9][A-Za-z0-9_-]{0,40})/g, (_m, lead: string, proj: string) => {
    category = proj;
    return lead;
  });

  // Labels: @label
  text = text.replace(/(^|\s)@([A-Za-z0-9][A-Za-z0-9_-]{0,30})/g, (_m, lead: string, lbl: string) => {
    const clean = lbl.toLowerCase();
    if (!labels.includes(clean)) labels.push(clean);
    return lead;
  });

  // Recurrence: every N days, every day/daily, every week/weekly, every weekday(s), every month/monthly, every mon,wed,fri
  text = text.replace(
    /(^|\s)every\s+(\d+)\s+days?(?=\s|$)/gi,
    (_m, lead: string, num: string) => {
      const n = Math.max(1, Math.min(365, Number(num) || 1));
      recurrence = n === 1 ? 'daily' : `every ${n} days`;
      return lead;
    },
  );

  text = text.replace(
    /(^|\s)(?:every\s+weekdays?|weekdays?)(?=\s|$)/gi,
    (_m, lead: string) => {
      recurrence = 'weekdays';
      return lead;
    },
  );

  text = text.replace(
    /(^|\s)(?:every\s+day|daily)(?=\s|$)/gi,
    (_m, lead: string) => {
      recurrence = 'daily';
      return lead;
    },
  );

  text = text.replace(
    /(^|\s)(?:every\s+week|weekly)(?=\s|$)/gi,
    (_m, lead: string) => {
      recurrence = 'weekly';
      return lead;
    },
  );

  text = text.replace(
    /(^|\s)(?:every\s+month|monthly)(?=\s|$)/gi,
    (_m, lead: string) => {
      recurrence = 'monthly';
      return lead;
    },
  );

  text = text.replace(
    /(^|\s)every\s+((?:(?:mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)(?:\s*,\s*|\s+and\s+|\s+)?)+)(?=\s|$)/gi,
    (full, lead: string, daysRaw: string) => {
      const tokens = daysRaw
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((t) => t && t !== 'and');
      const dows = Array.from(
        new Set(tokens.map((t) => WEEKDAY_MAP[t]).filter((n): n is number => n !== undefined)),
      );
      if (dows.length === 0) return full;
      recurrence = dows.map((d) => WEEKDAY_SHORT[d]).join(',');
      return lead;
    },
  );

  // Dates: today, tomorrow, next week, in N days, YYYY-MM-DD, (next) weekday
  text = text.replace(/(^|\s)(?:today|tod)(?=\s|$)/gi, (_m, lead: string) => {
    due_date = todayStr;
    return lead;
  });

  text = text.replace(/(^|\s)(?:tomorrow|tom)(?=\s|$)/gi, (_m, lead: string) => {
    due_date = addDaysStr(todayStr, 1);
    return lead;
  });

  text = text.replace(/(^|\s)next\s+week(?=\s|$)/gi, (_m, lead: string) => {
    due_date = nextWeekdayStr(todayStr, 1, true);
    return lead;
  });

  text = text.replace(/(^|\s)in\s+(\d+)\s+days?(?=\s|$)/gi, (_m, lead: string, num: string) => {
    const n = Math.max(0, Math.min(365, Number(num) || 0));
    due_date = addDaysStr(todayStr, n);
    return lead;
  });

  text = text.replace(/(^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/g, (_m, lead: string, iso: string) => {
    if (!Number.isNaN(new Date(`${iso}T00:00:00`).getTime())) {
      due_date = iso;
      return lead;
    }
    return `${lead}${iso}`;
  });

  text = text.replace(
    /(^|\s)(?:next\s+)?(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)(?=\s|$)/gi,
    (_m, lead: string, dayName: string) => {
      const dow = WEEKDAY_MAP[dayName.toLowerCase()];
      if (dow !== undefined && due_date === undefined) {
        due_date = nextWeekdayStr(todayStr, dow, false);
        return lead;
      }
      return `${lead}${dayName}`;
    },
  );

  if (recurrence && !due_date) {
    due_date = todayStr;
  }

  return {
    title: text.replace(/\s+/g, ' ').trim(),
    priority,
    category,
    labels,
    due_date,
    recurrence,
  };
}

export function computeNextDueDate(
  currentDueDate: string | null | undefined,
  recurrence: string,
  todayStr: string = formatLocalDate(),
): string {
  const base = currentDueDate && currentDueDate >= todayStr ? currentDueDate : todayStr;
  const norm = recurrence.trim().toLowerCase();

  if (norm === 'daily') return addDaysStr(base, 1);
  if (norm === 'weekly') return addDaysStr(base, 7);

  const everyNDays = norm.match(/^every\s+(\d+)\s+days?$/);
  if (everyNDays) {
    return addDaysStr(base, Math.max(1, Number(everyNDays[1]) || 1));
  }

  if (norm === 'weekdays') {
    let cursor = addDaysStr(base, 1);
    while (true) {
      const dow = new Date(`${cursor}T00:00:00`).getDay();
      if (dow !== 0 && dow !== 6) return cursor;
      cursor = addDaysStr(cursor, 1);
    }
  }

  if (norm === 'monthly') {
    const d = new Date(`${base}T00:00:00`);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    const maxDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDays));
    return formatLocalDate(d);
  }

  // Comma-separated weekday short names (e.g. mon,wed,fri)
  const targetDows = new Set(
    norm
      .split(',')
      .map((t) => WEEKDAY_MAP[t.trim()])
      .filter((n): n is number => n !== undefined),
  );
  if (targetDows.size > 0) {
    for (let offset = 1; offset <= 7; offset++) {
      const candidate = addDaysStr(base, offset);
      const dow = new Date(`${candidate}T00:00:00`).getDay();
      if (targetDows.has(dow)) return candidate;
    }
  }

  return addDaysStr(base, 1);
}

export function formatRecurrenceLabel(recurrence?: string | null): string | null {
  if (!recurrence) return null;
  const norm = recurrence.trim().toLowerCase();
  if (!norm) return null;
  if (norm === 'daily') return 'Every day';
  if (norm === 'weekly') return 'Every week';
  if (norm === 'weekdays') return 'Weekdays';
  if (norm === 'monthly') return 'Every month';
  if (norm.startsWith('every ')) return `Every ${norm.slice(6)}`;
  return norm
    .split(',')
    .map((s) => s.trim().slice(0, 3))
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('/');
}
