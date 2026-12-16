import type { BotProfile, HabitType, XpConfig, XpTitleTier } from '../types';

export const DEFAULT_XP_TITLES: XpTitleTier[] = [
  { minLevel: 1, title: 'Beginner' },
  { minLevel: 3, title: 'Apprentice' },
  { minLevel: 5, title: 'Builder' },
  { minLevel: 8, title: 'Practitioner' },
  { minLevel: 10, title: 'Engineer' },
  { minLevel: 15, title: 'Architect' },
  { minLevel: 20, title: 'Principal' },
];

export const DEFAULT_XP_CONFIG: XpConfig = {
  focus25: 15,
  focus50: 30,
  checklistItem: 5,
  checklistAllBonus: 10,
  dailyDone: 20,
  streakBonusPerDay: 2,
  streakBonusCap: 30,
  taskLow: 5,
  taskMedium: 10,
  taskHigh: 20,
  flashcardEach: 1,
  flashcardQueueClear: 10,
  errorLogFix: 10,
  weeklyReview: 25,
  roadmapProof: 100,
  positiveHabit: 10,
  avoidClean: 10,
  weeklyFiveDaysBonus: 50,
  defaultAvoidPenalty: -10,
  dailyPenaltyCap: -30,
  bounceBackBonus: 10,
  dailyFocusCap: 8,
  dailyFlashcardXpCap: 50,
  dailyTaskCap: 10,
  taskMinAgeSeconds: 60,
  titles: DEFAULT_XP_TITLES,
};

export const DEFAULT_BOT_PROFILE: BotProfile = {
  currentStage:
    'Beginner-to-intermediate Cloud/DevOps learner building daily Linux, Git, and AWS fundamentals toward a junior cloud role.',
  learningSources:
    'Official AWS docs, hands-on Linux/Docker labs, spaced-repetition flashcards, and practical mini-projects.',
  learningMethod:
    'Hands-on labs first (25-50 min blocks), active recall after sessions, error logging when stuck, and 10-min minimums on low-energy days.',
  coreWhy:
    'Earn career freedom, financial stability, and the ability to work on meaningful remote/global engineering teams.',
  activeProjects:
    'Building Cloudpath labs, Linux shell scripting exercises, and static/3-tier AWS deployments.',
  goals:
    'Land a first Cloud/DevOps role through consistent hands-on labs, Linux/AWS practice, and shipped proof-of-work projects.',
  flaws:
    'Over-watching tutorials instead of doing hands-on labs, losing momentum after tiring days, and getting pulled into distractions.',
  motivation:
    'Building real skills every day so my future self has career freedom, stability, and remote/global opportunities.',
  whatToDo:
    'Complete one focused hands-on block, review due flashcards, and ship one small visible step today.',
  philosophy: 'Never miss twice. Ten minutes still counts. Progress over perfection.',
  identityStatement: 'I’m becoming a cloud engineer.',
};

export const DEFAULT_CHECKLIST_ITEMS: string[] = [
  'First 10 minutes: do the sticky-note task',
  'Hands-on lab or practice, not just videos',
  'Phone in another room during the block',
  'Write one line in my learning log',
  'Set up tomorrow: laptop open, first action noted',
];

export interface StarterHabitSeed {
  name: string;
  type: HabitType;
  icon: string;
  penalty: number;
  is_private: boolean;
  neutral_label: string;
}

export const DEFAULT_STARTER_HABITS: StarterHabitSeed[] = [
  {
    name: 'Gym / Exercise',
    type: 'build',
    icon: 'dumbbell',
    penalty: -10,
    is_private: false,
    neutral_label: 'Personal habit',
  },
  {
    name: 'Reading',
    type: 'build',
    icon: 'book',
    penalty: -10,
    is_private: false,
    neutral_label: 'Personal habit',
  },
  {
    name: '7h+ Sleep',
    type: 'build',
    icon: 'moon',
    penalty: -10,
    is_private: false,
    neutral_label: 'Personal habit',
  },
  {
    name: 'Doomscrolling',
    type: 'avoid',
    icon: 'smartphone',
    penalty: -10,
    is_private: false,
    neutral_label: 'Screen focus habit',
  },
  {
    name: 'Gaming binge',
    type: 'avoid',
    icon: 'gamepad',
    penalty: -10,
    is_private: false,
    neutral_label: 'Focus boundary',
  },
  {
    name: 'Late-night screen time',
    type: 'avoid',
    icon: 'eye',
    penalty: -10,
    is_private: false,
    neutral_label: 'Rest boundary',
  },
  {
    name: 'Junk food',
    type: 'avoid',
    icon: 'utensils',
    penalty: -10,
    is_private: false,
    neutral_label: 'Health boundary',
  },
];

