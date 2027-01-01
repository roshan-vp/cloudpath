import { useRef, useState } from 'react';
import {
  AudioLines,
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
import { AMBIENT_PRESETS } from '../lib/ambientAudio';
import { formatStudyDuration } from '../lib/dates';
import { DAILY_TARGET_PRESETS } from '../lib/focusTarget';
import {
  DAILY_EMERGENCY_LIMIT,
  isBreakPhase,
  type TimerPhase,
  type TimerPreset,
} from '../lib/focusTimerState';
import type { useAmbientAudio } from '../hooks/useAmbientAudio';
import { getPhaseLabel, type useFocusEngine } from '../hooks/useFocusEngine';
import { supportsAnyPip } from '../lib/pipMiniPlayer';
import type { Task } from '../types';
import { GlidingTabs, HoldToConfirmButton } from './MotionPrimitives';

export type { ExternalFocusTrigger } from '../hooks/useFocusEngine';

interface FocusTimerCardProps {
  tasks: Task[];
  engine: ReturnType<typeof useFocusEngine>;
  todayFocusSeconds?: number;
  dailyTargetMinutes?: number;
  onChangeDailyTargetMinutes?: (minutes: number) => void;
  ambient?: ReturnType<typeof useAmbientAudio>;
}

export function FocusTimerCard({
  tasks,
  engine,
  todayFocusSeconds = 0,
  dailyTargetMinutes = 120,
  onChangeDailyTargetMinutes,
  ambient,
}: FocusTimerCardProps) {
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

  const targetSeconds = Math.max(15 * 60, dailyTargetMinutes * 60);
  const targetPct = Math.min(100, Math.round((todayFocusSeconds / targetSeconds) * 100));

  return (
    <div
      ref={cardRef}
      className={`w-full rounded-[24px] p-6 flex flex-col justify-between gap-5 transition-colors ${
        timerState.activeTab === 'timer'
          ? 'bg-[#d6ff4d] text-[#0b0d12]'
          : 'bg-[var(--blk)] text-white'
      }`}
    >
      <div className="space-y-4">
        {/* Top Bar: Mode Tabs + Presets + Settings Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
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
                title="Customize durations, phase, auto-start, and sound"
                className={`p-1.5 rounded-full border border-[#0b0d12]/25 transition ${
                  settingsOpen ? 'bg-[#0b0d12] text-[#d6ff4d]' : 'bg-black/5 text-[#0b0d12] hover:bg-black/10'
                } disabled:opacity-40`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Durations, Phase & Automation Drawer */}
        {timerState.activeTab === 'timer' && settingsOpen && !hardLocked && (
          <div className="rounded-2xl bg-[#0b0d12]/10 border border-[#0b0d12]/20 p-3 space-y-2.5 text-xs">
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#0b0d12]/15">
              <div className="inline-flex rounded-full p-0.5 bg-black/10 border border-[#0b0d12]/15">
                {(
                  [
                    ['work', 'Focus'],
                    ['short_break', 'Short'],
                    ['long_break', 'Long'],
                  ] as Array<[TimerPhase, string]>
                ).map(([phaseId, label]) => (
                  <button
                    key={phaseId}
                    type="button"
                    onClick={() => setPhase(phaseId)}
                    className={`px-2 py-0.5 rounded-full mono-label text-[10px] transition ${
                      timerState.phase === phaseId
                        ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                        : 'text-[#0b0d12]/75 hover:text-[#0b0d12]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1 mono-label text-[10px] text-[#0b0d12]/80">
                <span>Long every</span>
                <select
                  aria-label="Sessions before long break"
                  value={interval}
                  onChange={(e) => setLongBreakInterval(Number(e.target.value))}
                  className="bg-white/70 rounded-full px-1.5 py-0.5 font-semibold text-[#0b0d12] border border-[#0b0d12]/20"
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}x
                    </option>
                  ))}
                </select>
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

            {onChangeDailyTargetMinutes && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#0b0d12]/15">
                <span className="mono-label text-[9px] text-[#0b0d12]/75">Daily target</span>
                <div className="flex items-center gap-1">
                  {DAILY_TARGET_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeDailyTargetMinutes(m)}
                      className={`px-2 py-0.5 rounded-full mono-label text-[10px] transition ${
                        dailyTargetMinutes === m
                          ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                          : 'bg-black/10 text-[#0b0d12]/80 hover:bg-black/15'
                      }`}
                    >
                      {formatStudyDuration(m * 60)}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={15}
                    max={720}
                    step={15}
                    aria-label="Custom daily target minutes"
                    value={dailyTargetMinutes}
                    onChange={(e) => onChangeDailyTargetMinutes(Number(e.target.value))}
                    className="w-14 rounded-lg bg-white/75 border border-[#0b0d12]/20 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-[#0b0d12]"
                  />
                </div>
              </div>
            )}

            {ambient && (
              <div className="space-y-1.5 pt-1.5 border-t border-[#0b0d12]/15">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="mono-label text-[9px] text-[#0b0d12]/75 inline-flex items-center gap-1">
                    <AudioLines className="w-3 h-3" aria-hidden="true" />
                    Ambient soundscape
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {AMBIENT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.desc}
                        onClick={() => ambient.setMode(preset.id)}
                        className={`px-2 py-0.5 rounded-full mono-label text-[10px] transition ${
                          ambient.mode === preset.id
                            ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                            : 'bg-black/10 text-[#0b0d12]/80 hover:bg-black/15'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                {ambient.mode !== 'off' && (
                  <div className="flex items-center gap-2">
                    <span className="mono-label text-[9px] text-[#0b0d12]/70">Vol</span>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      aria-label="Ambient soundscape volume"
                      value={ambient.volume}
                      onChange={(e) => ambient.setVolume(Number(e.target.value))}
                      className="flex-1 accent-[#0b0d12] h-1.5 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Primary Clock Display */}
        {timerState.activeTab === 'timer' ? (
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-medium text-6xl sm:text-7xl tracking-[-0.05em] leading-none tabular-nums">
                {timeText}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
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
        ) : (
          <div>
            <div className="font-medium text-6xl sm:text-7xl tracking-[-0.05em] leading-none tabular-nums">
              {stopwatchText}
            </div>
            <span className="mono-label block mt-2.5 text-white/75">
              Flowtime Chronograph
            </span>
          </div>
        )}

        {/* Quiet 1-line Daily Focus Target */}
        <div className="space-y-1">
          <div
            className={`flex items-center justify-between text-[11px] font-mono ${
              timerState.activeTab === 'timer' ? 'text-[#0b0d12]/80' : 'text-white/75'
            }`}
          >
            <span>
              Today: <b>{formatStudyDuration(todayFocusSeconds)}</b> /{' '}
              {formatStudyDuration(targetSeconds)}
            </span>
            <span className="font-semibold tabular-nums">
              {targetPct}%{targetPct >= 100 ? ' ✓' : ''}
            </span>
          </div>
          <div
            className={`h-1.5 rounded-full overflow-hidden ${
              timerState.activeTab === 'timer' ? 'bg-black/15' : 'bg-white/15'
            }`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                timerState.activeTab === 'timer' ? 'bg-[#0b0d12]' : 'bg-[#d6ff4d]'
              }`}
              style={{ width: `${Math.max(todayFocusSeconds > 0 ? 3 : 0, targetPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Controls: Task Link + Start/Reset Actions */}
      <div className="space-y-3">
        <div>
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
        </div>

        {timerState.activeTab === 'timer' ? (
          hardLocked ? (
            <div className="rounded-2xl bg-[#0b0d12]/10 border border-[#0b0d12]/20 px-3 py-2.5 flex items-center gap-2 text-xs text-[#0b0d12]/85">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-medium">
                Hard Mode active · Emergency exits left today: {emergenciesRemaining}/
                {DAILY_EMERGENCY_LIMIT}.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {canPause && (
                <button
                  type="button"
                  onClick={requestStartTimer}
                  className="flex-1 py-3 px-4 rounded-full bg-[#0b0d12] text-white mono-label font-medium hover:opacity-90 transition"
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
                  className="py-3 px-3.5 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center justify-center transition"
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
                  className={`py-3 px-3.5 rounded-full border border-[#0b0d12] mono-label font-medium inline-flex items-center justify-center transition ${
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
                    className="py-3 px-3 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center gap-1 transition"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    1m
                  </button>
                  <button
                    type="button"
                    onClick={skipBreak}
                    title="Skip break"
                    className="py-3 px-3 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center gap-1 transition"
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
                    className="flex-1 py-3 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 inline-flex items-center justify-center gap-1.5 transition"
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
                    className="flex-1 py-3 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 transition"
                  >
                    Reset
                  </HoldToConfirmButton>
                ))}
            </div>
          )
        ) : (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={requestStartStopwatch}
                className="flex-1 py-3 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 transition"
              >
                {timerState.swRunning ? 'Pause' : 'Start'}
              </button>
              {timerState.swRunning && (
                <button
                  type="button"
                  onClick={expandFullscreen}
                  title="Expand to full-screen chronograph wheel"
                  aria-label="Expand to full-screen chronograph wheel"
                  className="py-3 px-3.5 rounded-full border border-white/30 mono-label hover:bg-white/10 inline-flex items-center justify-center transition"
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
                  className={`py-3 px-3.5 rounded-full border border-white/30 mono-label inline-flex items-center justify-center transition ${
                    pipOpen ? 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d]' : 'hover:bg-white/10'
                  }`}
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={swLap}
                className="flex-1 py-3 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Lap
              </button>
              <HoldToConfirmButton
                onConfirm={swReset}
                holdMs={650}
                holdLabel="Hold…"
                title="Press and hold to reset stopwatch"
                fillClassName="bg-white/25"
                className="flex-1 py-3 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Reset
              </HoldToConfirmButton>
            </div>

            {elapsedSecs >= 10 && (
              <button
                type="button"
                disabled={savingSw}
                onClick={() => void logStopwatch()}
                className="w-full py-2.5 px-3 rounded-full bg-white/15 hover:bg-white/25 mono-label text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-3.5 h-3.5 text-[#d6ff4d]" />
                {savingSw ? 'Logging…' : 'Log to study hours'}
              </button>
            )}

            {timerState.swLaps.length > 0 && (
              <ol className="max-h-24 overflow-y-auto text-xs font-mono tabular-nums text-white/85 space-y-0.5">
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
    </div>
  );
}
