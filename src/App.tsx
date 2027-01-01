import { useCallback, useState } from 'react';
import { FocusFullscreenOverlay } from './components/FocusFullscreenOverlay';
import { FocusMiniPlayer } from './components/FocusMiniPlayer';
import { FocusStartConfirmModal } from './components/FocusStartConfirmModal';
import { FocusTimerCard } from './components/FocusTimerCard';
import { HeroHeader, type AppTab } from './components/HeroHeader';
import { LearningLabSection } from './components/LearningLabSection';
import { LoginPage } from './components/LoginPage';
import { AppBootSkeleton } from './components/MotionPrimitives';
import { SettingsModal } from './components/SettingsModal';
import { TasksBoard } from './components/TasksBoard';
import { ToastContainer } from './components/ToastContainer';
import { WeeklyReviewSection } from './components/WeeklyReviewSection';
import { useAuth } from './hooks/useAuth';
import { useAmbientAudio } from './hooks/useAmbientAudio';
import { useFocusEngine } from './hooks/useFocusEngine';
import { useLearningLab } from './hooks/useLearningLab';
import { useTasks } from './hooks/useTasks';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useTracker } from './hooks/useTracker';
import { useUserSettings } from './hooks/useUserSettings';
import { formatLocalDate } from './lib/dates';
import { exportBackupJson, exportTasksCsv } from './lib/exportData';
import {
  loadDailyFocusTargetMinutes,
  saveDailyFocusTargetMinutes,
} from './lib/focusTarget';
import type { ConfidenceLevel, ReviewRating } from './lib/sm2';
import type { Flashcard, Task } from './types';

export default function App() {
  const { user, loading: authLoading, submitting, authError, signIn, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState<number>(() =>
    loadDailyFocusTargetMinutes(),
  );

  const userId = user?.id;
  const userSettings = useUserSettings(userId, showToast);
  const tasksApi = useTasks(userId, showToast);
  const tracker = useTracker(userId, showToast, tasksApi.tasks);
  const learning = useLearningLab(userId, showToast);

  const handleSessionComplete = useCallback(
    async (params: {
      minutes: number;
      durationSeconds: number;
      source: 'pomodoro' | 'stopwatch';
      taskId?: string | null;
    }) => {
      return await tracker.addFocusSession(params);
    },
    [tracker],
  );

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

  const handleSaveWeeklyReview = useCallback(
    async (content: string) => {
      await tracker.saveWeeklyReview(content);
    },
    [tracker],
  );

  const focusEngine = useFocusEngine({
    userId,
    tasks: tasksApi.tasks,
    onSessionComplete: handleSessionComplete,
  });

  const ambient = useAmbientAudio(
    focusEngine.timerState.timerRunning || focusEngine.timerState.swRunning,
  );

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
          identityStatement={userSettings.identityStatement}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenSettings={() => setSettingsOpen(true)}
          onSignOut={signOut}
          skills={learning.skills}
        />

        <main className="mt-5 space-y-8">
          {activeTab === 'today' && (
            <section className="space-y-6">
              {/* Focus Timer */}
              <FocusTimerCard
                tasks={tasksApi.tasks}
                engine={focusEngine}
                todayFocusSeconds={tracker.studyTotals.todaySeconds}
                dailyTargetMinutes={dailyTargetMinutes}
                onChangeDailyTargetMinutes={(mins) =>
                  setDailyTargetMinutes(saveDailyFocusTargetMinutes(mins))
                }
                ambient={ambient}
              />

              {/* Editable To-Do List */}
              <TasksBoard
                tasks={tasksApi.tasks}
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
              />
            </section>
          )}

          {activeTab === 'learning' && (
            <LearningLabSection
              decks={learning.decks}
              cards={learning.cards}
              dueCards={learning.dueCards}
              learningLogs={learning.learningLogs}
              skills={learning.skills}
              onCreateDeck={learning.createDeck}
              onCreateCard={learning.createCard}
              onDeleteCard={learning.deleteCard}
              onReviewCard={handleReviewCard}
              onAddLearningLog={learning.addLearningLog}
              onSetSkillLevel={learning.setSkillLevel}
            />
          )}

          {activeTab === 'review' && (
            <WeeklyReviewSection
              weeklyReview={tracker.weeklyReview}
              weekStartStr={tracker.weekStartStr}
              studyTotals={tracker.studyTotals}
              onSaveWeeklyReview={handleSaveWeeklyReview}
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
              Settings &amp; Backup
            </button>
          </div>
          <p className="mono-label text-[11px]">
            Cloudpath · Private Supabase Workspace with Row Level Security
          </p>
        </footer>
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        userEmail={user.email}
        settings={userSettings.settings}
        onSaveSettings={userSettings.saveSettings}
        onExportTasksCsv={() => exportTasksCsv(tasksApi.tasks, todayStr)}
        onExportJson={() => {
          exportBackupJson(
            {
              tasks: tasksApi.tasks,
              focus_sessions: tracker.focusSessions,
              decks: learning.decks,
              cards: learning.cards,
              learning_log: learning.learningLogs,
              skill_mastery: learning.skills,
            },
            todayStr,
          );
        }}
      />

      <FocusFullscreenOverlay
        open={focusEngine.showFullscreen}
        timerState={focusEngine.timerState}
        timeText={focusEngine.timeText}
        secondsLeft={focusEngine.secondsLeft}
        elapsedMs={focusEngine.elapsedMs}
        stopwatchText={focusEngine.stopwatchText}
        savingSw={focusEngine.savingSw}
        linkedTask={focusEngine.linkedTask}
        activeQuote={focusEngine.activeQuote}
        pipOpen={focusEngine.pipOpen}
        emergenciesRemaining={focusEngine.emergenciesRemaining}
        syncStatus={focusEngine.syncStatus}
        ambient={ambient}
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
