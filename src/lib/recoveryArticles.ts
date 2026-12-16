import type { RecoveryArticleProgress, RecoveryCheckin } from '../types';

export interface RecoveryArticle {
  dayNumber: number;
  title: string;
  readTime: string;
  body: string;
  action: string;
}

const RECOVERY_START_STORAGE_KEY = 'cloudpath:recovery-start';

const rawArticleModules = import.meta.glob('/content/recovery/day-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/**
 * Strip external URLs and markdown links so recovery articles stay strictly offline/local.
 */
export function stripExternalLinks(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi, '$1')
    .replace(/https?:\/\/[^\s)]+/gi, '[link removed]')
    .trim();
}

export function parseRecoveryArticle(dayNumber: number, rawMarkdown: string): RecoveryArticle {
  const cleaned = stripExternalLinks(rawMarkdown.replace(/\r\n/g, '\n'));
  const lines = cleaned.split('\n');

  let title = `Day ${dayNumber}: Recovery Reading`;
  let readTime = '3-5 min read';
  const bodyLines: string[] = [];
  const actionLines: string[] = [];
  let inActionSection = false;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!inActionSection && trimmed.startsWith('# ') && title === `Day ${dayNumber}: Recovery Reading`) {
      title = trimmed.slice(2).trim();
      continue;
    }

    if (
      !inActionSection &&
      bodyLines.every((l) => l.trim() === '') &&
      /^\*?\d+\s*-\s*\d+\s*min\s*read\*?$/i.test(trimmed) ||
      (!inActionSection &&
        bodyLines.every((l) => l.trim() === '') &&
        /^\*?\d+\s*min\s*read\*?$/i.test(trimmed))
    ) {
      readTime = trimmed.replace(/\*/g, '').trim();
      continue;
    }

    if (/^##\s+Today'?s\s+Action/i.test(trimmed)) {
      inActionSection = true;
      continue;
    }

    if (inActionSection) {
      if (trimmed.startsWith('## ')) {
        inActionSection = false;
        bodyLines.push(line);
      } else if (trimmed.length > 0) {
        actionLines.push(trimmed);
      }
      continue;
    }

    bodyLines.push(line);
  }

  const body = bodyLines.join('\n').trim();
  const action =
    actionLines.join(' ').trim() ||
    'Take one small, concrete step before 12:00 am tonight.';

  return {
    dayNumber,
    title,
    readTime,
    body,
    action,
  };
}

let cachedArticles: RecoveryArticle[] | null = null;

export function getRecoveryArticles(): RecoveryArticle[] {
  if (cachedArticles) return cachedArticles;

  const parsed: RecoveryArticle[] = [];
  for (const [path, raw] of Object.entries(rawArticleModules)) {
    const match = path.match(/day-(\d+)\.md$/i);
    if (!match) continue;
    const dayNumber = Number(match[1]);
    if (!Number.isFinite(dayNumber) || dayNumber < 1 || dayNumber > 30) continue;
    parsed.push(parseRecoveryArticle(dayNumber, raw));
  }

  parsed.sort((a, b) => a.dayNumber - b.dayNumber);
  cachedArticles = parsed;
  return parsed;
}

function parseUtcDateMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Unlocks 1 article per calendar day (Asia/Kolkata) from the user's earliest recovery date,
 * keeping all previously unlocked or read days readable (capped at 30).
 */
export function getUnlockedRecoveryDay(
  articleProgress: Pick<RecoveryArticleProgress, 'day_number' | 'read_date'>[],
  checkins: Pick<RecoveryCheckin, 'date'>[],
  todayStr: string,
): number {
  const candidateDates: string[] = [];
  for (const row of articleProgress) {
    if (row.read_date) candidateDates.push(row.read_date);
  }
  for (const row of checkins) {
    if (row.date) candidateDates.push(row.date);
  }

  let storedStart: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      storedStart = window.localStorage.getItem(RECOVERY_START_STORAGE_KEY);
      if (!storedStart) {
        window.localStorage.setItem(RECOVERY_START_STORAGE_KEY, todayStr);
        storedStart = todayStr;
      }
    }
  } catch {
    // Ignore storage access errors in non-browser or restricted environments
  }

  if (storedStart) {
    candidateDates.push(storedStart);
  }

  candidateDates.sort();
  const startDate = candidateDates[0] ?? todayStr;
  const diffDays = Math.max(
    0,
    Math.round((parseUtcDateMs(todayStr) - parseUtcDateMs(startDate)) / 86_400_000),
  );
  const maxReadDay = articleProgress.reduce(
    (max, item) => (item.day_number > max ? item.day_number : max),
    1,
  );

  return Math.min(30, Math.max(1, diffDays + 1, maxReadDay));
}
