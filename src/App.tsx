import { useCallback, useEffect, useState } from 'react';
import { ChecklistCard } from './components/ChecklistCard';
import { CoachDrawer } from './components/CoachDrawer';
import { DailyBriefingCard } from './components/DailyBriefingCard';
import { DoThisNowCard } from './components/DoThisNowCard';
import { FocusTimerCard, type ExternalFocusTrigger } from './components/FocusTimerCard';
import { HabitsCard } from './components/HabitsCard';
import { HeroHeader, type AppTab } from './components/HeroHeader';
import { LearningLabSection } from './components/LearningLabSection';
import { LoginPage } from './components/LoginPage';
import { AppBootSkeleton } from './components/MotionPrimitives';
import { RecoverySection } from './components/RecoverySection';
import { RoadmapSection } from './components/RoadmapSection';
import { SettingsModal } from './components/SettingsModal';
import { StreakCard } from './components/StreakCard';
import { TasksBoard } from './components/TasksBoard';
import { ToastContainer } from './components/ToastContainer';
import { WeeklyReviewSection } from './components/WeeklyReviewSection';
import { XpHistorySection } from './components/XpHistorySection';
import { useAuth } from './hooks/useAuth';
import { useCoach } from './hooks/useCoach';
import { useGamification } from './hooks/useGamification';
import { useLearningLab } from './hooks/useLearningLab';
import { useRecovery } from './hooks/useRecovery';
import { useTasks } from './hooks/useTasks';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useTracker } from './hooks/useTracker';
import { useUserSettings } from './hooks/useUserSettings';
import { buildBotContextSnapshot } from './lib/botContext';
import { addDaysStr, formatLocalDate } from './lib/dates';
import {
  buildTaskDeadlineDefault,
  linkDeadlineToTask,
  loadDeadlineTaskLinks,
  pruneDeadlineTaskLinks,
  saveDeadlineTaskLinks,
  unlinkDeadline,
  type DeadlineTaskLinks,
} from './lib/deadlineLinks';
import {
  loadExecutionState,
  saveExecutionState,
  type EffortBucket,
  type ExecutionPlanState,
} from './lib/executionPlan';
import type { ConfidenceLevel, ReviewRating } from './lib/sm2';
import { exportBackupJson, exportTasksCsv } from './lib/exportData';
import type { CoachMode, Flashcard, ProposedAction, Task } from './types';