export const HABIT_ICON_OPTIONS = [
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'dumbbell', label: 'Workout' },
  { id: 'book', label: 'Reading' },
  { id: 'moon', label: 'Sleep' },
  { id: 'smartphone', label: 'Phone' },
  { id: 'gamepad', label: 'Gaming' },
  { id: 'eye', label: 'Screen' },
  { id: 'utensils', label: 'Food' },
  { id: 'shield', label: 'Shield' },
  { id: 'flame', label: 'Energy' },
  { id: 'lock', label: 'Private' },
] as const;

export function normalizeXpConfig(raw?: Partial<XpConfig> | null): XpConfig {
  const mergedTitles =
    Array.isArray(raw?.titles) && raw.titles.length > 0
      ? raw.titles
          .filter((t) => typeof t?.minLevel === 'number' && typeof t?.title === 'string' && t.title.trim())
          .map((t) => ({ minLevel: Math.max(1, Math.round(t.minLevel)), title: t.title.trim() }))
          .sort((a, b) => a.minLevel - b.minLevel)
      : DEFAULT_XP_TITLES;

  const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  return {
    focus25: clampInt(raw?.focus25, DEFAULT_XP_CONFIG.focus25, 1, 200),
    focus50: clampInt(raw?.focus50, DEFAULT_XP_CONFIG.focus50, 1, 300),
    checklistItem: clampInt(raw?.checklistItem, DEFAULT_XP_CONFIG.checklistItem, 1, 50),
    checklistAllBonus: clampInt(raw?.checklistAllBonus, DEFAULT_XP_CONFIG.checklistAllBonus, 0, 100),
    dailyDone: clampInt(raw?.dailyDone, DEFAULT_XP_CONFIG.dailyDone, 1, 100),
    streakBonusPerDay: clampInt(raw?.streakBonusPerDay, DEFAULT_XP_CONFIG.streakBonusPerDay, 0, 20),
    streakBonusCap: clampInt(raw?.streakBonusCap, DEFAULT_XP_CONFIG.streakBonusCap, 0, 100),
    taskLow: clampInt(raw?.taskLow, DEFAULT_XP_CONFIG.taskLow, 1, 100),
    taskMedium: clampInt(raw?.taskMedium, DEFAULT_XP_CONFIG.taskMedium, 1, 100),
    taskHigh: clampInt(raw?.taskHigh, DEFAULT_XP_CONFIG.taskHigh, 1, 100),
    flashcardEach: clampInt(raw?.flashcardEach, DEFAULT_XP_CONFIG.flashcardEach, 1, 10),
    flashcardQueueClear: clampInt(
      raw?.flashcardQueueClear,
      DEFAULT_XP_CONFIG.flashcardQueueClear,
      0,
      100,
    ),
    errorLogFix: clampInt(raw?.errorLogFix, DEFAULT_XP_CONFIG.errorLogFix, 1, 100),
    weeklyReview: clampInt(raw?.weeklyReview, DEFAULT_XP_CONFIG.weeklyReview, 1, 200),
    roadmapProof: clampInt(raw?.roadmapProof, DEFAULT_XP_CONFIG.roadmapProof, 10, 500),
    positiveHabit: clampInt(raw?.positiveHabit, DEFAULT_XP_CONFIG.positiveHabit, 1, 50),
    avoidClean: clampInt(raw?.avoidClean, DEFAULT_XP_CONFIG.avoidClean, 1, 50),
    weeklyFiveDaysBonus: clampInt(
      raw?.weeklyFiveDaysBonus,
      DEFAULT_XP_CONFIG.weeklyFiveDaysBonus,
      0,
      200,
    ),
    defaultAvoidPenalty: clampInt(
      raw?.defaultAvoidPenalty,
      DEFAULT_XP_CONFIG.defaultAvoidPenalty,
      -20,
      -5,
    ),
    dailyPenaltyCap: clampInt(raw?.dailyPenaltyCap, DEFAULT_XP_CONFIG.dailyPenaltyCap, -100, -10),
    bounceBackBonus: clampInt(raw?.bounceBackBonus, DEFAULT_XP_CONFIG.bounceBackBonus, 0, 50),
    dailyFocusCap: DEFAULT_XP_CONFIG.dailyFocusCap,
    dailyFlashcardXpCap: DEFAULT_XP_CONFIG.dailyFlashcardXpCap,
    dailyTaskCap: DEFAULT_XP_CONFIG.dailyTaskCap,
    taskMinAgeSeconds: DEFAULT_XP_CONFIG.taskMinAgeSeconds,
    titles: mergedTitles.length > 0 ? mergedTitles : DEFAULT_XP_TITLES,
  };
}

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
