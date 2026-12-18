import { useEffect, useRef, useState } from 'react';
import { Save } from 'lucide-react';
import { formatStudyDuration, pad2 } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import {
  EFFORT_BUCKET_META,
  inferEffortBucketFromCategory,
  type EffortBucket,
} from '../lib/executionPlan';
import type { Task } from '../types';
import { GlidingTabs, HoldToConfirmButton } from './MotionPrimitives';

export interface ExternalFocusTrigger {
  key: number;
  minutes: 10 | 25 | 50;
  taskId: string | null;
}

interface FocusTimerCardProps {
  tasks: Task[];
  studyTotals: StudyTotals;
  externalTrigger?: ExternalFocusTrigger | null;
  onSessionComplete: (params: {
    minutes: number;
    durationSeconds: number;
    source: 'pomodoro' | 'stopwatch';
    taskId?: string | null;
    effortBucket?: EffortBucket;
  }) => Promise<unknown>;
  onAfterWorkSession?: (taskTitle: string) => void;
}

type TimerPreset = '10m' | '25/5' | '50/10';

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.14;
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
  } catch {
    // ignore audio block
  }
}

function formatStopwatch(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const secs = Math.floor(tenths / 10) % 60;
  const mins = Math.floor(tenths / 600) % 60;
  const hrs = Math.floor(tenths / 36000);
  return `${hrs > 0 ? `${hrs}:` : ''}${pad2(mins)}:${pad2(secs)}.${tenths % 10}`;
}