export default function App() {
  const { user, loading: authLoading, submitting, authError, signIn, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [coachOpen, setCoachOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recallPromptTask, setRecallPromptTask] = useState<string | null>(null);
  const [quickRecallText, setQuickRecallText] = useState('');
  const [sessionOutputType, setSessionOutputType] = useState('Built / improved feature');
  const [attemptedBeforeTutorial, setAttemptedBeforeTutorial] = useState(true);
  const [focusTrigger, setFocusTrigger] = useState<ExternalFocusTrigger | null>(null);
  const [executionState, setExecutionState] = useState<ExecutionPlanState>(() =>
    loadExecutionState(),
  );
  const [deadlineTaskLinks, setDeadlineTaskLinks] = useState<DeadlineTaskLinks>(() =>
    loadDeadlineTaskLinks(),
  );

  const updateExecutionState = useCallback(
    (updater: (prev: ExecutionPlanState) => ExecutionPlanState) => {
      setExecutionState((prev) => saveExecutionState(updater(prev)));
    },
    [],
  );

  const userId = user?.id;
  const userSettings = useUserSettings(userId, showToast);
  const gamification = useGamification(userId, userSettings.xpConfig, showToast);
  const tasksApi = useTasks(userId, showToast);
  const tracker = useTracker(userId, showToast, userSettings.streakShieldsUsed);
  const learning = useLearningLab(userId, showToast);
  const recovery = useRecovery(userId, showToast);
  const coach = useCoach(userId, showToast, {
    botProfile: userSettings.botProfile,
    habits: gamification.habits,
    habitStreaks: gamification.habitStreaks,
    includePrivateHabits: userSettings.includePrivateInExports,
    checklistTotalCount: userSettings.checklistItems.length,
  });

  const getBotContextPreview = useCallback(
    (targetMode: CoachMode) =>
      buildBotContextSnapshot({
        mode: targetMode,
        botProfile: userSettings.botProfile,
        habits: gamification.habits,
        habitStreaks: gamification.habitStreaks,
        includePrivateHabits: userSettings.includePrivateInExports,
        tasks: tasksApi.tasks,
        checklist: tracker.checklist,
        checklistTotalCount: userSettings.checklistItems.length,
        todayCheckin: tracker.todayCheckin,
        checkins: tracker.checkins,
        streakStats: tracker.streakStats,
        studyTotals: tracker.studyTotals,
        levelProgress: gamification.levelProgress,
        xpSummary: gamification.xpSummary,
        skills: learning.skills,
        decks: learning.decks,
        dueCards: learning.dueCards,
        learningLogs: learning.learningLogs,
        errorLogs: learning.errorLogs,
        weeklyReview: tracker.weeklyReview,
        milestones: tracker.milestones,
        deadlines: tracker.deadlines,
        coachMessages: coach.allMessages,
        activeSessionId: coach.sessionId,
      }),
    [
      userSettings.botProfile,
      userSettings.includePrivateInExports,
      userSettings.checklistItems.length,
      gamification.habits,
      gamification.habitStreaks,
      gamification.levelProgress,
      gamification.xpSummary,
      tasksApi.tasks,
      tracker.checklist,
      tracker.todayCheckin,
      tracker.checkins,
      tracker.streakStats,
      tracker.studyTotals,
      tracker.weeklyReview,
      tracker.milestones,
      tracker.deadlines,
      learning.skills,
      learning.decks,
      learning.dueCards,
      learning.learningLogs,
      learning.errorLogs,
      coach.allMessages,
      coach.sessionId,
    ],
  );

  const handleToggleTodayDone = useCallback(async () => {
    const nextDone = await tracker.toggleTodayDone();
    const refId = `daily_done:${tracker.todayStr}`;
    if (nextDone) {
      const nextStreak = tracker.streakStats.checkedToday
        ? tracker.streakStats.current
        : tracker.streakStats.current + 1;
      await gamification.awardXp('bonus', refId, 'Daily study check-in', {
        kind: 'daily_done',
        streakDays: nextStreak,
      });

      const weekEnd = addDaysStr(tracker.weekStartStr, 6);
      const doneThisWeek = new Set(
        tracker.checkins
          .filter((c) => c.done && c.date >= tracker.weekStartStr && c.date <= weekEnd)
          .map((c) => c.date),
      );
      doneThisWeek.add(tracker.todayStr);
      if (doneThisWeek.size >= 5) {
        await gamification.awardXp(
          'bonus',
          `weekly_5of7:${tracker.weekStartStr}`,
          '5/7 days studied weekly bonus',
          { kind: 'weekly_5of7' },
        );
      }
    } else {
      await gamification.revokeXp('bonus', refId, 'Daily study check-in');
    }
  }, [tracker, gamification]);

  const handleToggleChecklistItem = useCallback(
    async (itemIndex: number) => {
      const res = await tracker.toggleChecklistItem(itemIndex);
      if (!res) return;
      const itemRef = `${tracker.todayStr}:${itemIndex}`;
      const allRef = `checklist_all:${tracker.todayStr}`;

      if (res.nextDone) {
        await gamification.awardXp('checklist', itemRef, 'Checklist item');
        const doneIndices = new Set(
          tracker.checklist.filter((c) => c.done).map((c) => c.item_index),
        );
        doneIndices.add(itemIndex);
        const totalItems = userSettings.checklistItems.length;
        if (totalItems > 0 && Array.from({ length: totalItems }, (_, i) => i).every((i) => doneIndices.has(i))) {
          await gamification.awardXp('bonus', allRef, 'All checklist items bonus', {
            kind: 'checklist_all',
          });
        }
      } else {
        await gamification.revokeXp('checklist', itemRef, 'Checklist item');
        await gamification.revokeXp('bonus', allRef);
      }
    },
    [tracker, gamification, userSettings.checklistItems.length],
  );

  const handleSessionComplete = useCallback(
    async (params: {
      minutes: number;
      durationSeconds: number;
      source: 'pomodoro' | 'stopwatch';
      taskId?: string | null;
      effortBucket?: EffortBucket;
    }) => {
      const saved = await tracker.addFocusSession(params);
      if (saved) {
        if (params.effortBucket) {
          updateExecutionState((prev) => ({
            ...prev,
            sessionBuckets: {
              ...prev.sessionBuckets,
              [saved.id]: params.effortBucket!,
            },
          }));
        }
        const mins = Math.round(
          saved.duration_seconds > 0 ? saved.duration_seconds / 60 : saved.minutes,
        );
        await gamification.awardXp(
          'focus',
          saved.id,
          `${saved.source === 'pomodoro' ? 'Focus session' : 'Stopwatch'} (${mins}m)`,
          { minutes: mins },
        );
      }
      return saved;
    },
    [tracker, gamification, updateExecutionState],
  );

  const handleToggleTaskComplete = useCallback(
    async (id: string) => {
      const res = await tasksApi.toggleComplete(id);
      if (!res) return;
      if (res.nextDone) {
        await gamification.awardXp('task', res.task.id, `Task: ${res.task.title}`);
      } else {
        await gamification.revokeXp('task', res.task.id, res.task.title);
      }
    },
    [tasksApi, gamification],
  );

  const handleSetTaskStatus = useCallback(
    async (id: string, status: 'todo' | 'doing' | 'done') => {
      const res = await tasksApi.setTaskStatus(id, status);
      if (!res) return;
      if (res.nextStatus === 'done' && res.prevStatus !== 'done') {
        await gamification.awardXp('task', res.task.id, `Task: ${res.task.title}`);
      } else if (res.prevStatus === 'done' && res.nextStatus !== 'done') {
        await gamification.revokeXp('task', res.task.id, res.task.title);
      }
    },
    [tasksApi, gamification],
  );

  const handleReviewCard = useCallback(
    async (card: Flashcard, rating: ReviewRating, confidence: ConfidenceLevel) => {
      const wasLastDue =
        learning.dueCards.length === 1 && learning.dueCards[0]?.id === card.id;
      await learning.reviewCard(card, rating, confidence);
      await gamification.awardXp('flashcard', `${card.id}:${Date.now()}`, 'Flashcard review');
      if (wasLastDue) {
        await gamification.awardXp(
          'bonus',
          `flashcard_queue:${tracker.todayStr}`,
          'Cleared daily flashcard queue',
          { kind: 'flashcard_queue' },
        );
      }
    },
    [learning, gamification, tracker.todayStr],
  );

  const handleAddErrorLog = useCallback(
    async (input: { topic: string; what_happened: string; why: string; fix: string }) => {
      const saved = await learning.addErrorLog(input);
      if (saved && saved.fix.trim().length > 0) {
        await gamification.awardXp(
          'review',
          `error_fix:${saved.id}`,
          `Error log fix: ${saved.topic}`,
          { kind: 'error_fix' },
        );
      }
      return saved;
    },
    [learning, gamification],
  );

  const handleSaveWeeklyReview = useCallback(
    async (content: string) => {
      const ok = await tracker.saveWeeklyReview(content);
      if (ok && content.trim().length >= 10) {
        await gamification.awardXp(
          'review',
          `weekly_review:${tracker.weekStartStr}`,
          'Weekly review written',
          { kind: 'weekly_review' },
        );
      }
    },
    [tracker, gamification],
  );

  const handleToggleMilestone = useCallback(
    async (id: string) => {
      const res = await tracker.toggleMilestone(id);
      if (!res) return;
      if (res.nextDone) {
        await gamification.awardXp(
          'proof',
          res.milestone.id,
          `Roadmap proof: ${res.milestone.title}`,
        );
      } else {
        await gamification.revokeXp('proof', res.milestone.id, res.milestone.title);
      }
    },
    [tracker, gamification],
  );

  useEffect(() => {
    saveDeadlineTaskLinks(deadlineTaskLinks);
  }, [deadlineTaskLinks]);

  useEffect(() => {
    if (tracker.loading || tasksApi.loading) return;
    const validDeadlines = new Set(tracker.deadlines.map((d) => d.id));
    const validTasks = new Set(tasksApi.tasks.map((t) => t.id));
    setDeadlineTaskLinks((prev) => pruneDeadlineTaskLinks(prev, validDeadlines, validTasks));
  }, [tracker.loading, tasksApi.loading, tracker.deadlines, tasksApi.tasks]);

  const handleLinkDeadlineToTask = useCallback((deadlineId: string, taskId: string) => {
    setDeadlineTaskLinks((prev) => linkDeadlineToTask(prev, deadlineId, taskId));
  }, []);

  const handleUnlinkDeadline = useCallback((deadlineId: string) => {
    setDeadlineTaskLinks((prev) => unlinkDeadline(prev, deadlineId));
  }, []);

  const handleDeleteDeadline = useCallback(
    async (deadlineId: string) => {
      await tracker.deleteDeadline(deadlineId);
      setDeadlineTaskLinks((prev) => unlinkDeadline(prev, deadlineId));
    },
    [tracker],
  );

  const handleSyncTaskDueDate = useCallback(
    async (taskId: string, dueDate: string) => {
      if (!dueDate) return;
      await tasksApi.updateTask(taskId, { due_date: dueDate });
    },
    [tasksApi],
  );

  const handleCreateDeadlineForTask = useCallback(
    async (task: Task) => {
      const defaults = buildTaskDeadlineDefault(task, tasksApi.todayStr);
      const created = await tracker.addDeadline(defaults.title, defaults.targetIso, defaults.category);
      if (!created) return;
      setDeadlineTaskLinks((prev) => linkDeadlineToTask(prev, created.id, task.id));
      if (!task.due_date) {
        await tasksApi.updateTask(task.id, { due_date: defaults.dueDate });
      }
    },
    [tracker, tasksApi],
  );

  const handleApproveCoachAction = useCallback(
    async (messageId: string, action: ProposedAction) => {
      if (action.type === 'create_task') {
        await tasksApi.createTask({
          title: action.title,
          priority: action.priority,
          category: action.category,
          due_date: action.due_date,
        });
      } else if (action.type === 'create_card') {
        await learning.createCard({
          front: action.front,
          back: action.back,
          tags: action.tags,
        });
      } else if (action.type === 'create_error_log') {
        await learning.addErrorLog({
          topic: action.topic,
          what_happened: action.what_happened,
          why: action.why,
          fix: action.fix,
        });
      } else if (action.type === 'set_tomorrow_action') {
        await tracker.upsertTodayCheckin({ tomorrow_action: action.action });
      }

      coach.removeProposedAction(messageId, action.id);
      showToast({ message: 'Approved and saved to Cloudpath', variant: 'success' });
    },
    [tasksApi, learning, tracker, coach, showToast],
  );

  if (authLoading) {
    return <AppBootSkeleton />;
  }

  if (!user) {
    return <LoginPage onSignIn={signIn} submitting={submitting} error={authError} />;
  }

  const todayStr = formatLocalDate();

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <div className="max-w-[1180px] mx-auto px-3 sm:px-4 py-3">
        <HeroHeader
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          levelProgress={gamification.levelProgress}
          weeklyBalance={gamification.xpSummary.weeklyBalance}
          botProfile={userSettings.botProfile}
          levelUpBanner={gamification.levelUpBanner}
          onDismissLevelUp={gamification.dismissLevelUp}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenCoach={() => setCoachOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onSignOut={signOut}
          deadlines={tracker.deadlines}
          tasks={tasksApi.tasks}
          todayStr={tasksApi.todayStr}
          deadlineTaskLinks={deadlineTaskLinks}
          onAddDeadline={tracker.addDeadline}
          onDeleteDeadline={handleDeleteDeadline}
          onLinkDeadlineToTask={handleLinkDeadlineToTask}
          onUnlinkDeadline={handleUnlinkDeadline}
          onSyncTaskDueDate={handleSyncTaskDueDate}
          onCreateTaskFromDeadline={tasksApi.createTask}
          skills={learning.skills}
          direction={executionState.direction}
        />

        <main className="mt-4 space-y-8">
          {activeTab === 'today' && (
            <section className="space-y-4">
              <DoThisNowCard
                tasks={tasksApi.tasks}
                todayStr={tasksApi.todayStr}
                badDayActive={Boolean(tracker.todayCheckin?.bad_day)}
                onStartFocus={(taskId, minutes) => {
                  setFocusTrigger({ key: Date.now(), minutes, taskId });
                  if (minutes === 10 && !tracker.todayCheckin?.bad_day) {
                    tracker.upsertTodayCheckin({ bad_day: true });
                  }
                }}
                onCompleteTask={handleToggleTaskComplete}
              />

              <DailyBriefingCard
                briefing={coach.briefing}
                loading={coach.briefingLoading}
                error={coach.briefingError}
                fallbackReason={coach.fallbackReason}
                onGenerate={coach.fetchOrGenerateBriefing}
              />

              {/* Bento Grid: Streak + Checklist + Merged Timer/Stopwatch */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-4 flex">
                  <div className="w-full flex">
                    <StreakCard
                      stats={tracker.streakStats}
                      badDayActive={Boolean(tracker.todayCheckin?.bad_day)}
                      onToggleDone={handleToggleTodayDone}
                      onToggleBadDay={tracker.toggleBadDayMode}
                      onUseWeeklyShield={() =>
                        userSettings.activateWeeklyShield(tracker.yesterdayStr)
                      }
                    />
                  </div>
                </div>

                <div className="lg:col-span-4 flex">
                  <div className="w-full flex">
                    <ChecklistCard
                      items={userSettings.checklistItems}
                      checklist={tracker.checklist}
                      todayCheckin={tracker.todayCheckin}
                      yesterdayTomorrowAction={tracker.yesterdayTomorrowAction}
                      badDayActive={Boolean(tracker.todayCheckin?.bad_day)}
                      onToggleItem={handleToggleChecklistItem}
                      onUpdateCheckinText={tracker.upsertTodayCheckin}
                      onOpenRecallModal={() => setRecallPromptTask('Today study recall')}
                      onOpenSettings={() => setSettingsOpen(true)}
                    />
                  </div>
                </div>

                <div className="lg:col-span-4 flex">
                  <div className="w-full flex">
                    <FocusTimerCard
                      tasks={tasksApi.tasks}
                      studyTotals={tracker.studyTotals}
                      externalTrigger={focusTrigger}
                      onSessionComplete={handleSessionComplete}
                      onAfterWorkSession={(title) => setRecallPromptTask(title)}
                    />
                  </div>
                </div>
              </div>

              {/* Build & Avoid Habits */}
              <HabitsCard
                habits={gamification.habits}
                habitStreaks={gamification.habitStreaks}
                xpConfig={userSettings.xpConfig}
                todayPenaltyTotal={gamification.xpSummary.todayPenaltyTotal}
                recentSlipAt={gamification.xpSummary.recentSlipAt}
                badDayActive={Boolean(tracker.todayCheckin?.bad_day)}
                migrationMissing={gamification.migrationMissing}
                onToggleBuild={gamification.toggleBuildHabit}
                onToggleAvoidClean={gamification.toggleAvoidClean}
                onLogSlip={gamification.logAvoidSlip}
                onCreateHabit={gamification.createHabit}
                onDeleteHabit={gamification.deleteHabit}
              />

              {/* Editable To-Do List */}
              <TasksBoard
                tasks={
                  tracker.todayCheckin?.bad_day
                    ? tasksApi.tasks.filter((t) => t.is_must_do || t.status !== 'done').slice(0, 3)
                    : tasksApi.tasks
                }
                loading={tasksApi.loading}
                todayStr={tasksApi.todayStr}
                byTaskSeconds={tracker.studyTotals.byTaskSeconds}
                onCreateTask={tasksApi.createTask}
                onUpdateTask={tasksApi.updateTask}
                onToggleComplete={handleToggleTaskComplete}
                onSetTaskStatus={handleSetTaskStatus}
                onDeleteTask={tasksApi.deleteTask}
                onReorderTasks={tasksApi.reorderTasks}
                onSaveImportantPoints={learning.addLearningLog}
                onCreateFlashcard={learning.createCard}
                deadlines={tracker.deadlines}
                deadlineTaskLinks={deadlineTaskLinks}
                onCreateDeadlineForTask={handleCreateDeadlineForTask}
                onDeleteDeadline={handleDeleteDeadline}
              />
            </section>
          )}

          {activeTab === 'learning' && (
            <LearningLabSection
              decks={learning.decks}
              cards={learning.cards}
              dueCards={learning.dueCards}
              calibration={learning.calibration}
              learningLogs={learning.learningLogs}
              errorLogs={learning.errorLogs}
              skills={learning.skills}
              onCreateDeck={learning.createDeck}
              onCreateCard={learning.createCard}
              onDeleteCard={learning.deleteCard}
              onReviewCard={handleReviewCard}
              onAddLearningLog={learning.addLearningLog}
              onAddErrorLog={handleAddErrorLog}
              onMarkErrorReviewed={learning.markErrorReviewed}
              onSetSkillLevel={learning.setSkillLevel}
            />
          )}

          {activeTab === 'review' && (
            <WeeklyReviewSection
              weeklyReview={tracker.weeklyReview}
              weekStartStr={tracker.weekStartStr}
              studyTotals={tracker.studyTotals}
              focusSessions={tracker.focusSessions}
              executionState={executionState}
              onUpdateExecutionState={updateExecutionState}
              onSaveWeeklyReview={handleSaveWeeklyReview}
              levelProgress={gamification.levelProgress}
              xpSummary={gamification.xpSummary}
              studyStreak={tracker.streakStats}
              habits={gamification.habits}
              habitStreaks={gamification.habitStreaks}
            />
          )}

          {activeTab === 'roadmap' && (
            <RoadmapSection
              milestones={tracker.milestones}
              onToggleMilestone={handleToggleMilestone}
              executionState={executionState}
              onUpdateExecutionState={updateExecutionState}
            />
          )}

          {activeTab === 'xp' && (
            <XpHistorySection
              events={gamification.xpEvents}
              levelProgress={gamification.levelProgress}
              xpSummary={gamification.xpSummary}
              onUndoLast={gamification.undoLastXpEvent}
            />
          )}

          {activeTab === 'recovery' && (
            <RecoverySection
              todayStr={recovery.todayStr}
              loading={recovery.loading}
              migrationMissing={recovery.migrationMissing}
              stats={recovery.stats}
              checkins={recovery.checkins}
              slips={recovery.slips}
              urges={recovery.urges}
              articleProgress={recovery.articleProgress}
              onSaveCheckin={recovery.saveCheckin}
              onLogUrge={recovery.logUrge}
              onLogSlip={recovery.logSlip}
              onSaveArticle={recovery.saveArticleProgress}
            />
          )}
        </main>

        <footer className="text-center text-[var(--mut)] py-10 space-y-2">
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="mono-label px-4 py-2 rounded-full border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--gray)]"
            >
              Switch theme
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="mono-label px-4 py-2 rounded-full border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--gray)]"
            >
              Backup & AI Privacy
            </button>
          </div>
          <p className="mono-label text-[11px]">
            Cloudpath · Private Supabase Workspace with Row Level Security
          </p>
        </footer>
      </div>

      {/* Session Output Rule + Active Recall Prompt Modal */}
      {recallPromptTask !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div
            role="dialog"
            aria-label="Session output log"
            className="w-full max-w-md rounded-[24px] bg-[var(--bg)] border border-[var(--line)] p-6 shadow-2xl space-y-3 origin-top cp-menu-in"
          >
            <span className="mono-label text-[#0a63e8]">
              Session Rule · Output Beats Input
            </span>
            <h3 className="font-semibold text-lg">What did you produce?</h3>
            <p className="text-xs text-[var(--mut)]">
              Topic: <b>{recallPromptTask}</b>. Never finish a session without leaving concrete
              work or an independent takeaway.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Built / improved feature',
                'Wrote script / config',
                'Committed to GitHub',
                'Debugged real issue',
                'Recall note',
              ].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setSessionOutputType(kind)}
                  className={`px-2.5 py-1 rounded-full border mono-label text-[10px] transition ${
                    sessionOutputType === kind
                      ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12]'
                      : 'border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={attemptedBeforeTutorial}
                onChange={(e) => setAttemptedBeforeTutorial(e.target.checked)}
                className="cp-check"
              />
              <span>Attempted this myself before looking at a tutorial</span>
            </label>

            <textarea
              rows={3}
              autoFocus
              value={quickRecallText}
              onChange={(e) => setQuickRecallText(e.target.value)}
              placeholder="What changed, broke, or got shipped? (commands, commit, or takeaway)…"
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setRecallPromptTask(null);
                  setQuickRecallText('');
                }}
                className="px-4 py-2 rounded-full border border-[var(--line)] mono-label text-xs"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={async () => {
                  const text = quickRecallText.trim();
                  if (text) {
                    const prefix = `[${sessionOutputType}${attemptedBeforeTutorial ? ' · solo-first' : ''}] `;
                    await learning.addLearningLog(recallPromptTask, `${prefix}${text}`);
                  }
                  setRecallPromptTask(null);
                  setQuickRecallText('');
                }}
                className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold"
              >
                Save output
              </button>
            </div>
          </div>
        </div>
      )}

      <CoachDrawer
        open={coachOpen}
        onClose={() => setCoachOpen(false)}
        messages={coach.messages}
        mode={coach.mode}
        onModeChange={coach.setMode}
        streaming={coach.streaming}
        usedBackup={coach.usedBackup}
        fallbackReason={coach.fallbackReason}
        activeProvider={coach.activeProvider}
        usedToday={coach.usedToday}
        dailyLimit={coach.dailyLimit}
        botProfile={userSettings.botProfile}
        openTasks={tasksApi.tasks.filter((t) => t.status !== 'done')}
        dueCardsCount={learning.dueCards.length}
        streakCurrent={tracker.streakStats.current}
        badDayActive={Boolean(tracker.todayCheckin?.bad_day)}
        habits={gamification.habits}
        skills={learning.skills}
        decks={learning.decks}
        includePrivateHabits={userSettings.includePrivateInExports}
        botContextPreview={getBotContextPreview(coach.mode)}
        onOpenSettings={() => {
          setCoachOpen(false);
          setSettingsOpen(true);
        }}
        onSendMessage={coach.sendMessage}
        onNewChat={coach.startNewChat}
        onClearHistory={coach.clearHistory}
        onApproveAction={handleApproveCoachAction}
        onRejectAction={coach.removeProposedAction}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        userEmail={user.email}
        settings={userSettings.settings}
        getBotContextPreview={getBotContextPreview}
        onSaveSettings={userSettings.saveSettings}
        onExportTasksCsv={() => exportTasksCsv(tasksApi.tasks, todayStr)}
        onExportJson={() => {
          const allowedHabits = gamification.habits.filter(
            (h) => !h.is_private || userSettings.includePrivateInExports,
          );
          const allowedHabitIds = new Set(allowedHabits.map((h) => h.id));
          exportBackupJson(
            {
              tasks: tasksApi.tasks,
              checkins: tracker.checkins,
              focus_sessions: tracker.focusSessions,
              milestones: tracker.milestones,
              deadlines: tracker.deadlines,
              decks: learning.decks,
              cards: learning.cards,
              learning_log: learning.learningLogs,
              error_logs: learning.errorLogs,
              skill_mastery: learning.skills,
              habits: allowedHabits,
              habit_logs: gamification.habitLogs.filter((l) => allowedHabitIds.has(l.habit_id)),
              xp_events: gamification.xpEvents,
            },
            todayStr,
          );
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
