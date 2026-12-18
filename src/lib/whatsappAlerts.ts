import type { Deadline } from '../types';

export type DeadlineAlertStage = '24h' | '1h' | 'due';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DUE_GRACE_MS = 6 * HOUR_MS;

export function normalizeCallMeBotPhone(raw: string): string {
  const cleaned = raw.replace(/[^\d+]/g, '').trim();
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export function isValidWhatsAppConfig(phone: string, apikey: string): boolean {
  const normalized = normalizeCallMeBotPhone(phone);
  return /^\+\d{8,15}$/.test(normalized) && apikey.trim().length >= 4;
}

/**
 * Determines which deadline alert stages ('24h' | '1h' | 'due') should be sent now
 * without repeating stages already recorded in `whatsapp_notified_stages`.
 */
export function computePendingDeadlineStages(
  deadline: Pick<Deadline, 'target_at' | 'whatsapp_notified_stages'>,
  nowMs: number,
): DeadlineAlertStage[] {
  const targetMs = new Date(deadline.target_at).getTime();
  if (Number.isNaN(targetMs)) return [];

  const sent = new Set(deadline.whatsapp_notified_stages ?? []);
  const diffMs = targetMs - nowMs;

  if (diffMs <= 0) {
    if (diffMs >= -DUE_GRACE_MS && !sent.has('due')) {
      return ['due'];
    }
    return [];
  }

  if (diffMs <= HOUR_MS) {
    return sent.has('1h') ? [] : ['1h'];
  }

  if (diffMs <= DAY_MS) {
    return sent.has('24h') ? [] : ['24h'];
  }

  return [];
}

export function formatTargetIst(targetIso: string): string {
  const d = new Date(targetIso);
  if (Number.isNaN(d.getTime())) return targetIso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatCallMeBotDeadlineMessage(
  deadline: Pick<Deadline, 'title' | 'category' | 'target_at'>,
  stage: DeadlineAlertStage,
  nowMs: number,
): string {
  const whenIst = formatTargetIst(deadline.target_at);
  const diffMs = Math.max(0, new Date(deadline.target_at).getTime() - nowMs);
  const minsLeft = Math.max(1, Math.round(diffMs / 60000));
  const hoursLeft = Math.max(1, Math.round(diffMs / HOUR_MS));

  const prefix =
    stage === 'due'
      ? '[Cloudpath] Deadline reached'
      : stage === '1h'
        ? `[Cloudpath] ${minsLeft}m left`
        : `[Cloudpath] ~${hoursLeft}h left`;

  const category = deadline.category?.trim() ? `[${deadline.category.trim()}] ` : '';
  return `${prefix}: ${category}${deadline.title} (Target: ${whenIst} IST)`;
}
