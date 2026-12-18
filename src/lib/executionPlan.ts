import type { FocusSession } from '../types';

export type EffortBucket = 'building' | 'fundamentals' | 'exploration';

export interface DirectionTrack {
  primary: string;
  secondary: string;
  supporting: string;
  activeProject: string;
}

export interface First7DaysState {
  projectName: string;
  unfinishedFeatures: [string, string, string];
  checkedSteps: boolean[];
}

export interface SundayAuditWeek {
  checked: boolean[];
  blockerNote: string;
}

export interface ExecutionPlanState {
  direction: DirectionTrack;
  first7Days: First7DaysState;
  yearEvidenceNote: string;
  /** Maps focus_session id (or `${started_at}_${minutes}`) -> effort bucket */
  sessionBuckets: Record<string, EffortBucket>;
  /** Keyed by weekStartStr (YYYY-MM-DD) */
  sundayAudits: Record<string, SundayAuditWeek>;
}

export const DEFAULT_DIRECTION: DirectionTrack = {
  primary: 'Cloud & DevOps',
  secondary: 'Linux & Networking',
  supporting: 'Python & Scripting',
  activeProject: '',
};

export const FIRST_7_DAYS_STEPS = [
  'Select one existing project.',
  'Identify three unfinished features.',
  'Complete at least one feature without following a tutorial.',
  'Push the code to GitHub.',
  'Write down what was difficult and what you learned.',
] as const;

export const FIVE_RESTRICTIONS = [
  {
    title: 'No course hopping',
    detail: 'Do not start another course while an existing project is unfinished.',
  },
  {
    title: 'No technology hopping',
    detail: 'Do not change direction just because another technology looks exciting.',
  },
  {
    title: 'No tutorial dependency',
    detail: 'Attempt the task yourself before searching for a step-by-step solution.',
  },
  {
    title: 'No perfectionism',
    detail: 'Publish functional work instead of polishing it forever.',
  },
  {
    title: 'No invisible progress',
    detail: 'Keep evidence of what you have actually built.',
  },
] as const;

export const THREE_PRINCIPLES = [
  {
    title: 'Output beats input',
    detail: 'Completing a course is not equivalent to being able to build.',
  },
  {
    title: 'Consistency beats intensity',
    detail: 'Sustainable focused work is more useful than occasional extreme sessions.',
  },
  {
    title: 'External reality beats self-assessment',
    detail: 'Test skills through deployed apps, code reviews, interviews, and real bugs.',
  },
] as const;

export const SUNDAY_AUDIT_ITEMS = [
  'I built or improved a real feature.',
  'I committed meaningful code to GitHub.',
  'I solved Linux, Python, or problem-solving tasks independently.',
  'I learned something by debugging a real problem.',
  'I made measurable progress toward deploying my project.',
  'I reviewed my mistakes and planned the next week.',
] as const;

export const EFFORT_BUCKET_META: Array<{
  id: EffortBucket;
  label: string;
  targetPct: number;
  hint: string;
}> = [
  {
    id: 'building',
    label: 'Building (70%)',
    targetPct: 70,
    hint: 'Implement features, configs, debug, test, and deploy real setups.',
  },
  {
    id: 'fundamentals',
    label: 'Fundamentals (20%)',
    targetPct: 20,
    hint: 'Linux, networking, Python, core concepts & troubleshooting.',
  },
  {
    id: 'exploration',
    label: 'Exploration (10%)',
    targetPct: 10,
    hint: 'New technologies, tutorials, docs & research.',
  },
];

const STORAGE_KEY = 'cloudpath:execution-plan-v1';

export function getDefaultExecutionState(): ExecutionPlanState {
  return {
    direction: { ...DEFAULT_DIRECTION },
    first7Days: {
      projectName: '',
      unfinishedFeatures: ['', '', ''],
      checkedSteps: FIRST_7_DAYS_STEPS.map(() => false),
    },
    yearEvidenceNote: '',
    sessionBuckets: {},
    sundayAudits: {},
  };
}

