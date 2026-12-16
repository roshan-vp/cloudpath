import { addDaysStr } from './dates';
import type { StudyTotals } from './dates';
import { getKolkataDateStr, getKolkataTimeStr } from './recovery';
import type { StreakStats } from './streaks';
import type { HabitStreakStats, LevelProgress, XpSummary } from './xp';
import type {
  BotProfile,
  Checkin,
  CoachMessage,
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
  coachMessages?: CoachMessage[];
  activeSessionId?: string;
  now?: Date;
}

export type TimeFlowPhase =
  | 'morning'
  | 'afternoon'
  | 'evening_shift'
  | 'post_shift_wind_down'
  | 'late_night_sleep_window';

export interface TimeFlowContext {
  timezone: string;
  date: string;
  time24: string;
  weekday: string;
  phase: TimeFlowPhase;
  phaseLabel: string;
  minutesToMidnight: number;
  guidance: string;
}

/**
 * Computes natural time-of-day context in Asia/Kolkata aligned with the user's
 * 6-11 pm evening shift and 12:00 am - 7:30 am sleep boundary.
 */
export function buildTimeFlowContext(now: Date = new Date()): TimeFlowContext {
  const date = getKolkataDateStr(now);
  const time24 = getKolkataTimeStr(now);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  }).format(now);

  const hour = Number(time24.slice(0, 2)) || 0;
  const minute = Number(time24.slice(3, 5)) || 0;
  const totalMins = hour * 60 + minute;
  const minutesToMidnight = hour >= 5 ? Math.max(0, 24 * 60 - totalMins) : 0;

  let phase: TimeFlowPhase = 'morning';
  let phaseLabel = 'Morning study window';
  let guidance =
    'Fresh daylight block before afternoon tasks and the 6-11 pm shift — ideal for a focused hands-on lab or the top Do-This-Now step.';

  if (hour >= 12 && hour < 17) {
    phase = 'afternoon';
    phaseLabel = 'Afternoon window (pre-shift)';
    guidance =
      'Midday window before the 6 pm shift — wrap up one clear 25-min practical slice or flashcard recall before work.';
  } else if (hour === 17 || (hour >= 18 && hour < 23)) {
    phase = hour === 17 ? 'afternoon' : 'evening_shift';
    phaseLabel = hour === 17 ? 'Pre-shift transition (near 6 pm)' : 'Evening shift window (6-11 pm)';
    guidance =
      hour === 17
        ? 'Shift starts at 6 pm soon — keep steps lightweight (10-min prep or quick card review) and avoid starting multi-hour tasks.'
        : 'Inside the 6-11 pm work shift — do not push heavy study; suggest only tiny 5-10 min notes or calm post-shift prep.';
  } else if (hour === 23) {
    phase = 'post_shift_wind_down';
    phaseLabel = 'Post-shift wind-down (11 pm-midnight)';
    guidance = `After 6-11 pm work with ${minutesToMidnight}m until the 12:00 am sleep target — suggest only 1 tiny 10-min wind-down / tomorrow-setup step, then sleep.`;
  } else if (hour >= 0 && hour < 5) {
    phase = 'late_night_sleep_window';
    phaseLabel = 'Past midnight sleep target (12:00 am-7:30 am)';
    guidance =
      'Past the 12:00 am sleep cutoff — gently prioritize shutting down screens, setting tomorrow up in 1 line, and getting sleep instead of new study.';
  }

  return {
    timezone: 'Asia/Kolkata',
    date,
    time24,
    weekday,
    phase,
    phaseLabel,
    minutesToMidnight,
    guidance,
  };
}

export interface PriorSessionDigest {
  sessionId: string;
  lastDate: string;
  mode: CoachMode;
  turns: number;
  userAsked: string;
  coachNote: string;
}

