import { buildTimeFlowContext } from './botContext';
import type { BotProfile, CoachMode, Deck, Habit, SkillMastery, Task } from '../types';

export interface DynamicPromptInput {
  profile: BotProfile;
  mode: CoachMode;
  openTasks: Task[];
  dueCardsCount: number;
  streakCurrent: number;
  badDayActive: boolean;
  habits: Habit[];
  includePrivateHabits: boolean;
  skills?: SkillMastery[];
  decks?: Deck[];
}

function clip(text: string, max = 75): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}…`;
}

export function buildDynamicBotPrompts(input: DynamicPromptInput): string[] {
  const {
    profile,
    mode,
    openTasks,
    dueCardsCount,
    streakCurrent,
    badDayActive,
    habits,
    includePrivateHabits,
    skills = [],
    decks = [],
  } = input;

  const topTask = openTasks.find((t) => t.is_must_do) ?? openTasks[0];
  const visibleHabits = habits.filter(
    (h) => h.active && (!h.is_private || includePrivateHabits),
  );
  const avoidSample = visibleHabits.find((h) => h.type === 'avoid');
  const buildSample = visibleHabits.find((h) => h.type === 'build');
  const weakSkill =
    skills.find((s) => s.level === 'seen') ?? skills.find((s) => s.level === 'practiced');
  const sampleDeck = decks[0];

  const timeFlow = buildTimeFlowContext();

  const pool: string[] = [];

  if (mode === 'coach') {
    if (timeFlow.phase === 'post_shift_wind_down' || timeFlow.phase === 'late_night_sleep_window') {
      pool.push(
        `It is ${timeFlow.time24} IST (${timeFlow.phaseLabel}) — give me one 5-min wrap-up and tomorrow's first sticky-note action.`,
      );
    } else if (timeFlow.phase === 'evening_shift') {
      pool.push(
        `I am in my 6-11 pm shift window (${timeFlow.time24} IST) — give me a 10-min post-shift micro-step.`,
      );
    } else if (timeFlow.phase === 'morning') {
      pool.push(
        `Good morning (${timeFlow.time24} IST) — pick my single highest-leverage hands-on step before noon.`,
      );
    }
    if (badDayActive) {
      pool.push(
        `Low-energy mode is on—apply "${clip(profile.philosophy, 65)}" to pick one 10-minute step.`,
      );
    }
    pool.push(
      `Given where I am (${clip(profile.currentStage, 55)}), what is my single best step today?`,
    );
    pool.push(
      `Using my learning sources (${clip(profile.learningSources, 55)}), design a 25-min hands-on block.`,
    );
    pool.push(
      `Fit "${clip(profile.whatToDo, 55)}" into my schedule (${clip(profile.learningMethod, 50)}).`,
    );
    pool.push(
      `Guard against my flaw (${clip(profile.flaws, 60)}) during today’s session.`,
    );
    pool.push(
      `Reconnect me to my core why ("${clip(profile.coreWhy, 60)}") and help me start in 2 minutes.`,
    );
    pool.push(
      `Move my active project forward (${clip(profile.activeProjects, 55)}) with one 15-min slice.`,
    );
    if (topTask) {
      pool.push(`Break down my task "${clip(topTask.title, 50)}" into a 10-minute first step.`);
    }
    if (dueCardsCount > 0) {
      pool.push(
        `I have ${dueCardsCount} due flashcards—how should I pair recall with hands-on practice?`,
      );
    }
    if (avoidSample) {
      const label = avoidSample.is_private ? avoidSample.neutral_label : avoidSample.name;
      pool.push(`How do I prevent "${clip(label, 35)}" tonight and protect my clean streak?`);
    }
    if (buildSample) {
      const label = buildSample.is_private ? buildSample.neutral_label : buildSample.name;
      pool.push(`Where does "${clip(label, 35)}" fit best around today’s study block?`);
    }
    pool.push(
      `Streak is ${streakCurrent} days—apply "${clip(profile.philosophy, 60)}" to keep momentum.`,
    );
  } else if (mode === 'mentor') {
    pool.push(
      `From my stage (${clip(profile.currentStage, 55)}) toward "${clip(profile.goals, 55)}", what gap should I close next?`,
    );
    pool.push(
      `Review my active project (${clip(profile.activeProjects, 55)}) and suggest one proof-of-work improvement.`,
    );
    pool.push(
      `Are my learning sources (${clip(profile.learningSources, 55)}) and method (${clip(profile.learningMethod, 50)}) balanced for hands-on depth?`,
    );
    pool.push(
      `Audit my workflow against my flaw ("${clip(profile.flaws, 55)}")—what should change this week?`,
    );
    if (weakSkill) {
      pool.push(
        `My "${weakSkill.skill}" skill is at "${weakSkill.level.replace(/_/g, ' ')}"—give me one mini-project to level it up.`,
      );
    }
    pool.push(
      `Reconnect my roadmap to my core why: "${clip(profile.coreWhy, 60)}".`,
    );
  } else {
    pool.push(
      `Ask me 1 realistic interview question calibrated to my stage: "${clip(profile.currentStage, 60)}".`,
    );
    if (weakSkill) {
      pool.push(
        `Quiz me on ${weakSkill.skill} (currently "${weakSkill.level.replace(/_/g, ' ')}")—wait for my answer first.`,
      );
    }
    if (sampleDeck) {
      pool.push(
        `Test me with a scenario question from my "${clip(sampleDeck.title, 45)}" deck.`,
      );
    }
    pool.push(
      `Quiz me on a troubleshooting scenario related to my active project (${clip(profile.activeProjects, 55)}).`,
    );
    pool.push(
      `Give me a hands-on diagnostic question so I avoid "${clip(profile.flaws, 55)}".`,
    );
    if (topTask) {
      pool.push(`Ask me an interview question related to "${clip(topTask.title, 50)}".`);
    }
    pool.push(
      `Give me a behavioral interview question grounded in "${clip(profile.philosophy, 55)}".`,
    );
  }

  return Array.from(new Set(pool));
}

export function getPromptSlice(prompts: string[], offset: number, count = 3): string[] {
  if (prompts.length <= count) return prompts;
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(prompts[(offset + i) % prompts.length]);
  }
  return result;
}
