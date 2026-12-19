import type { BotProfile } from '../types';

export const DEFAULT_BOT_PROFILE: BotProfile = {
  currentStage:
    'BCA student working a 6–11 pm shift, building practical Linux, Networking, Git, Docker, and AWS skills toward a first Cloud/DevOps role.',
  learningSources:
    'Official AWS/Linux docs, terminal practice labs, spaced-repetition flashcards, YouTube breakdowns turned into solo hands-on builds.',
  learningMethod:
    'Daytime labs (25–50 min) before the 6 pm shift, Built-Without-Tutorial debugging, Error Log notes, and a strict 10-min minimum on exhausting days.',
  coreWhy:
    'Build real engineering self-reliance, steady income, and clean daily routines without burning out or escaping into screens late at night.',
  activeProjects:
    'Cloudpath labs, Linux networking/routing practice, Docker setups built from scratch, and first AWS VPC/S3/IAM deployments.',
  goals:
    'Land an entry-level Cloud or DevOps job by turning every topic into working terminal setups, error fixes, and real GitHub repos.',
  flaws:
    'Tutorial dependence when feeling stuck, irregular sleep past 12:00 am, late-night phone scrolling after work, and dropping momentum after a slip.',
  motivation:
    'Showing up consistently even after long shifts—letting real shipped labs replace passive video watching.',
  whatToDo:
    'Knock out one hands-on task before 6 pm (or one 10-min setup step), protect phone-outside-bedroom wind-down, and sleep 12:00 am–7:30 am.',
  philosophy:
    'Ten minutes still counts. Never miss twice. Build without tutorials where it feels uncomfortable—that is where skill grows.',
  identityStatement: 'BCA → Cloud/DevOps engineer.',
};

export const DEFAULT_CHECKLIST_ITEMS: string[] = [
  'Attempt the task myself before opening any tutorial',
  'Finish session with concrete output (feature, script, or commit)',
  'Spend 70% of study time building vs. 10% passive exploration',
  'Phone in another room during the focus block',
  'Set up tomorrow: laptop open, first action noted',
];

export function normalizeBotProfile(raw?: Partial<BotProfile> | null): BotProfile {
  const pick = (v: unknown, fallback: string) =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim() : fallback;

  return {
    currentStage: pick(raw?.currentStage, DEFAULT_BOT_PROFILE.currentStage),
    learningSources: pick(raw?.learningSources, DEFAULT_BOT_PROFILE.learningSources),
    learningMethod: pick(raw?.learningMethod, DEFAULT_BOT_PROFILE.learningMethod),
    coreWhy: pick(raw?.coreWhy, DEFAULT_BOT_PROFILE.coreWhy),
    activeProjects: pick(raw?.activeProjects, DEFAULT_BOT_PROFILE.activeProjects),
    goals: pick(raw?.goals, DEFAULT_BOT_PROFILE.goals),
    flaws: pick(raw?.flaws, DEFAULT_BOT_PROFILE.flaws),
    motivation: pick(raw?.motivation, DEFAULT_BOT_PROFILE.motivation),
    whatToDo: pick(raw?.whatToDo, DEFAULT_BOT_PROFILE.whatToDo),
    philosophy: pick(raw?.philosophy, DEFAULT_BOT_PROFILE.philosophy),
    identityStatement: pick(raw?.identityStatement, DEFAULT_BOT_PROFILE.identityStatement),
  };
}