export function buildConversationMemoryDigest(
  messages: CoachMessage[] = [],
  activeSessionId?: string,
  maxSessions = 6,
): {
  activeSessionMessagesCount: number;
  totalStoredMessages: number;
  priorSessions: PriorSessionDigest[];
} {
  const activeSessionMessagesCount = activeSessionId
    ? messages.filter((m) => m.session_id === activeSessionId).length
    : messages.length;

  const bySession = new Map<string, CoachMessage[]>();
  for (const m of messages) {
    if (activeSessionId && m.session_id === activeSessionId) continue;
    const arr = bySession.get(m.session_id) ?? [];
    arr.push(m);
    bySession.set(m.session_id, arr);
  }

  const digests: PriorSessionDigest[] = [];
  for (const [sid, list] of bySession.entries()) {
    const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const last = sorted[sorted.length - 1];
    const firstUser = sorted.find((m) => m.role === 'user');
    const lastAssistant = [...sorted].reverse().find((m) => m.role === 'assistant');
    if (!firstUser && !lastAssistant) continue;
    digests.push({
      sessionId: sid,
      lastDate: (last?.created_at ?? '').slice(0, 10),
      mode: last?.mode ?? 'coach',
      turns: sorted.length,
      userAsked: (firstUser?.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
      coachNote: (lastAssistant?.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 160),
    });
  }

  digests.sort((a, b) => b.lastDate.localeCompare(a.lastDate));

  return {
    activeSessionMessagesCount,
    totalStoredMessages: messages.length,
    priorSessions: digests.slice(0, maxSessions),
  };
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
    coachMessages = [],
    activeSessionId,
    now,
  } = input;

  const timeFlow = buildTimeFlowContext(now);
  const memory = buildConversationMemoryDigest(coachMessages, activeSessionId);

  const openTasks = tasks
    .filter((t) => t.status !== 'done')
    .slice(0, 10)
    .map((t) => ({
      title: t.title,
      priority: t.priority,
      category: t.category,
      status: t.status,
      due_date: t.due_date,
      must_do: t.is_must_do,
    }));

  const recentCompletedTasks = tasks
    .filter((t) => t.status === 'done')
    .sort((a, b) => (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at))
    .slice(0, 10)
    .map((t) => ({
      title: t.title,
      category: t.category,
      completedDate: (t.completed_at ?? t.created_at).slice(0, 10),
    }));

  const checklistDone = checklist.filter((c) => c.done).length;
  const recentLearned = checkins
    .filter((c) => c.learned && c.learned.trim().length > 0)
    .slice(0, 10)
    .map((c) => ({ date: c.date, learned: c.learned.trim().slice(0, 180) }));

  const checkinByDate = new Map(checkins.map((c) => [c.date, c]));
  const timelineLast14d: Array<{
    date: string;
    studyMinutes: number;
    done: boolean;
    badDay: boolean;
    learned: string;
  }> = [];
  for (let offset = -13; offset <= 0; offset++) {
    const d = addDaysStr(timeFlow.date, offset);
    const ck = checkinByDate.get(d);
    const studyMinutes = studyTotals.byDayMinutes[d] ?? 0;
    const learned = ck?.learned?.trim().slice(0, 120) ?? '';
    if (studyMinutes > 0 || ck?.done || ck?.bad_day || learned || offset >= -2) {
      timelineLast14d.push({
        date: d,
        studyMinutes,
        done: Boolean(ck?.done),
        badDay: Boolean(ck?.bad_day),
        learned,
      });
    }
  }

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
    timeFlow,
    memory,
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
      lastWeekBalance: xpSummary.lastWeekBalance,
      studyStreakCurrent: streakStats.current,
      studyStreakBest: streakStats.best,
      badDayMode: Boolean(todayCheckin?.bad_day),
      checklistProgress: `${checklistDone}/${checklistTotalCount}`,
      studyMinutesToday: Math.round(studyTotals.todaySeconds / 60),
      studyMinutesThisWeek: Math.round(studyTotals.weekSeconds / 60),
      studyMinutesThisMonth: Math.round(studyTotals.monthSeconds / 60),
    },
    timelineLast14d,
    recentCompletedTasks,
    privateHabitsIncluded: includePrivateHabits,
  };

  if (mode === 'coach') {
    return {
      ...base,
      openTasks,
      habits: sanitizedHabits,
      dueFlashcardsCount: dueCards.length,
      recentLearned,
      recentRecall: learningLogs.slice(0, 8).map((l) => ({
        date: l.date,
        topic: l.topic,
        recall: l.recall_text.slice(0, 160),
      })),
      recentErrors: errorLogs.slice(0, 5).map((e) => ({
        date: e.date,
        topic: e.topic,
        what: e.what_happened.slice(0, 120),
        fix: e.fix.slice(0, 120),
      })),
      upcomingDeadlines: deadlines.slice(0, 4).map((d) => ({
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
      latestWeeklyReview: weeklyReview?.content?.slice(0, 800) ?? '',
      habits: sanitizedHabits,
      recentRecall: learningLogs.slice(0, 6).map((l) => ({
        date: l.date,
        topic: l.topic,
        recall: l.recall_text.slice(0, 140),
      })),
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
    recentErrors: errorLogs.slice(0, 8).map((e) => ({
      date: e.date,
      topic: e.topic,
      what: e.what_happened.slice(0, 140),
      fix: e.fix.slice(0, 140),
      reviewedCount: e.reviewed_count,
    })),
    recentRecall: learningLogs.slice(0, 8).map((l) => ({
      date: l.date,
      topic: l.topic,
      recall: l.recall_text.slice(0, 160),
    })),
  };
}
