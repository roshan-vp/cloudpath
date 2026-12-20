import { addDaysStr } from './dates';
import { getKolkataDateStr } from './recovery';
import type { CoachMessage, CoachMode } from '../types';

export type ThreadTimeBucket = 'Today' | 'Yesterday' | 'Previous 7 Days' | 'Earlier';

export interface CoachThreadSummary {
  sessionId: string;
  title: string;
  preview: string;
  mode: CoachMode;
  messageCount: number;
  updatedAt: string;
  localDate: string;
  bucket: ThreadTimeBucket;
}

function clipText(raw: string, maxLen: number): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trim()}…`;
}

export function getThreadBucket(localDate: string, todayStr: string): ThreadTimeBucket {
  if (localDate === todayStr) return 'Today';
  if (localDate === addDaysStr(todayStr, -1)) return 'Yesterday';
  if (localDate >= addDaysStr(todayStr, -6)) return 'Previous 7 Days';
  return 'Earlier';
}

export function buildCoachThreads(
  messages: CoachMessage[],
  todayStr: string = getKolkataDateStr(),
  query = '',
): CoachThreadSummary[] {
  const bySession = new Map<string, CoachMessage[]>();
  for (const msg of messages) {
    const list = bySession.get(msg.session_id) ?? [];
    list.push(msg);
    bySession.set(msg.session_id, list);
  }

  const q = query.trim().toLowerCase();
  const threads: CoachThreadSummary[] = [];

  for (const [sessionId, list] of bySession.entries()) {
    const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const firstUser = sorted.find((m) => m.role === 'user' && m.content.trim().length > 0);
    const lastMsg = sorted[sorted.length - 1];
    const titleSource = firstUser?.content || lastMsg?.content || 'New chat';
    const title = clipText(titleSource, 54) || 'Coach chat';
    const preview = clipText(lastMsg?.content || '', 72);

    if (q) {
      const hay = `${title} ${sorted.map((m) => m.content).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const updatedAt = lastMsg?.created_at ?? '';
    const localDate = updatedAt
      ? getKolkataDateStr(new Date(updatedAt))
      : todayStr;

    threads.push({
      sessionId,
      title,
      preview,
      mode: lastMsg?.mode ?? 'coach',
      messageCount: sorted.length,
      updatedAt,
      localDate,
      bucket: getThreadBucket(localDate, todayStr),
    });
  }

  return threads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
