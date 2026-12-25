import { useCallback, useEffect, useState } from 'react';
import { CoachDrawer } from './components/CoachDrawer';
import { DailyBriefingCard } from './components/DailyBriefingCard';
import { DoThisNowCard } from './components/DoThisNowCard';
import { FocusFullscreenOverlay } from './components/FocusFullscreenOverlay';
import { FocusMiniPlayer } from './components/FocusMiniPlayer';
import { FocusStartConfirmModal } from './components/FocusStartConfirmModal';
import { FocusTimerCard, type ExternalFocusTrigger } from './components/FocusTimerCard';
import { HeroHeader, type AppTab } from './components/HeroHeader';
import { LearningLabSection } from './components/LearningLabSection';
import { LoginPage } from './components/LoginPage';
import { AppBootSkeleton } from './components/MotionPrimitives';
import { SettingsModal } from './components/SettingsModal';
import { StreakCard } from './components/StreakCard';
import { StreakCelebrationModal } from './components/StreakCelebrationModal';
import { TasksBoard } from './components/TasksBoard';
import { ToastContainer } from './components/ToastContainer';
import { WeeklyReviewSection } from './components/WeeklyReviewSection';
import { useAuth } from './hooks/useAuth';
import { useCoach } from './hooks/useCoach';
import { useFocusEngine } from './hooks/useFocusEngine';
import { useLearningLab } from './hooks/useLearningLab';
import { useTasks } from './hooks/useTasks';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useTracker } from './hooks/useTracker';
import { useUserSettings } from './hooks/useUserSettings';
import { buildBotContextSnapshot } from './lib/botContext';
import { formatLocalDate } from './lib/dates';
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
import {
  isLateNightStreakWindow,
  loadFreezeThresholdHours,
  saveFreezeThresholdHours,
  type WeeklyFreezeThresholdHours,
} from './lib/streaks';
import { isStreakSoundMuted, setStreakSoundMuted } from './lib/streakSound';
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
  const [freezeThresholdHours, setFreezeThresholdHours] = useState<WeeklyFreezeThresholdHours>(() =>
    loadFreezeThresholdHours(),
  );
  const [celebrationVariant, setCelebrationVariant] = useState<'ignite' | 'freeze' | null>(null);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isStreakSoundMuted());
  const [autoFreezeAttemptedDate, setAutoFreezeAttemptedDate] = useState<string>('');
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
  const tasksApi = useTasks(userId, showToast);
  const tracker = useTracker(
    userId,
    showToast,
    userSettings.streakShieldsUsed,
    freezeThresholdHours,
  );
  const learning = useLearningLab(userId, showToast);
  const coach = useCoach(userId, showToast, {
    botProfile: userSettings.botProfile,
    checklistTotalCount: userSettings.checklistItems.length,
  });

  const getBotContextPreview = useCallback(
    (targetMode: CoachMode) =>
      buildBotContextSnapshot({
        mode: targetMode,
        botProfile: userSettings.botProfile,
        tasks: tasksApi.tasks,
        checklist: tracker.checklist,
        checklistTotalCount: userSettings.checklistItems.length,
        todayCheckin: tracker.todayCheckin,
        checkins: tracker.checkins,
        streakStats: tracker.streakStats,
        studyTotals: tracker.studyTotals,
        skills: learning.skills,
        decks: learning.decks,
        dueCards: learning.dueCards,
        learningLogs: learning.learningLogs,
        errorLogs: learning.errorLogs,
        weeklyReview: tracker.weeklyReview,
        deadlines: tracker.deadlines,
        coachMessages: coach.allMessages,
        activeSessionId: coach.sessionId,
      }),
    [
      userSettings.botProfile,
      userSettings.checklistItems.length,
      tasksApi.tasks,
      tracker.checklist,
      tracker.todayCheckin,
      tracker.checkins,
      tracker.streakStats,
      tracker.studyTotals,
      tracker.weeklyReview,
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
    if (nextDone) setCelebrationVariant('ignite');
  }, [tracker]);

  const handleSessionComplete = useCallback(
    async (params: {
      minutes: number;
      durationSeconds: number;
      source: 'pomodoro' | 'stopwatch';
      taskId?: string | null;
      effortBucket?: EffortBucket;
    }) => {
      const wasCheckedBefore = tracker.streakStats.checkedToday;
      const prevMins = tracker.streakStats.todayFocusMinutes;
      const prevLateMins = tracker.streakStats.lateNightTodayMinutes;
      const lateNightAllowed = isLateNightStreakWindow();
      const addedMins = Math.round(
        params.durationSeconds > 0 ? params.durationSeconds / 60 : params.minutes,
      );

      const saved = await tracker.addFocusSession(params);
      if (saved && params.effortBucket) {
        updateExecutionState((prev) => ({
          ...prev,
          sessionBuckets: {
            ...prev.sessionBuckets,
            [saved.id]: params.effortBucket!,
          },
        }));
      }
      const reached2Hours = prevMins < 120 && prevMins + addedMins >= 120;
      const savedViaLateNight =
        lateNightAllowed &&
        prevMins + addedMins < 120 &&
        prevLateMins < 10 &&
        prevLateMins + addedMins >= 10;

      if (saved && savedViaLateNight) {
        void tracker.upsertTodayCheckin({ done: true, bad_day: true });
      }
      if (saved && !wasCheckedBefore && (reached2Hours || savedViaLateNight)) {
        setCelebrationVariant('ignite');
      }
      return saved;
    },
    [tracker, updateExecutionState],
  );

  useEffect(() => {
    if (
      tracker.loading ||
      userSettings.loading ||
      !tracker.streakStats.canUseShield ||
      autoFreezeAttemptedDate === tracker.yesterdayStr
    ) {
      return;
    }
    setAutoFreezeAttemptedDate(tracker.yesterdayStr);
    void userSettings.activateWeeklyShield(tracker.yesterdayStr).then((ok) => {
      if (ok) setCelebrationVariant('freeze');
    });
  }, [
    tracker.loading,
    tracker.streakStats.canUseShield,
    tracker.yesterdayStr,
    userSettings,
    autoFreezeAttemptedDate,
  ]);

  const handleToggleTaskComplete = useCallback(
    async (id: string) => {
      await tasksApi.toggleComplete(id);
    },
    [tasksApi],
  );

  const handleSetTaskStatus = useCallback(
    async (id: string, status: 'todo' | 'doing' | 'done') => {
      await tasksApi.setTaskStatus(id, status);
    },
    [tasksApi],
  );

  const handleReviewCard = useCallback(
    async (card: Flashcard, rating: ReviewRating, confidence: ConfidenceLevel) => {
      await learning.reviewCard(card, rating, confidence);
    },
    [learning],
  );

  const handleAddErrorLog = useCallback(
    async (input: { topic: string; what_happened: string; why: string; fix: string }) => {
      return await learning.addErrorLog(input);
    },
    [learning],
  );

  const handleSaveWeeklyReview = useCallback(
    async (content: string) => {
      await tracker.saveWeeklyReview(content);
    },
    [tracker],
  );

  const handleAfterWorkSession = useCallback((linkedTitle: string) => {
    setRecallPromptTask(linkedTitle);
  }, []);

  const focusEngine = useFocusEngine({
    userId,
    tasks: tasksApi.tasks,
    externalTrigger: focusTrigger,
    onSessionComplete: handleSessionComplete,
    onAfterWorkSession: handleAfterWorkSession,
  });

  const handleToggleSubtask = useCallback(
    async (task: Task, subtaskId: string) => {
      const nextSubs = (task.subtasks ?? []).map((s) =>
        s.id === subtaskId ? { ...s, done: !s.done } : s,
      );
      await tasksApi.updateTask(task.id, { subtasks: nextSubs });
    },
    [tasksApi],
  );

  const handleParkFocusThought = useCallback(
    async (thought: string, linkedTask: Task | null) => {
      if (linkedTask) {
        const existing = linkedTask.notes?.trim() ?? '';
        const nextNotes = existing ? `${existing}\n• ${thought}` : `• ${thought}`;
        await tasksApi.updateTask(linkedTask.id, { notes: nextNotes });
        showToast({
          message: `Parked note onto "${linkedTask.title}"`,
          variant: 'info',
        });
      } else {
        await learning.addLearningLog('Parked Focus Thought', thought);
        showToast({
          message: 'Thought parked in Learning Lab log',
          variant: 'info',
        });
      }
    },
    [tasksApi, learning, showToast],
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
          botProfile={userSettings.botProfile}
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
                lateNightWindowOpen={tracker.streakStats.lateNightWindowOpen}
                onStartFocus={(taskId, minutes) => {
                  setFocusTrigger({ key: Date.now(), minutes, taskId });
                  if (minutes === 10 && isLateNightStreakWindow() && !tracker.todayCheckin?.bad_day) {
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

              {/* Bento Grid: Streak + Merged Timer/Stopwatch */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-6 flex">
                  <div className="w-full flex">
                    <StreakCard
                      stats={tracker.streakStats}
                      soundMuted={soundMuted}
                      onToggleSound={() => {
                        const next = !soundMuted;
                        setSoundMuted(next);
                        setStreakSoundMuted(next);
                      }}
                      onChangeFreezeThreshold={(hrs) => {
                        setFreezeThresholdHours(hrs);
                        saveFreezeThresholdHours(hrs);
                      }}
                      onToggleDone={handleToggleTodayDone}
                      onStartLateNightRescue={() =>
                        setFocusTrigger({ key: Date.now(), minutes: 10, taskId: null })
                      }
                      onUseWeeklyShield={async () => {
                        const ok = await userSettings.activateWeeklyShield(tracker.yesterdayStr);
                        if (ok) setCelebrationVariant('freeze');
                      }}
                    />
                  </div>
                </div>

                <div className="lg:col-span-6 flex">
                  <div className="w-full flex">
                    <FocusTimerCard
                      tasks={tasksApi.tasks}
                      studyTotals={tracker.studyTotals}
                      engine={focusEngine}
                    />
                  </div>
                </div>
              </div>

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
              onSaveWeeklyReview={handleSaveWeeklyReview}
              studyStreak={tracker.streakStats}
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
        sessionId={coach.sessionId}
        messages={coach.messages}
        allMessages={coach.allMessages}
        threads={coach.threads}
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
        skills={learning.skills}
        decks={learning.decks}
        botContextPreview={getBotContextPreview(coach.mode)}
        onOpenSettings={() => {
          setCoachOpen(false);
          setSettingsOpen(true);
        }}
        onSendMessage={coach.sendMessage}
        onNewChat={coach.startNewChat}
        onSelectSession={coach.selectSession}
        onDeleteSession={coach.deleteSession}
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
          exportBackupJson(
            {
              tasks: tasksApi.tasks,
              checkins: tracker.checkins,
              focus_sessions: tracker.focusSessions,
              deadlines: tracker.deadlines,
              decks: learning.decks,
              cards: learning.cards,
              learning_log: learning.learningLogs,
              error_logs: learning.errorLogs,
              skill_mastery: learning.skills,
            },
            todayStr,
          );
        }}
      />

      <StreakCelebrationModal
        open={celebrationVariant !== null}
        variant={celebrationVariant ?? 'ignite'}
        stats={tracker.streakStats}
        onClose={() => setCelebrationVariant(null)}
      />

      <FocusFullscreenOverlay
        open={focusEngine.showFullscreen}
        timerState={focusEngine.timerState}
        timeText={focusEngine.timeText}
        secondsLeft={focusEngine.secondsLeft}
        elapsedMs={focusEngine.elapsedMs}
        stopwatchText={focusEngine.stopwatchText}
        todayFocusSeconds={tracker.studyTotals.todaySeconds}
        savingSw={focusEngine.savingSw}
        linkedTask={focusEngine.linkedTask}
        activeQuote={focusEngine.activeQuote}
        pipOpen={focusEngine.pipOpen}
        emergenciesRemaining={focusEngine.emergenciesRemaining}
        syncStatus={focusEngine.syncStatus}
        onPauseResume={focusEngine.toggleTimer}
        onStop={focusEngine.stopTimer}
        onEmergencyExit={() => {
          const ok = focusEngine.triggerEmergencyExit();
          if (ok) {
            showToast({
              message: 'Emergency exit logged. Take care — remaining today updated.',
              variant: 'info',
            });
          } else {
            showToast({
              message: 'No daily emergency exits remaining today (0/2).',
              variant: 'error',
            });
          }
        }}
        onSkipBreak={focusEngine.skipBreak}
        onAddOneMinuteBreak={focusEngine.addOneMinuteBreak}
        onSelectPhase={focusEngine.setPhase}
        onChangeLongBreakInterval={focusEngine.setLongBreakInterval}
        onToggleSound={() => focusEngine.setSoundEnabled(!focusEngine.timerState.soundEnabled)}
        onRecordDistraction={focusEngine.recordDistraction}
        onMinimize={focusEngine.minimizeFullscreen}
        onCycleQuote={focusEngine.cycleQuote}
        onTogglePip={() => void focusEngine.togglePip()}
        onSwStartPause={focusEngine.swStartPause}
        onSwLap={focusEngine.swLap}
        onSwReset={focusEngine.swReset}
        onSwLog={() => void focusEngine.logStopwatch()}
        onToggleSubtask={handleToggleSubtask}
        onCompleteLinkedTask={handleToggleTaskComplete}
        onParkThought={handleParkFocusThought}
      />

      <FocusStartConfirmModal
        pending={focusEngine.pendingStart}
        emergenciesRemaining={focusEngine.emergenciesRemaining}
        onConfirm={focusEngine.confirmPendingStart}
        onCancel={focusEngine.cancelPendingStart}
      />

      <FocusMiniPlayer
        visible={focusEngine.showMiniPlayer}
        timerState={focusEngine.timerState}
        timeText={focusEngine.timeText}
        stopwatchText={focusEngine.stopwatchText}
        secondsLeft={focusEngine.secondsLeft}
        elapsedMs={focusEngine.elapsedMs}
        linkedTask={focusEngine.linkedTask}
        pipOpen={focusEngine.pipOpen}
        onTogglePlayPause={
          focusEngine.timerState.activeTab === 'stopwatch'
            ? focusEngine.swStartPause
            : focusEngine.toggleTimer
        }
        onExpand={focusEngine.expandFullscreen}
        onTogglePip={() => void focusEngine.togglePip()}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
