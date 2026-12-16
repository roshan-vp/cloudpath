import { useCallback, useState } from 'react';
import { ChecklistCard } from './components/ChecklistCard';
import { CoachDrawer } from './components/CoachDrawer';
import { DailyBriefingCard } from './components/DailyBriefingCard';
import { HabitsCard } from './components/HabitsCard';
import { HeroHeader, type AppTab } from './components/HeroHeader';
import { LearningLabSection } from './components/LearningLabSection';
import { LoginPage } from './components/LoginPage';
import { NotionTab } from './components/NotionTab';
import { PomodoroCard } from './components/PomodoroCard';
import { RoadmapSection } from './components/RoadmapSection';
import { SettingsModal } from './components/SettingsModal';
import { StopwatchCard } from './components/StopwatchCard';
import { StreakCard } from './components/StreakCard';
import { TasksBoard } from './components/TasksBoard';
import { ToastContainer } from './components/ToastContainer';
import { WeeklyReviewSection } from './components/WeeklyReviewSection';
import { XpDashboardCard } from './components/XpDashboardCard';
import { XpHistorySection } from './components/XpHistorySection';
import { useAuth } from './hooks/useAuth';
import { useCoach } from './hooks/useCoach';
import { useGamification } from './hooks/useGamification';
import { useLearningLab } from './hooks/useLearningLab';
import { useNotionTasks } from './hooks/useNotionTasks';
import { useTasks } from './hooks/useTasks';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useTracker } from './hooks/useTracker';
import { useUserSettings } from './hooks/useUserSettings';
import { buildBotContextSnapshot } from './lib/botContext';
import { addDaysStr, formatLocalDate } from './lib/dates';
import type { ConfidenceLevel, ReviewRating } from './lib/sm2';
import { exportBackupJson, exportTasksCsv } from './lib/exportData';
import type { CoachMode, Flashcard, NotionTask, ProposedAction } from './types';

export default function App() {
  const { user, loading: authLoading, submitting, authError, signIn, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [coachOpen, setCoachOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recallPromptTask, setRecallPromptTask] = useState<string | null>(null);
  const [quickRecallText, setQuickRecallText] = useState('');

  const userId = user?.id;
  const userSettings = useUserSettings(userId, showToast);
  const gamification = useGamification(userId, userSettings.xpConfig, showToast);
  const tasksApi = useTasks(userId, showToast);
  const tracker = useTracker(userId, showToast, userSettings.streakShieldsUsed);
  const learning = useLearningLab(userId, showToast);
  const notion = useNotionTasks();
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
    }) => {
      const saved = await tracker.addFocusSession(params);
      if (saved) {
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
    [tracker, gamification],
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

  const handleImportNotion = useCallback(
    async (item: NotionTask) => {
      const created = await tasksApi.createTask({
        title: item.title,
        due_date: item.dueDate,
        category: 'Notion',
        notes: item.url ? `Imported from Notion: ${item.url}` : 'Imported from Notion',
      });
      if (created) {
        showToast({ message: `Imported "${item.title}" to your tasks`, variant: 'success' });
      }
    },
    [tasksApi, showToast],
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
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)]">
        <span className="mono-label text-[var(--mut)]">Loading Cloudpath…</span>
      </div>
    );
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
          streakCurrent={tracker.streakStats.current}
          streakTotal={tracker.streakStats.total}
          todayPomos={tracker.studyTotals.todayPomodoroCount}
          todayStudySeconds={tracker.studyTotals.todaySeconds}
          roadmapPct={tracker.roadmapProgressPct}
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
          onAddDeadline={tracker.addDeadline}
          onDeleteDeadline={tracker.deleteDeadline}
          skills={learning.skills}
        />

        <main className="mt-4 space-y-8">
          {activeTab === 'today' && (
            <section className="space-y-4">
              <div className="text-center mb-2">
                <p className="mono-label text-[var(--mut)] mb-2">• Today</p>
                <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
                  Show up daily and never miss twice.{' '}
                  <span className="text-[var(--mut)]">Ten minutes still counts.</span>
                </h2>
              </div>

              <DailyBriefingCard
                briefing={coach.briefing}
                loading={coach.briefingLoading}
                error={coach.briefingError}
                onGenerate={coach.fetchOrGenerateBriefing}
              />

              {/* Bento Grid: Streak + Checklist + Pomodoro + Stopwatch */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-4 lg:row-span-2 flex">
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
                    <PomodoroCard
                      tasks={tasksApi.tasks}
                      studyTotals={tracker.studyTotals}
                      onSessionComplete={handleSessionComplete}
                      onAfterWorkSession={(title) => setRecallPromptTask(title)}
                    />
                  </div>
                </div>

                <div className="lg:col-span-8 flex">
                  <div className="w-full flex">
                    <StopwatchCard
                      tasks={tasksApi.tasks}
                      studyTotals={tracker.studyTotals}
                      onSaveSession={handleSessionComplete}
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
                onDeleteTask={tasksApi.deleteTask}
                onReorderTasks={tasksApi.reorderTasks}
              />

              {/* Gamification Dashboard Card */}
              <XpDashboardCard
                levelProgress={gamification.levelProgress}
                xpSummary={gamification.xpSummary}
                studyStreak={tracker.streakStats}
                habits={gamification.habits}
                habitStreaks={gamification.habitStreaks}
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
              teachSessions={learning.teachSessions}
              skills={learning.skills}
              onCreateDeck={learning.createDeck}
              onCreateCard={learning.createCard}
              onDeleteCard={learning.deleteCard}
              onReviewCard={handleReviewCard}
              onAddLearningLog={learning.addLearningLog}
              onAddErrorLog={handleAddErrorLog}
              onMarkErrorReviewed={learning.markErrorReviewed}
              onSaveTeachSession={learning.saveTeachSession}
              onGetSignedAudioUrl={learning.getTeachAudioSignedUrl}
              onSetSkillLevel={learning.setSkillLevel}
            />
          )}

          {activeTab === 'review' && (
            <WeeklyReviewSection
              weeklyReview={tracker.weeklyReview}
              weekStartStr={tracker.weekStartStr}
              studyTotals={tracker.studyTotals}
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

          {activeTab === 'notion' && (
            <NotionTab
              items={notion.items}
              loading={notion.loading}
              error={notion.error}
              hasLoaded={notion.hasLoaded}
              onRefresh={notion.refresh}
              onImport={handleImportNotion}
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

      {/* End-of-session Active Recall Prompt Modal */}
      {recallPromptTask !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div
            role="dialog"
            aria-label="Active recall check"
            className="w-full max-w-md rounded-[24px] bg-[var(--bg)] border border-[var(--line)] p-6 shadow-2xl space-y-3"
          >
            <span className="mono-label text-[#0a63e8]">End-of-Session Active Recall</span>
            <h3 className="font-semibold text-lg">Write what you remember</h3>
            <p className="text-xs text-[var(--mut)]">
              Topic: <b>{recallPromptTask}</b>. Don’t look at your notes—write 2–4 lines from
              memory.
            </p>
            <textarea
              rows={4}
              autoFocus
              value={quickRecallText}
              onChange={(e) => setQuickRecallText(e.target.value)}
              placeholder="What key commands, concepts, or fixes stick in your head?"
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
                  if (quickRecallText.trim()) {
                    await learning.addLearningLog(recallPromptTask, quickRecallText);
                  }
                  setRecallPromptTask(null);
                  setQuickRecallText('');
                }}
                className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold"
              >
                Save recall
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
