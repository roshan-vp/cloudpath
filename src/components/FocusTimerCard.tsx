import { useRef, useState } from 'react';
import {
  Lock,
  Maximize2,
  PictureInPicture2,
  Plus,
  Radio,
  Save,
  Shield,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatStudyDuration } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import { EFFORT_BUCKET_META } from '../lib/executionPlan';
import {
  DAILY_EMERGENCY_LIMIT,
  isBreakPhase,
  type TimerPhase,
  type TimerPreset,
} from '../lib/focusTimerState';
import { getPhaseLabel, type useFocusEngine } from '../hooks/useFocusEngine';
import { supportsAnyPip } from '../lib/pipMiniPlayer';
import type { Task } from '../types';
import { GlidingTabs, HoldToConfirmButton } from './MotionPrimitives';

export type { ExternalFocusTrigger } from '../hooks/useFocusEngine';

interface FocusTimerCardProps {
  tasks: Task[];
  studyTotals: StudyTotals;
  engine: ReturnType<typeof useFocusEngine>;
}

export function FocusTimerCard({ tasks, studyTotals, engine }: FocusTimerCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    timerState,
    elapsedMs,
    timeText,
    stopwatchText,
    savingSw,
    pipOpen,
    emergenciesRemaining,
    syncStatus,
    hardLocked,
    canPause,
    canStopOrReset,
    setActiveTab,
    setPreset,
    setCustomDurations,
    setPhase,
    setLockMode,
    setLongBreakInterval,
    setAutoStartBreaks,
    setAutoStartFocus,
    setSoundEnabled,
    setLinkedTaskId,
    setEffortBucket,
    requestStartTimer,
    requestStartStopwatch,
    stopTimer,
    skipBreak,
    addOneMinuteBreak,
    expandFullscreen,
    togglePip,
    swLap,
    swReset,
    logStopwatch,
  } = engine;

  const openTasks = tasks.filter((t) => t.status !== 'done');
  const elapsedSecs = Math.floor(elapsedMs / 1000);
  const isBreak = isBreakPhase(timerState.phase);
  const interval = Math.max(2, timerState.longBreakInterval || 4);
  const cyclesCompleted = timerState.sessionCounts.focus % interval;
  const untilLong = interval - cyclesCompleted;
  const endsAtStr =
    timerState.timerRunning && timerState.endAtMs > 0
      ? new Date(timerState.endAtMs).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })
      : '';

  return (
    <div
      ref={cardRef}
      className={`w-full rounded-[24px] p-6 flex flex-col justify-between transition-colors ${
        timerState.activeTab === 'timer'
          ? 'bg-[#d6ff4d] text-[#0b0d12]'
          : 'bg-[var(--blk)] text-white'
      }`}
    >
      <div>
        {/* Mode Tabs + Presets + Settings Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5">
            <GlidingTabs
              items={[
                { id: 'timer' as const, label: 'Timer' },
                { id: 'stopwatch' as const, label: 'Stopwatch' },
              ]}
              activeId={timerState.activeTab}
              onChange={(tab) => setActiveTab(tab)}
              ariaLabel="Focus timer modes"
              containerClassName={`inline-flex rounded-full p-0.5 border ${
                timerState.activeTab === 'timer'
                  ? 'border-[#0b0d12]/25 bg-black/10'
                  : 'border-white/20 bg-white/10'
              } ${hardLocked ? 'opacity-60 pointer-events-none' : ''}`}
              pillClassName={`rounded-full ${
                timerState.activeTab === 'timer' ? 'bg-[#0b0d12]' : 'bg-[#d6ff4d]'
              }`}
              getTabClassName={(active) =>
                `px-3 py-1 rounded-full mono-label text-xs transition-colors ${
                  active
                    ? timerState.activeTab === 'timer'
                      ? 'text-[#d6ff4d] font-semibold'
                      : 'text-[#0b0d12] font-semibold'
                    : timerState.activeTab === 'timer'
                      ? 'text-[#0b0d12]/75 hover:text-[#0b0d12]'
                      : 'text-white/80 hover:text-white'
                }`
              }
            />

            <span
              title={
                syncStatus === 'live'
                  ? 'Cross-device real-time sync active (Desktop ↔ Mobile)'
                  : syncStatus === 'setup_needed'
                    ? 'Run focus_timer_state migration in Supabase for cross-device sync'
                    : 'Local timer mode'
              }
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 mono-label text-[9px] ${
                timerState.activeTab === 'timer'
                  ? 'bg-black/10 text-[#0b0d12]/80'
                  : 'bg-white/10 text-white/75'
              }`}
            >
              <Radio
                className={`w-2.5 h-2.5 ${syncStatus === 'live' ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
                aria-hidden="true"
              />
              {syncStatus === 'live' ? 'Synced' : syncStatus === 'setup_needed' ? 'SQL?' : 'Local'}
            </span>
          </div>

          {timerState.activeTab === 'timer' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <GlidingTabs
                items={(['12/3', '25/5', '50/10', 'custom'] as TimerPreset[]).map((p) => ({
                  id: p,
                  label: p === 'custom' ? 'Custom' : p,
                }))}
                activeId={timerState.preset}
                onChange={(p) => {
                  setPreset(p);
                  if (p === 'custom') setSettingsOpen(true);
                }}
                ariaLabel="Timer duration preset"
                role="group"
                containerClassName={`inline-flex rounded-full p-0.5 border border-[#0b0d12]/30 bg-black/5 mono-label ${
                  hardLocked ? 'opacity-60 pointer-events-none' : ''
                }`}
                pillClassName="rounded-full bg-[#0b0d12]"
                getTabClassName={(active) =>
                  `px-2 py-1 rounded-full text-[10px] transition-colors ${
                    active ? 'text-[#d6ff4d] font-semibold' : 'text-[#0b0d12]/85 hover:text-[#0b0d12]'
                  }`
                }
              />

              <button
                type="button"
                disabled={hardLocked}
                onClick={() => setSettingsOpen((v) => !v)}
                aria-label="Pomodoro durations and automation settings"
                title="Customize durations, auto-start, and sound"
                className={`p-1.5 rounded-full border border-[#0b0d12]/25 transition ${
                  settingsOpen ? 'bg-[#0b0d12] text-[#d6ff4d]' : 'bg-black/5 text-[#0b0d12] hover:bg-black/10'
                } disabled:opacity-40`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Custom Durations & Automation Drawer */}
        {timerState.activeTab === 'timer' && settingsOpen && !hardLocked && (
          <div className="mb-3 rounded-2xl bg-[#0b0d12]/10 border border-[#0b0d12]/20 p-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-0.5">
                <span className="mono-label text-[9px] text-[#0b0d12]/75 block">Focus (m)</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={timerState.customDurations.workMinutes}
                  onChange={(e) => setCustomDurations({ workMinutes: Number(e.target.value) })}
                  className="w-full rounded-lg bg-white/75 border border-[#0b0d12]/20 px-2 py-1 text-xs font-mono font-semibold text-[#0b0d12]"
                />
              </label>
              <label className="space-y-0.5">
                <span className="mono-label text-[9px] text-[#0b0d12]/75 block">Short (m)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={timerState.customDurations.shortBreakMinutes}
                  onChange={(e) =>
                    setCustomDurations({ shortBreakMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-lg bg-white/75 border border-[#0b0d12]/20 px-2 py-1 text-xs font-mono font-semibold text-[#0b0d12]"
                />
              </label>
              <label className="space-y-0.5">
                <span className="mono-label text-[9px] text-[#0b0d12]/75 block">Long (m)</span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={timerState.customDurations.longBreakMinutes}
                  onChange={(e) =>
                    setCustomDurations({ longBreakMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-lg bg-white/75 border border-[#0b0d12]/20 px-2 py-1 text-xs font-mono font-semibold text-[#0b0d12]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#0b0d12]/15">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium">
                <input
                  type="checkbox"
                  checked={timerState.autoStartBreaks}
                  onChange={(e) => setAutoStartBreaks(e.target.checked)}
                  className="accent-[#0b0d12]"
                />
                Auto-start breaks
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium">
                <input
                  type="checkbox"
                  checked={timerState.autoStartFocus}
                  onChange={(e) => setAutoStartFocus(e.target.checked)}
                  className="accent-[#0b0d12]"
                />
                Auto-start focus
              </label>
              <button
                type="button"
                onClick={() => setSoundEnabled(!timerState.soundEnabled)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/10 text-[11px] font-medium"
              >
                {timerState.soundEnabled ? (
                  <Volume2 className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3 h-3" aria-hidden="true" />
                )}
                {timerState.soundEnabled ? 'Sound On' : 'Muted'}
              </button>
            </div>
          </div>
        )}

        {timerState.activeTab === 'timer' ? (
          <>
            {/* Phase Selector Pills + Cycle Counts */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
              <div className="inline-flex rounded-full p-0.5 bg-black/10 border border-[#0b0d12]/15">
                {(
                  [
                    ['work', 'Focus', timerState.sessionCounts.focus],
                    ['short_break', 'Short', timerState.sessionCounts.shortBreak],
                    ['long_break', 'Long', timerState.sessionCounts.longBreak],
                  ] as Array<[TimerPhase, string, number]>
                ).map(([phaseId, label, count]) => {
                  const active = timerState.phase === phaseId;
                  return (
                    <button
                      key={phaseId}
                      type="button"
                      disabled={hardLocked}
                      onClick={() => setPhase(phaseId)}
                      className={`px-2 py-0.5 rounded-full mono-label text-[10px] inline-flex items-center gap-1 transition ${
                        active
                          ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                          : 'text-[#0b0d12]/75 hover:text-[#0b0d12] disabled:opacity-50'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>

              <label className="inline-flex items-center gap-1 mono-label text-[10px] text-[#0b0d12]/75">
                <span>Long every</span>
                <select
                  aria-label="Sessions before long break"
                  disabled={hardLocked}
                  value={interval}
                  onChange={(e) => setLongBreakInterval(Number(e.target.value))}
                  className="bg-black/10 rounded-full px-1.5 py-0.5 font-semibold text-[#0b0d12] border border-[#0b0d12]/20"
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}x
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-1">
                  {timeText}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="mono-label text-[#0b0d12]/80">
                    {getPhaseLabel('timer', timerState.phase)}
                    {endsAtStr ? ` · Ends ${endsAtStr}` : ` · ${untilLong} until long`}
                  </span>
                  <span
                    className="inline-flex items-center gap-1"
                    aria-label={`Cycle ${cyclesCompleted} of ${interval}`}
                  >
                    {Array.from({ length: interval }, (_, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-2 rounded-full ${
                          idx < cyclesCompleted
                            ? 'bg-[#0b0d12]'
                            : 'border border-[#0b0d12]/45 bg-transparent'
                        }`}
                      />
                    ))}
                  </span>
                </div>
              </div>

              {/* Standard vs Hard Mode Switch */}
              <div
                role="group"
                aria-label="Timer lock mode"
                className="inline-flex rounded-full p-0.5 border border-[#0b0d12]/25 bg-black/10 mono-label shrink-0"
              >
                <button
                  type="button"
                  disabled={hardLocked}
                  onClick={() => setLockMode('standard')}
                  title="Standard mode: pause, stop, or switch to mini player anytime"
                  className={`px-2 py-1 rounded-full text-[10px] inline-flex items-center gap-1 transition ${
                    timerState.lockMode === 'standard'
                      ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                      : 'text-[#0b0d12]/75 hover:text-[#0b0d12] disabled:opacity-40'
                  }`}
                >
                  <Shield className="w-2.5 h-2.5" aria-hidden="true" />
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => setLockMode('hard')}
                  title="Hard mode: no exit during Focus; unlocks during Break"
                  className={`px-2 py-1 rounded-full text-[10px] inline-flex items-center gap-1 transition ${
                    timerState.lockMode === 'hard'
                      ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                      : 'text-[#0b0d12]/75 hover:text-[#0b0d12]'
                  }`}
                >
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  Hard
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-1">
              {stopwatchText}
            </div>
            <span className="mono-label block mt-1.5 text-white/80">
              Flowtime · Combined today: {formatStudyDuration(studyTotals.todaySeconds)}
            </span>
          </>
        )}

        <div className="mt-3 space-y-2">
          <label htmlFor="focus-linked-task" className="sr-only">
            Link focus session to task
          </label>
          <select
            id="focus-linked-task"
            value={timerState.linkedTaskId}
            onChange={(e) => setLinkedTaskId(e.target.value)}
            className={`w-full rounded-xl px-3 py-2 text-xs font-medium border ${
              timerState.activeTab === 'timer'
                ? 'bg-black/10 border-black/20 text-[#0b0d12]'
                : 'bg-white/10 border-white/20 text-white'
            }`}
          >
            <option value="" className="text-black">
              Link to task (optional)…
            </option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id} className="text-black">
                {t.title.slice(0, 50)}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1" role="group" aria-label="70-20-10 effort split">
            {EFFORT_BUCKET_META.map((b) => {
              const active = timerState.effortBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setEffortBucket(b.id)}
                  title={b.hint}
                  className={`px-2.5 py-1 rounded-full mono-label text-[10px] border transition ${
                    active
                      ? timerState.activeTab === 'timer'
                        ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12] font-semibold'
                        : 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d] font-semibold'
                      : timerState.activeTab === 'timer'
                        ? 'border-black/25 text-[#0b0d12]/75 hover:border-black/50'
                        : 'border-white/25 text-white/75 hover:border-white/50'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        {timerState.activeTab === 'timer' ? (
          hardLocked ? (
            <div className="mt-3 rounded-2xl bg-[#0b0d12]/10 border border-[#0b0d12]/20 px-3 py-2.5 flex items-center gap-2 text-xs text-[#0b0d12]/85">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-medium">
                Hard Mode active · Emergency exits left today: {emergenciesRemaining}/
                {DAILY_EMERGENCY_LIMIT}.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 mt-3">
              {canPause && (
                <button
                  type="button"
                  onClick={requestStartTimer}
                  className="flex-1 py-2.5 px-4 rounded-full bg-[#0b0d12] text-white mono-label font-medium hover:opacity-90 transition"
                >
                  {timerState.timerRunning ? 'Pause' : 'Start'}
                </button>
              )}
              {timerState.timerRunning && (
                <button
                  type="button"
                  onClick={expandFullscreen}
                  title="Expand to full-screen focus wheel"
                  aria-label="Expand to full-screen focus wheel"
                  className="py-2.5 px-3 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center justify-center transition"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {supportsAnyPip() && (
                <button
                  type="button"
                  onClick={() => void togglePip()}
                  title="Pop out floating mini player across tabs"
                  aria-label="Pop out floating mini player"
                  className={`py-2.5 px-3 rounded-full border border-[#0b0d12] mono-label font-medium inline-flex items-center justify-center transition ${
                    pipOpen ? 'bg-[#0b0d12] text-[#d6ff4d]' : 'hover:bg-black/5'
                  }`}
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {isBreak && (
                <>
                  <button
                    type="button"
                    onClick={addOneMinuteBreak}
                    title="Add 1 minute to break"
                    className="py-2.5 px-3 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center gap-1 transition"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    1m
                  </button>
                  <button
                    type="button"
                    onClick={skipBreak}
                    title="Skip break"
                    className="py-2.5 px-3 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center gap-1 transition"
                  >
                    <SkipForward className="w-3 h-3" aria-hidden="true" />
                    Skip
                  </button>
                </>
              )}
              {canStopOrReset &&
                (isBreak || timerState.timerRunning ? (
                  <button
                    type="button"
                    onClick={stopTimer}
                    className="flex-1 py-2.5 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    {isBreak ? 'End' : 'Give up'}
                  </button>
                ) : (
                  <HoldToConfirmButton
                    onConfirm={stopTimer}
                    holdMs={650}
                    holdLabel="Hold to reset…"
                    title="Press and hold to reset timer"
                    fillClassName="bg-[#0b0d12]/20"
                    className="flex-1 py-2.5 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 transition"
                  >
                    Reset
                  </HoldToConfirmButton>
                ))}
            </div>
          )
        ) : (
          <>
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={requestStartStopwatch}
                className="flex-1 py-2.5 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 transition"
              >
                {timerState.swRunning ? 'Pause' : 'Start'}
              </button>
              {timerState.swRunning && (
                <button
                  type="button"
                  onClick={expandFullscreen}
                  title="Expand to full-screen chronograph wheel"
                  aria-label="Expand to full-screen chronograph wheel"
                  className="py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 inline-flex items-center justify-center transition"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {supportsAnyPip() && (
                <button
                  type="button"
                  onClick={() => void togglePip()}
                  title="Pop out floating mini player across tabs"
                  aria-label="Pop out floating mini player"
                  className={`py-2.5 px-3 rounded-full border border-white/30 mono-label inline-flex items-center justify-center transition ${
                    pipOpen ? 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d]' : 'hover:bg-white/10'
                  }`}
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={swLap}
                className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Lap
              </button>
              <HoldToConfirmButton
                onConfirm={swReset}
                holdMs={650}
                holdLabel="Hold…"
                title="Press and hold to reset stopwatch"
                fillClassName="bg-white/25"
                className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Reset
              </HoldToConfirmButton>
            </div>

            {elapsedSecs >= 10 && (
              <button
                type="button"
                disabled={savingSw}
                onClick={() => void logStopwatch()}
                className="mt-2.5 w-full py-2 px-3 rounded-full bg-white/15 hover:bg-white/25 mono-label text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-3.5 h-3.5 text-[#d6ff4d]" />
                {savingSw ? 'Logging…' : 'Log to combined study hours'}
              </button>
            )}

            {timerState.swLaps.length > 0 && (
              <ol className="mt-3 max-h-24 overflow-y-auto text-xs font-mono tabular-nums text-white/85 space-y-0.5">
                {timerState.swLaps.map((lap, idx) => (
                  <li key={`${lap}-${idx}`}>
                    Lap {timerState.swLaps.length - idx} · {lap}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>

      {/* Combined Pomodoro + Stopwatch Study Time Breakdown */}
      <div
        className={`mt-4 pt-3 border-t grid grid-cols-4 gap-1.5 text-center ${
          timerState.activeTab === 'timer' ? 'border-black/15' : 'border-white/15'
        }`}
      >
        {[
          ['Today', studyTotals.todaySeconds],
          ['Week', studyTotals.weekSeconds],
          ['Month', studyTotals.monthSeconds],
          ['Total', studyTotals.allTimeSeconds],
        ].map(([label, secs]) => (
          <div
            key={label as string}
            className={`rounded-xl px-1.5 py-1.5 ${
              timerState.activeTab === 'timer' ? 'bg-black/10' : 'bg-white/10'
            }`}
          >
            <span
              className={`mono-label text-[10px] block ${
                timerState.activeTab === 'timer' ? 'text-[#0b0d12]/80' : 'text-white/80'
              }`}
            >
              {label}
            </span>
            <b className="text-xs font-semibold tabular-nums">
              {formatStudyDuration(secs as number)}
            </b>
          </div>
        ))}
      </div>
    </div>
  );
}
