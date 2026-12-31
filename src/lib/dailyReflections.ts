import type { DailyReflection } from '../types';

export type ReflectionMode = 'morning' | 'evening' | 'both';

export type MorningFieldKey =
  | 'morning_grounding'
  | 'morning_priority'
  | 'morning_guardrail';

export type EveningFieldKey =
  | 'evening_learned'
  | 'evening_disagreed'
  | 'evening_life_link'
  | 'evening_differently';

export type ReflectionFieldKey = MorningFieldKey | EveningFieldKey;

export interface ReflectionQuestion<K extends ReflectionFieldKey = ReflectionFieldKey> {
  key: K;
  number: number;
  prompt: string;
}

export const MORNING_QUESTIONS: Array<ReflectionQuestion<MorningFieldKey>> = [
  {
    key: 'morning_grounding',
    number: 1,
    prompt: 'Label my exact state (1–3 words) + 1 specific event going well and why'
  },
  {
    key: 'morning_priority',
    number: 2,
    prompt: 'What is my desired outcome today, and what internal obstacle inside me blocks it?'
  },
  {
    key: 'morning_guardrail',
    number: 3,
    prompt: 'If [exact cue or urge happens], then I will [specific observable action]'
  },
];

export const EVENING_QUESTIONS: Array<ReflectionQuestion<EveningFieldKey>> = [
  {
    key: 'evening_learned',
    number: 1,
    prompt: 'What did I learn?'
  },
  {
    key: 'evening_disagreed',
    number: 2,
    prompt: 'What did I disagree with?',
  },
  {
    key: 'evening_life_link',
    number: 3,
    prompt: 'Where do I see this in my life?',
  },
  {
    key: 'evening_differently',
    number: 4,
    prompt: 'What will I do differently?'
  },
];

export function createEmptyReflection(date: string): DailyReflection {
  return {
    id: `local-${date}`,
    date,
    morning_grounding: '',
    morning_priority: '',
    morning_guardrail: '',
    evening_learned: '',
    evening_disagreed: '',
    evening_life_link: '',
    evening_differently: '',
    updated_at: new Date().toISOString(),
  };
}

/**
 * Defaults to Morning Check-in before 12:00 PM local time,
 * and End-of-Day Review from 12:00 PM onward.
 */
export function getDefaultReflectionMode(now = new Date()): 'morning' | 'evening' {
  return now.getHours() < 12 ? 'morning' : 'evening';
}

export function countMorningAnswered(r: Partial<DailyReflection> | null | undefined): number {
  if (!r) return 0;
  return MORNING_QUESTIONS.reduce(
    (acc, q) => acc + (r[q.key]?.trim() ? 1 : 0),
    0,
  );
}

export function countEveningAnswered(r: Partial<DailyReflection> | null | undefined): number {
  if (!r) return 0;
  return EVENING_QUESTIONS.reduce(
    (acc, q) => acc + (r[q.key]?.trim() ? 1 : 0),
    0,
  );
}

export function hasAnyReflectionContent(r: Partial<DailyReflection> | null | undefined): boolean {
  return countMorningAnswered(r) > 0 || countEveningAnswered(r) > 0;
}

export function normalizeReflectionRow(
  raw: Partial<DailyReflection> & { date: string },
): DailyReflection {
  return {
    id: raw.id ?? `local-${raw.date}`,
    user_id: raw.user_id,
    date: raw.date,
    morning_grounding: typeof raw.morning_grounding === 'string' ? raw.morning_grounding : '',
    morning_priority: typeof raw.morning_priority === 'string' ? raw.morning_priority : '',
    morning_guardrail: typeof raw.morning_guardrail === 'string' ? raw.morning_guardrail : '',
    evening_learned: typeof raw.evening_learned === 'string' ? raw.evening_learned : '',
    evening_disagreed: typeof raw.evening_disagreed === 'string' ? raw.evening_disagreed : '',
    evening_life_link: typeof raw.evening_life_link === 'string' ? raw.evening_life_link : '',
    evening_differently:
      typeof raw.evening_differently === 'string' ? raw.evening_differently : '',
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString(),
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
  };
}
