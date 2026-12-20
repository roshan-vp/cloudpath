import { describe, expect, it } from 'vitest';
import { buildCoachThreads } from './coachThreads';
import type { CoachMessage } from '../types';

function makeMsg(partial: Partial<CoachMessage>): CoachMessage {
  return {
    id: partial.id ?? 'm1',
    session_id: partial.session_id ?? 's1',
    role: partial.role ?? 'user',
    mode: partial.mode ?? 'coach',
    content: partial.content ?? 'Hello',
    proposed_actions: [],
    created_at: partial.created_at ?? '2026-12-20T09:00:00.000Z',
  };
}

describe('coachThreads', () => {
  it('groups messages into Claude/ChatGPT-style threads sorted newest first with date buckets', () => {
    const msgs: CoachMessage[] = [
      makeMsg({
        id: '1',
        session_id: 'older',
        mode: 'interview',
        content: 'Quiz me on Terraform state locking',
        created_at: '2026-12-19T10:00:00.000Z',
      }),
      makeMsg({
        id: '2',
        session_id: 'older',
        role: 'assistant',
        mode: 'interview',
        content: 'What happens if two engineers apply simultaneously?',
        created_at: '2026-12-19T10:02:00.000Z',
      }),
      makeMsg({
        id: '3',
        session_id: 'today-chat',
        mode: 'coach',
        content: 'Plan my 25m AWS VPC lab before shift',
        created_at: '2026-12-20T08:00:00.000Z',
      }),
    ];

    const threads = buildCoachThreads(msgs, '2026-12-20');
    expect(threads).toHaveLength(2);
    expect(threads[0].sessionId).toBe('today-chat');
    expect(threads[0].bucket).toBe('Today');
    expect(threads[0].title).toContain('Plan my 25m AWS VPC lab');

    expect(threads[1].sessionId).toBe('older');
    expect(threads[1].bucket).toBe('Yesterday');
    expect(threads[1].mode).toBe('interview');
    expect(threads[1].messageCount).toBe(2);
  });

  it('filters threads by search query across titles and replies', () => {
    const msgs: CoachMessage[] = [
      makeMsg({ id: '1', session_id: 's1', content: 'Fix Docker DNS', created_at: '2026-12-20T08:00:00.000Z' }),
      makeMsg({ id: '2', session_id: 's2', content: 'Review IAM policies', created_at: '2026-12-20T09:00:00.000Z' }),
    ];

    const matches = buildCoachThreads(msgs, '2026-12-20', 'docker');
    expect(matches.map((t) => t.sessionId)).toEqual(['s1']);
  });
});
