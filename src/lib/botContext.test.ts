import { describe, expect, it } from 'vitest';
import {
  buildBotContextSnapshot,
  buildConversationMemoryDigest,
  buildTimeFlowContext,
} from './botContext';
import { buildDynamicBotPrompts } from './botPrompts';
import { DEFAULT_BOT_PROFILE, normalizeBotProfile } from './profileDefaults';
import type { CoachMessage, SkillMastery } from '../types';

describe('bot context and dynamic prompts', () => {
  const skills: SkillMastery[] = [
    { id: 's1', skill: 'Terraform', level: 'seen', updated_at: '' },
    { id: 's2', skill: 'Linux', level: 'can_do_alone', updated_at: '' },
  ];

  it('normalizes BotProfile with new learning context fields', () => {
    const prof = normalizeBotProfile({ currentStage: 'AWS SAA prep' });
    expect(prof.currentStage).toBe('AWS SAA prep');
    expect(prof.learningSources).toBe(DEFAULT_BOT_PROFILE.learningSources);
  });

  it('tailors context snapshot cleanly by mode', () => {
    const baseInput = {
      botProfile: DEFAULT_BOT_PROFILE,
      tasks: [],
      checklist: [],
      checklistTotalCount: 5,
      todayCheckin: null,
      checkins: [],
      streakStats: {
        current: 3,
        best: 5,
        total: 10,
        checkedToday: false,
        missedYesterday: false,
        canUseShield: false,
        shieldUsedThisWeek: false,
        todayFocusMinutes: 25,
        lateNightTodayMinutes: 0,
        lateNightWindowOpen: false,
        savedByLateNightFallback: false,
        dailyTargetMinutes: 120,
        weeklyAvgHours: 2.5,
        weeklyAvgHoursRequired: 1.5 as const,
        freezeQualified: true,
        last7Days: [],
      },
      studyTotals: {
        todaySeconds: 1500,
        lateNightTodaySeconds: 0,
        weekSeconds: 3600,
        monthSeconds: 7200,
        allTimeSeconds: 10800,
        todayPomodoroCount: 1,
        byTaskSeconds: {},
        byDayMinutes: {},
      },
      skills,
      decks: [{ id: 'd1', title: 'AWS IAM', description: '', created_at: '' }],
      dueCards: [
        {
          id: 'c1',
          deck_id: 'd1',
          front: 'What is IAM Role?',
          back: 'Temp creds',
          tags: [],
          ease_factor: 2.5,
          interval_days: 0,
          repetitions: 0,
          next_due: '2026-12-15',
          created_at: '',
        },
      ],
      learningLogs: [],
      errorLogs: [],
      weeklyReview: { id: 'w1', week_start: '2026-12-14', content: 'Good week' },
      deadlines: [],
    };

    const coachCtx = buildBotContextSnapshot({
      ...baseInput,
      mode: 'coach',
    }) as { studyStats: { studyStreakCurrent: number; studyMinutesToday: number } };

    expect(coachCtx.studyStats.studyStreakCurrent).toBe(3);
    expect(coachCtx.studyStats.studyMinutesToday).toBe(25);

    const interviewCtx = buildBotContextSnapshot({
      ...baseInput,
      mode: 'interview',
    }) as { dueFlashcardDecks: Array<{ deck: string; due: number }> };

    expect(interviewCtx.dueFlashcardDecks).toEqual([{ deck: 'AWS IAM', due: 1 }]);
  });

  it('generates mode-specific rotating prompts referencing stage, sources, and weak skills', () => {
    const interviewPrompts = buildDynamicBotPrompts({
      profile: {
        ...DEFAULT_BOT_PROFILE,
        currentStage: 'Junior AWS learner',
        activeProjects: 'Terraform S3 lab',
      },
      mode: 'interview',
      openTasks: [],
      dueCardsCount: 2,
      streakCurrent: 4,
      badDayActive: false,
      skills,
      decks: [{ id: 'd1', title: 'VPC Networking', description: '', created_at: '' }],
    });

    expect(interviewPrompts.some((p) => p.includes('Junior AWS learner'))).toBe(true);
    expect(interviewPrompts.some((p) => p.includes('Terraform'))).toBe(true);
    expect(interviewPrompts.some((p) => p.includes('VPC Networking'))).toBe(true);
  });

  it('computes natural time-flow phases in Asia/Kolkata accurately', () => {
    expect(buildTimeFlowContext(new Date('2026-12-16T04:00:00.000Z')).phase).toBe('morning');
    expect(buildTimeFlowContext(new Date('2026-12-16T14:30:00.000Z')).phase).toBe('evening_shift');
    const windDown = buildTimeFlowContext(new Date('2026-12-16T17:50:00.000Z'));
    expect(windDown.phase).toBe('post_shift_wind_down');
    expect(windDown.minutesToMidnight).toBe(40);
    expect(buildTimeFlowContext(new Date('2026-12-16T19:15:00.000Z')).phase).toBe(
      'late_night_sleep_window',
    );
  });

  it('builds cross-session conversation memory digest excluding the active session', () => {
    const msgs: CoachMessage[] = [
      {
        id: '1',
        session_id: 'old-session',
        role: 'user',
        mode: 'coach',
        content: 'How do I fix Docker Compose DNS?',
        proposed_actions: [],
        created_at: '2026-12-14T10:00:00.000Z',
      },
      {
        id: '2',
        session_id: 'old-session',
        role: 'assistant',
        mode: 'coach',
        content: 'Put both services on the same user-defined bridge network.',
        proposed_actions: [],
        created_at: '2026-12-14T10:01:00.000Z',
      },
      {
        id: '3',
        session_id: 'current-session',
        role: 'user',
        mode: 'mentor',
        content: 'Review my Terraform repo',
        proposed_actions: [],
        created_at: '2026-12-16T11:00:00.000Z',
      },
    ];

    const digest = buildConversationMemoryDigest(msgs, 'current-session');
    expect(digest.activeSessionMessagesCount).toBe(1);
    expect(digest.totalStoredMessages).toBe(3);
    expect(digest.priorSessions).toHaveLength(1);
    expect(digest.priorSessions[0].userAsked).toContain('Docker Compose DNS');
    expect(digest.priorSessions[0].coachNote).toContain('bridge network');
  });
});
