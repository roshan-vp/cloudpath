import { describe, expect, it } from 'vitest';
import {
  computePendingDeadlineStages,
  formatCallMeBotDeadlineMessage,
  isValidWhatsAppConfig,
  normalizeCallMeBotPhone,
} from './whatsappAlerts';

describe('whatsappAlerts', () => {
  it('normalizes phone numbers and validates CallMeBot credentials', () => {
    expect(normalizeCallMeBotPhone('91 98765-43210')).toBe('+919876543210');
    expect(normalizeCallMeBotPhone('+91 98765 43210')).toBe('+919876543210');
    expect(isValidWhatsAppConfig('+91 9876543210', '123456')).toBe(true);
    expect(isValidWhatsAppConfig('123', '123456')).toBe(false);
    expect(isValidWhatsAppConfig('+919876543210', 'ab')).toBe(false);
  });

  it('triggers 24h, 1h, and due stages cleanly without duplicates', () => {
    const now = Date.UTC(2026, 11, 19, 12, 0, 0);
    const in12Hours = new Date(now + 12 * 3600 * 1000).toISOString();
    const in40Mins = new Date(now + 40 * 60 * 1000).toISOString();
    const justDue = new Date(now - 5 * 60 * 1000).toISOString();
    const weekOld = new Date(now - 7 * 24 * 3600 * 1000).toISOString();

    expect(computePendingDeadlineStages({ target_at: in12Hours }, now)).toEqual(['24h']);
    expect(
      computePendingDeadlineStages({ target_at: in12Hours, whatsapp_notified_stages: ['24h'] }, now),
    ).toEqual([]);

    expect(computePendingDeadlineStages({ target_at: in40Mins }, now)).toEqual(['1h']);
    expect(
      computePendingDeadlineStages({ target_at: in40Mins, whatsapp_notified_stages: ['1h'] }, now),
    ).toEqual([]);

    expect(computePendingDeadlineStages({ target_at: justDue }, now)).toEqual(['due']);
    expect(
      computePendingDeadlineStages({ target_at: justDue, whatsapp_notified_stages: ['due'] }, now),
    ).toEqual([]);

    // Stale old deadlines beyond 6h grace period should not spam
    expect(computePendingDeadlineStages({ target_at: weekOld }, now)).toEqual([]);
  });

  it('formats readable WhatsApp alert text', () => {
    const now = Date.UTC(2026, 11, 19, 12, 0, 0);
    const target = new Date(now + 30 * 60 * 1000).toISOString();
    const msg = formatCallMeBotDeadlineMessage(
      { title: 'AWS SAA Practice Exam', category: 'AWS', target_at: target },
      '1h',
      now,
    );
    expect(msg).toContain('[Cloudpath] 30m left');
    expect(msg).toContain('[AWS] AWS SAA Practice Exam');
    expect(msg).toContain('IST');
  });
});
