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
    tag: 'Affect Labeling · Lieberman 2007 + Seligman 2005',
    prompt: 'Label my exact state (1–3 words) + 1 specific event going well and why',
    hint: 'Putting feelings into words dampens amygdala reactivity via RVLPFC; causal attribution counters negativity bias.',
    placeholder: 'State: restless, 6h sleep. Going well: finished API setup because I isolated one bug first.',
  },
  {
    key: 'morning_priority',
    number: 2,
    tag: 'Mental Contrasting · Oettingen / Wang 2021',
    prompt: 'What is my desired outcome today, and what internal obstacle inside me blocks it?',
    hint: 'Positive fantasy alone lowers effort; contrasting a clear outcome against your real inner obstacle activates action.',
    placeholder: 'Outcome: ship auth module before 3 PM. Internal obstacle: urge to open feeds when hitting an unfamiliar error.',
  },
  {
    key: 'morning_guardrail',
    number: 3,
    tag: 'Implementation Intention · Gollwitzer 2006 (d = 0.65)',
    prompt: 'If [exact cue or urge happens], then I will [specific observable action]',
    hint: 'Pre-wiring a concrete cue-to-action script shifts control from depleted willpower to automatic cue detection.',
    placeholder: 'If I feel stuck for 5 mins and reach for my phone, then I will leave the phone in another room and write 1 debug test.',
  },
];

export const EVENING_QUESTIONS: Array<ReflectionQuestion<EveningFieldKey>> = [
  {
    key: 'evening_learned',
    number: 1,
    tag: 'Retrieval Practice · Karpicke & Roediger 2006',
    prompt: 'What did I learn?',
    hint: 'Free recall from memory without checking notes strengthens neural memory traces more than passive re-reading.',
    placeholder: 'From memory, the core mechanism or lesson today was…',
  },
  {
    key: 'evening_disagreed',
    number: 2,
    tag: 'Elaborative Interrogation · Pressley et al.',
    prompt: 'What did I disagree with?',
    hint: 'Challenging an idea, habit, or assumption with "why might this be flawed?" forces deep schema integration.',
    placeholder: 'Claim, approach, or impulse I rejected — and the evidence against it…',
  },
  {
    key: 'evening_life_link',
    number: 3,
    tag: 'Schema Transfer · Near → Far Mapping',
    prompt: 'Where do I see this in my life?',
    hint: 'Mapping a concept onto your real decisions, coding, or habits builds transferable mental models.',
    placeholder: 'Where this same pattern shows up in my work, focus, or behavior…',
  },
  {
    key: 'evening_differently',
    number: 4,
    tag: 'Cognitive Offload · Scullin et al. 2018',
    prompt: 'What will I do differently?',
    hint: 'Writing one concrete next action clears unfinished-task tension (Zeigarnik effect), improving sleep and follow-through.',
    placeholder: 'Tomorrow at [time/cue], my specific behavioral adjustment is…',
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
