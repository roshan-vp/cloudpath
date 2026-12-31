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
  tag: string;
  prompt: string;
  hint: string;
  placeholder: string;
}

export const MORNING_QUESTIONS: Array<ReflectionQuestion<MorningFieldKey>> = [
  {
    key: 'morning_grounding',
    number: 1,
    tag: 'Mindset · Gratitude · Control',
    prompt: 'How is my mind right now, what am I grateful for, and what will I let go of?',
    hint: 'Name your mental/energy state, 1 thing you appreciate today, and 1 worry outside your control.',
    placeholder: 'Calm & alert. Grateful for... Letting go of...',
  },
  {
    key: 'morning_priority',
    number: 2,
    tag: 'Focus · Identity',
    prompt: 'What is today’s #1 win, and what would the best version of me do right now?',
    hint: 'Pick the single outcome that makes today count and the character-driven action to start.',
    placeholder: 'Today’s #1 win is... My disciplined first step is...',
  },
  {
    key: 'morning_guardrail',
    number: 3,
    tag: 'Obstacle · If-Then Plan',
    prompt: 'Where could I slip or get distracted today, and what is my If-Then response?',
    hint: 'Spot likely friction or phone traps in advance so your response is automatic.',
    placeholder: 'If I feel stuck or reach for my phone at..., then I will...',
  },
];

export const EVENING_QUESTIONS: Array<ReflectionQuestion<EveningFieldKey>> = [
  {
    key: 'evening_learned',
    number: 1,
    tag: 'Insight',
    prompt: 'What did I learn?',
    hint: 'Capture a core concept, realization, or hard-earned truth from today.',
    placeholder: 'Today I realized or learned...',
  },
  {
    key: 'evening_disagreed',
    number: 2,
    tag: 'Critical Thinking',
    prompt: 'What did I disagree with?',
    hint: 'Note an idea, assumption, impulse, or advice you questioned or pushed back on.',
    placeholder: 'I disagreed with... because...',
  },
  {
    key: 'evening_life_link',
    number: 3,
    tag: 'Real-Life Pattern',
    prompt: 'Where do I see this in my life?',
    hint: 'Connect today’s lesson to your work, habits, relationships, or daily decisions.',
    placeholder: 'I see this pattern showing up in...',
  },
  {
    key: 'evening_differently',
    number: 4,
    tag: 'Next Adjustment',
    prompt: 'What will I do differently?',
    hint: 'State one concrete change you will apply starting tomorrow morning.',
    placeholder: 'Tomorrow I will change / test...',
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