export function loadExecutionState(): ExecutionPlanState {
  const defaults = getDefaultExecutionState();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ExecutionPlanState>;
    const rawFeatures = parsed.first7Days?.unfinishedFeatures;
    const unfinishedFeatures: [string, string, string] = [
      typeof rawFeatures?.[0] === 'string' ? rawFeatures[0] : '',
      typeof rawFeatures?.[1] === 'string' ? rawFeatures[1] : '',
      typeof rawFeatures?.[2] === 'string' ? rawFeatures[2] : '',
    ];
    const checkedSteps = FIRST_7_DAYS_STEPS.map((_, idx) =>
      Boolean(parsed.first7Days?.checkedSteps?.[idx]),
    );

    return {
      direction: {
        primary: parsed.direction?.primary?.trim() || DEFAULT_DIRECTION.primary,
        secondary: parsed.direction?.secondary?.trim() || DEFAULT_DIRECTION.secondary,
        supporting: parsed.direction?.supporting?.trim() || DEFAULT_DIRECTION.supporting,
        activeProject: parsed.direction?.activeProject ?? '',
      },
      first7Days: {
        projectName: parsed.first7Days?.projectName ?? '',
        unfinishedFeatures,
        checkedSteps,
      },
      yearEvidenceNote: parsed.yearEvidenceNote ?? '',
      sessionBuckets:
        parsed.sessionBuckets && typeof parsed.sessionBuckets === 'object'
          ? parsed.sessionBuckets
          : {},
      sundayAudits:
        parsed.sundayAudits && typeof parsed.sundayAudits === 'object'
          ? parsed.sundayAudits
          : {},
    };
  } catch {
    return defaults;
  }
}

export function saveExecutionState(state: ExecutionPlanState): ExecutionPlanState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota or private mode issues
  }
  return state;
}

export function inferEffortBucketFromCategory(category?: string | null): EffortBucket {
  const c = (category ?? '').toLowerCase();
  if (
    c.includes('networking') ||
    c.includes('core') ||
    c.includes('dsa') ||
    c.includes('linux')
  ) {
    return 'fundamentals';
  }
  if (c.includes('ai') || c.includes('research') || c.includes('tutorial')) {
    return 'exploration';
  }
  return 'building';
}

export function compute702010Split(
  sessions: FocusSession[],
  sessionBuckets: Record<string, EffortBucket>,
  weekStartStr: string,
): {
  totalMinutes: number;
  buildingMinutes: number;
  fundamentalsMinutes: number;
  explorationMinutes: number;
  buildingPct: number;
  fundamentalsPct: number;
  explorationPct: number;
} {
  let buildingSeconds = 0;
  let fundamentalsSeconds = 0;
  let explorationSeconds = 0;

  for (const s of sessions) {
    const dayStr = s.started_at.slice(0, 10);
    if (dayStr < weekStartStr) continue;
    const secs =
      s.duration_seconds && s.duration_seconds > 0 ? s.duration_seconds : (s.minutes || 0) * 60;
    const bucket = sessionBuckets[s.id] ?? 'building';
    if (bucket === 'fundamentals') fundamentalsSeconds += secs;
    else if (bucket === 'exploration') explorationSeconds += secs;
    else buildingSeconds += secs;
  }

  const totalSeconds = buildingSeconds + fundamentalsSeconds + explorationSeconds;
  const totalMinutes = Math.round(totalSeconds / 60);
  const buildingMinutes = Math.round(buildingSeconds / 60);
  const fundamentalsMinutes = Math.round(fundamentalsSeconds / 60);
  const explorationMinutes = Math.round(explorationSeconds / 60);

  if (totalSeconds === 0) {
    return {
      totalMinutes: 0,
      buildingMinutes: 0,
      fundamentalsMinutes: 0,
      explorationMinutes: 0,
      buildingPct: 0,
      fundamentalsPct: 0,
      explorationPct: 0,
    };
  }

  return {
    totalMinutes,
    buildingMinutes,
    fundamentalsMinutes,
    explorationMinutes,
    buildingPct: Math.round((buildingSeconds / totalSeconds) * 100),
    fundamentalsPct: Math.round((fundamentalsSeconds / totalSeconds) * 100),
    explorationPct: Math.round((explorationSeconds / totalSeconds) * 100),
  };
}
