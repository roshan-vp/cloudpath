import type { StudyTotals } from './dates';
import type { StreakStats } from './streaks';
import type { HabitStreakStats, LevelProgress, XpSummary } from './xp';
import type {
  BotProfile,
  Checkin,
  CoachMode,
  DailyChecklistItem,
  Deadline,
  Deck,
  ErrorLogEntry,
  Flashcard,
  Habit,
  LearningLogEntry,
  Milestone,
  SkillMastery,
  Task,
  WeeklyReview,
} from '../types';

export interface BotContextInput {
  mode: CoachMode;
  botProfile: BotProfile;
  habits: Habit[];
  habitStreaks: Record<string, HabitStreakStats>;
  includePrivateHabits: boolean;
  tasks: Task[];
  checklist: DailyChecklistItem[];
  checklistTotalCount: number;
  todayCheckin: Checkin | null;
  checkins: Checkin[];
  streakStats: StreakStats;
  studyTotals: StudyTotals;
  levelProgress: LevelProgress;
  xpSummary: XpSummary;
  skills: SkillMastery[];
  decks: Deck[];
  dueCards: Flashcard[];
  learningLogs: LearningLogEntry[];
  errorLogs: ErrorLogEntry[];
  weeklyReview: WeeklyReview | null;
  milestones: Milestone[];
  deadlines: Deadline[];
}

export interface SanitizedHabitContext {
  name: string;
  type: 'build' | 'avoid';
  todayStatus: string | null;
  streak: number;
  bestStreak: number;
}

export function buildSanitizedHabitsForBot(
  habits: Habit[],
  habitStreaks: Record<string, HabitStreakStats>,
  includePrivateHabits: boolean,
): SanitizedHabitContext[] {
  return habits
    .filter((h) => h.active && (!h.is_private || includePrivateHabits))
    .map((h) => {
      const st = habitStreaks[h.id];
      return {
        name: h.is_private ? h.neutral_label || 'Private habit' : h.name,
        type: h.type,
        todayStatus: st?.todayStatus ?? null,
        streak: st?.current ?? 0,
        bestStreak: st?.best ?? 0,
      };
    });
}

export function buildBotContextSnapshot(input: BotContextInput) {
  const {
    mode,
    botProfile,
    habits,
    habitStreaks,
    includePrivateHabits,
    tasks,
    checklist,
    checklistTotalCount,
    todayCheckin,
    checkins,
    streakStats,
    studyTotals,
    levelProgress,
    xpSummary,
    skills,
    decks,
    dueCards,
    learningLogs,
    errorLogs,
    weeklyReview,
    milestones,
    deadlines,
  } = input;

  const openTasks = tasks
    .filter((t) => t.status !== 'done')
    .slice(0, 8)
    .map((t) => ({
      title: t.title,
      priority: t.priority,
      status: t.status,
      due_date: t.due_date,
      must_do: t.is_must_do,
    }));

  const checklistDone = checklist.filter((c) => c.done).length;
  const recentLearned = checkins
    .filter((c) => c.learned && c.learned.trim().length > 0)
    .slice(0, 5)
    .map((c) => ({ date: c.date, learned: c.learned.trim().slice(0, 180) }));

  const deckById = new Map(decks.map((d) => [d.id, d.title]));
  const dueByDeck: Record<string, number> = {};
  for (const card of dueCards) {
    const title = deckById.get(card.deck_id) ?? 'General';
    dueByDeck[title] = (dueByDeck[title] ?? 0) + 1;
  }

  const sanitizedHabits = buildSanitizedHabitsForBot(habits, habitStreaks, includePrivateHabits);
  const doneMilestones = milestones.filter((m) => m.done).length;

  const base = {
    mode,
    profile: {
      currentStage: botProfile.currentStage,
      learningSources: botProfile.learningSources,
      learningMethod: botProfile.learningMethod,
      coreWhy: botProfile.coreWhy,
      activeProjects: botProfile.activeProjects,
      goals: botProfile.goals,
      flaws: botProfile.flaws,
      motivation: botProfile.motivation,
      whatToDo: botProfile.whatToDo,
      philosophy: botProfile.philosophy,
    },
    gamification: {
      level: levelProgress.level,
      title: levelProgress.title,
      skillXp: levelProgress.skillXp,
      weeklyBalance: xpSummary.weeklyBalance,
      studyStreakCurrent: streakStats.current,
      studyStreakBest: streakStats.best,
      badDayMode: Boolean(todayCheckin?.bad_day),
      checklistProgress: `${checklistDone}/${checklistTotalCount}`,
      studyMinutesToday: Math.round(studyTotals.todaySeconds / 60),
      studyMinutesThisWeek: Math.round(studyTotals.weekSeconds / 60),
    },
    privateHabitsIncluded: includePrivateHabits,
  };

  if (mode === 'coach') {
    return {
      ...base,
      openTasks,
      habits: sanitizedHabits,
      dueFlashcardsCount: dueCards.length,
      recentLearned,
      recentRecall: learningLogs.slice(0, 3).map((l) => ({
        date: l.date,
        topic: l.topic,
        recall: l.recall_text.slice(0, 140),
      })),
      upcomingDeadlines: deadlines.slice(0, 3).map((d) => ({
        title: d.title,
        targetAt: d.target_at,
        category: d.category,
      })),
    };
  }

  if (mode === 'mentor') {
    return {
      ...base,
      roadmap: {
        completed: `${doneMilestones}/${milestones.length}`,
        milestones: milestones.map((m) => ({ quarter: m.quarter, title: m.title, done: m.done })),
      },
      skillMastery: skills.map((s) => ({ skill: s.skill, level: s.level })),
      latestWeeklyReview: weeklyReview?.content?.slice(0, 500) ?? '',
      habits: sanitizedHabits,
      upcomingDeadlines: deadlines.slice(0, 4).map((d) => ({
        title: d.title,
        targetAt: d.target_at,
        category: d.category,
      })),
    };
  }

  // Interview mode: skills, due decks, recent error logs, and recall logs
  return {
    ...base,
    skillMastery: skills.map((s) => ({ skill: s.skill, level: s.level })),
    dueFlashcardDecks: Object.entries(dueByDeck).map(([deck, due]) => ({ deck, due })),
    recentErrors: errorLogs.slice(0, 5).map((e) => ({
      topic: e.topic,
      what: e.what_happened.slice(0, 120),
      fix: e.fix.slice(0, 120),
      reviewedCount: e.reviewed_count,
    })),
    recentRecall: learningLogs.slice(0, 4).map((l) => ({
      date: l.date,
      topic: l.topic,
      recall: l.recall_text.slice(0, 140),
    })),
  };
}