export function FocusTimerCard({
  tasks,
  studyTotals,
  externalTrigger,
  onSessionComplete,
  onAfterWorkSession,
}: FocusTimerCardProps) {
  const [activeTab, setActiveTab] = useState<'timer' | 'stopwatch'>('timer');
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [effortBucket, setEffortBucket] = useState<EffortBucket>('building');
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Timer state
  const [preset, setPreset] = useState<TimerPreset>('25/5');
  const [mode, setMode] = useState<'work' | 'break'>('work');
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const endAtRef = useRef<number>(0);

  // Stopwatch state
  const [swRunning, setSwRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<string[]>([]);
  const [savingSw, setSavingSw] = useState(false);
  const baseMsRef = useRef(0);
  const startAtRef = useRef(0);

  const workSeconds = preset === '10m' ? 10 * 60 : preset === '25/5' ? 25 * 60 : 50 * 60;
  const breakSeconds = preset === '10m' ? 2 * 60 : preset === '25/5' ? 5 * 60 : 10 * 60;

  // Handle "Do this now" external Start 25m / 10-min fallback triggers
  useEffect(() => {
    if (!externalTrigger) return;
    const nextPreset: TimerPreset =
      externalTrigger.minutes === 10 ? '10m' : externalTrigger.minutes === 50 ? '50/10' : '25/5';
    const nextSecs = externalTrigger.minutes * 60;

    setActiveTab('timer');
    setPreset(nextPreset);
    setMode('work');
    if (externalTrigger.taskId) {
      setLinkedTaskId(externalTrigger.taskId);
    }
    setSecondsLeft(nextSecs);
    endAtRef.current = Date.now() + nextSecs * 1000;
    setTimerRunning(true);

    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [externalTrigger]);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning) {
      document.title = 'Cloudpath · Personal Cloud Career System';
      return;
    }

    const intervalId = window.setInterval(() => {
      const rem = (endAtRef.current - Date.now()) / 1000;
      if (rem <= 0) {
        window.clearInterval(intervalId);
        setTimerRunning(false);
        playChime();

        if (mode === 'work') {
          const mins = Math.round(workSeconds / 60);
          onSessionComplete({
            minutes: mins,
            durationSeconds: workSeconds,
            source: 'pomodoro',
            taskId: linkedTaskId || null,
            effortBucket,
          });
          const linkedTitle = tasks.find((t) => t.id === linkedTaskId)?.title ?? 'Study session';
          onAfterWorkSession?.(linkedTitle);
          setMode('break');
          setSecondsLeft(breakSeconds);
        } else {
          setMode('work');
          setSecondsLeft(workSeconds);
        }
      } else {
        setSecondsLeft(rem);
        const s = Math.max(0, Math.ceil(rem));
        const clock = `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
        document.title = `${clock} · ${mode === 'work' ? 'Focus' : 'Break'} · Cloudpath`;
      }
    }, 250);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    timerRunning,
    mode,
    workSeconds,
    breakSeconds,
    linkedTaskId,
    tasks,
    onSessionComplete,
    onAfterWorkSession,
  ]);

  // Stopwatch tick
  useEffect(() => {
    if (!swRunning) return;
    const id = window.setInterval(() => {
      setElapsedMs(baseMsRef.current + (Date.now() - startAtRef.current));
    }, 100);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const handleTimerToggle = () => {
    if (timerRunning) {
      setSecondsLeft(Math.max(0, (endAtRef.current - Date.now()) / 1000));
      setTimerRunning(false);
    } else {
      endAtRef.current = Date.now() + secondsLeft * 1000;
      setTimerRunning(true);
    }
  };

  const handleTimerReset = () => {
    setTimerRunning(false);
    setMode('work');
    setSecondsLeft(workSeconds);
  };

  const handlePreset = (next: TimerPreset) => {
    setTimerRunning(false);
    setPreset(next);
    setMode('work');
    setSecondsLeft(next === '10m' ? 10 * 60 : next === '25/5' ? 25 * 60 : 50 * 60);
  };

  const handleSwStartPause = () => {
    if (swRunning) {
      const current = baseMsRef.current + (Date.now() - startAtRef.current);
      baseMsRef.current = current;
      setElapsedMs(current);
      setSwRunning(false);
    } else {
      startAtRef.current = Date.now();
      setSwRunning(true);
    }
  };

  const handleSwLap = () => {
    if (!swRunning) return;
    const current = baseMsRef.current + (Date.now() - startAtRef.current);
    setLaps((prev) => [formatStopwatch(current), ...prev]);
  };

  const handleSwReset = () => {
    setSwRunning(false);
    baseMsRef.current = 0;
    setElapsedMs(0);
    setLaps([]);
  };

  const handleLogStopwatch = async () => {
    const current = swRunning
      ? baseMsRef.current + (Date.now() - startAtRef.current)
      : elapsedMs;
    const secs = Math.floor(current / 1000);
    if (secs < 10) return;

    setSavingSw(true);
    await onSessionComplete({
      minutes: Math.max(1, Math.round(secs / 60)),
      durationSeconds: secs,
      source: 'stopwatch',
      taskId: linkedTaskId || null,
      effortBucket,
    });
    setSavingSw(false);
    handleSwReset();
  };

  const displaySecs = Math.max(0, Math.ceil(secondsLeft));
  const timeText = `${pad2(Math.floor(displaySecs / 60))}:${pad2(displaySecs % 60)}`;
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const elapsedSecs = Math.floor(elapsedMs / 1000);

  return (
    <div
      ref={cardRef}
      className={`w-full rounded-[24px] p-6 flex flex-col justify-between transition-colors ${
        activeTab === 'timer' ? 'bg-[#d6ff4d] text-[#0b0d12]' : 'bg-[var(--blk)] text-white'
      }`}
    >
      <div>
        {/* Mode Tabs + Presets with Tap Pill Glide */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <GlidingTabs
            items={[
              { id: 'timer' as const, label: 'Timer' },
              { id: 'stopwatch' as const, label: 'Stopwatch' },
            ]}
            activeId={activeTab}
            onChange={(tab) => setActiveTab(tab)}
            ariaLabel="Focus timer modes"
            containerClassName={`inline-flex rounded-full p-0.5 border ${
              activeTab === 'timer'
                ? 'border-[#0b0d12]/25 bg-black/10'
                : 'border-white/20 bg-white/10'
            }`}
            pillClassName={`rounded-full ${
              activeTab === 'timer' ? 'bg-[#0b0d12]' : 'bg-[#d6ff4d]'
            }`}
            getTabClassName={(active) =>
              `px-3 py-1 rounded-full mono-label text-xs transition-colors ${
                active
                  ? activeTab === 'timer'
                    ? 'text-[#d6ff4d] font-semibold'
                    : 'text-[#0b0d12] font-semibold'
                  : activeTab === 'timer'
                    ? 'text-[#0b0d12]/75 hover:text-[#0b0d12]'
                    : 'text-white/80 hover:text-white'
              }`
            }
          />

          {activeTab === 'timer' && (
            <GlidingTabs
              items={(['10m', '25/5', '50/10'] as TimerPreset[]).map((p) => ({
                id: p,
                label: p,
              }))}
              activeId={preset}
              onChange={(p) => handlePreset(p)}
              ariaLabel="Timer duration preset"
              role="group"
              containerClassName="inline-flex rounded-full p-0.5 border border-[#0b0d12]/30 bg-black/5 mono-label"
              pillClassName="rounded-full bg-[#0b0d12]"
              getTabClassName={(active) =>
                `px-2.5 py-1 rounded-full text-[11px] transition-colors ${
                  active ? 'text-[#d6ff4d] font-semibold' : 'text-[#0b0d12]/85 hover:text-[#0b0d12]'
                }`
              }
            />
          )}
        </div>

        {activeTab === 'timer' ? (
          <>
            <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-1">
              {timeText}
            </div>
            <span className="mono-label block mt-1.5 text-[#0b0d12]/80">
              {mode === 'work' ? 'Focus' : 'Break'} · {studyTotals.todayPomodoroCount} session
              {studyTotals.todayPomodoroCount === 1 ? '' : 's'} today
            </span>
          </>
        ) : (
          <>
            <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-1">
              {formatStopwatch(elapsedMs)}
            </div>
            <span className="mono-label block mt-1.5 text-white/80">
              Combined today: {formatStudyDuration(studyTotals.todaySeconds)}
            </span>
          </>
        )}

        <div className="mt-3 space-y-2">
          <label htmlFor="focus-linked-task" className="sr-only">
            Link focus session to task
          </label>
          <select
            id="focus-linked-task"
            value={linkedTaskId}
            onChange={(e) => {
              const nextId = e.target.value;
              setLinkedTaskId(nextId);
              const t = tasks.find((row) => row.id === nextId);
              if (t) setEffortBucket(inferEffortBucketFromCategory(t.category));
            }}
            className={`w-full rounded-xl px-3 py-2 text-xs font-medium border ${
              activeTab === 'timer'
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
              const active = effortBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setEffortBucket(b.id)}
                  title={b.hint}
                  className={`px-2.5 py-1 rounded-full mono-label text-[10px] border transition ${
                    active
                      ? activeTab === 'timer'
                        ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12] font-semibold'
                        : 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d] font-semibold'
                      : activeTab === 'timer'
                        ? 'border-black/20 text-[#0b0d12]/75 hover:bg-black/10'
                        : 'border-white/20 text-white/75 hover:bg-white/10'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === 'timer' ? (
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={handleTimerToggle}
              className="flex-1 py-2.5 px-4 rounded-full bg-[#0b0d12] text-white mono-label font-medium hover:opacity-90 transition"
            >
              {timerRunning ? 'Pause' : 'Start'}
            </button>
            <HoldToConfirmButton
              onConfirm={handleTimerReset}
              holdMs={650}
              holdLabel="Hold to reset…"
              title="Press and hold to reset timer"
              fillClassName="bg-[#0b0d12]/20"
              className="flex-1 py-2.5 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 transition"
            >
              Reset
            </HoldToConfirmButton>
          </div>
        ) : (
          <>
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={handleSwStartPause}
                className="flex-1 py-2.5 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 transition"
              >
                {swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={handleSwLap}
                className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
              >
                Lap
              </button>
              <HoldToConfirmButton
                onConfirm={handleSwReset}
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
                onClick={handleLogStopwatch}
                className="mt-2.5 w-full py-2 px-3 rounded-full bg-white/15 hover:bg-white/25 mono-label text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-3.5 h-3.5 text-[#d6ff4d]" />
                {savingSw ? 'Logging…' : 'Log to combined study hours'}
              </button>
            )}

            {laps.length > 0 && (
              <ol className="mt-3 max-h-24 overflow-y-auto text-xs font-mono tabular-nums text-white/85 space-y-0.5">
                {laps.map((lap, idx) => (
                  <li key={`${lap}-${idx}`}>
                    Lap {laps.length - idx} · {lap}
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
          activeTab === 'timer' ? 'border-black/15' : 'border-white/15'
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
              activeTab === 'timer' ? 'bg-black/10' : 'bg-white/10'
            }`}
          >
            <span
              className={`mono-label text-[10px] block ${
                activeTab === 'timer' ? 'text-[#0b0d12]/80' : 'text-white/80'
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
