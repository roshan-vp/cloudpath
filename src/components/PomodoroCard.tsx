import { useEffect, useRef, useState } from 'react';
import { formatStudyDuration, pad2 } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import type { Task } from '../types';

interface PomodoroCardProps {
  tasks: Task[];
  studyTotals: StudyTotals;
  onSessionComplete: (params: {
    minutes: number;
    durationSeconds: number;
    source: 'pomodoro';
    taskId?: string | null;
  }) => Promise<unknown>;
  onAfterWorkSession?: (taskTitle: string) => void;
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

export function PomodoroCard({
  tasks,
  studyTotals,
  onSessionComplete,
  onAfterWorkSession,
}: PomodoroCardProps) {
  const [preset, setPreset] = useState<'25/5' | '50/10'>('25/5');
  const [mode, setMode] = useState<'work' | 'break'>('work');
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');

  const endAtRef = useRef<number>(0);
  const workSeconds = preset === '25/5' ? 25 * 60 : 50 * 60;
  const breakSeconds = preset === '25/5' ? 5 * 60 : 10 * 60;

  useEffect(() => {
    if (!running) {
      document.title = 'Cloudpath · Personal Cloud Career System';
      return;
    }

    const intervalId = window.setInterval(() => {
      const rem = (endAtRef.current - Date.now()) / 1000;
      if (rem <= 0) {
        window.clearInterval(intervalId);
        setRunning(false);
        playChime();

        if (mode === 'work') {
          const mins = Math.round(workSeconds / 60);
          onSessionComplete({
            minutes: mins,
            durationSeconds: workSeconds,
            source: 'pomodoro',
            taskId: linkedTaskId || null,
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
  }, [running, mode, workSeconds, breakSeconds, linkedTaskId, tasks, onSessionComplete, onAfterWorkSession]);

  const handleToggle = () => {
    if (running) {
      setSecondsLeft(Math.max(0, (endAtRef.current - Date.now()) / 1000));
      setRunning(false);
    } else {
      endAtRef.current = Date.now() + secondsLeft * 1000;
      setRunning(true);
    }
  };

  const handleReset = () => {
    setRunning(false);
    setMode('work');
    setSecondsLeft(workSeconds);
  };

  const handlePreset = (next: '25/5' | '50/10') => {
    setRunning(false);
    setPreset(next);
    setMode('work');
    setSecondsLeft(next === '25/5' ? 25 * 60 : 50 * 60);
  };

  const displaySecs = Math.max(0, Math.ceil(secondsLeft));
  const timeText = `${pad2(Math.floor(displaySecs / 60))}:${pad2(displaySecs % 60)}`;
  const openTasks = tasks.filter((t) => t.status !== 'done');

  return (
    <div className="w-full rounded-[24px] p-6 bg-[#d6ff4d] text-[#0b0d12] flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="font-medium text-lg tracking-tight">Focus timer</h3>
          <div className="flex gap-1.5 mono-label">
            <button
              type="button"
              onClick={() => handlePreset('25/5')}
              className={`px-3 py-1 rounded-full border border-[#0b0d12] transition ${
                preset === '25/5' ? 'bg-[#0b0d12] text-[#d6ff4d]' : 'opacity-65 hover:opacity-100'
              }`}
            >
              25 / 5
            </button>
            <button
              type="button"
              onClick={() => handlePreset('50/10')}
              className={`px-3 py-1 rounded-full border border-[#0b0d12] transition ${
                preset === '50/10' ? 'bg-[#0b0d12] text-[#d6ff4d]' : 'opacity-65 hover:opacity-100'
              }`}
            >
              50 / 10
            </button>
          </div>
        </div>

        <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-2">
          {timeText}
        </div>
        <span className="mono-label opacity-80 block mt-1">
          {mode === 'work' ? 'Focus' : 'Break'} · {studyTotals.todayPomodoroCount} session
          {studyTotals.todayPomodoroCount === 1 ? '' : 's'} today
        </span>

        <div className="mt-3">
          <label htmlFor="pomo-task" className="sr-only">
            Link focus session to task
          </label>
          <select
            id="pomo-task"
            value={linkedTaskId}
            onChange={(e) => setLinkedTaskId(e.target.value)}
            className="w-full rounded-xl bg-black/10 border border-black/15 px-3 py-2 text-xs font-medium text-[#0b0d12]"
          >
            <option value="">Link to task (optional)…</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title.slice(0, 50)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={handleToggle}
            className="flex-1 py-2.5 px-4 rounded-full bg-[#0b0d12] text-white mono-label font-medium hover:opacity-90 transition"
          >
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex-1 py-2.5 px-4 rounded-full border border-[#0b0d12] mono-label font-medium hover:bg-black/5 transition"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Combined Pomodoro + Stopwatch Study Time Breakdown */}
      <div className="mt-4 pt-3 border-t border-black/15 grid grid-cols-4 gap-1.5 text-center">
        <div className="rounded-xl bg-black/10 px-1.5 py-1.5">
          <span className="mono-label text-[0.6rem] block opacity-75">Today</span>
          <b className="text-xs font-semibold tabular-nums">
            {formatStudyDuration(studyTotals.todaySeconds)}
          </b>
        </div>
        <div className="rounded-xl bg-black/10 px-1.5 py-1.5">
          <span className="mono-label text-[0.6rem] block opacity-75">Week</span>
          <b className="text-xs font-semibold tabular-nums">
            {formatStudyDuration(studyTotals.weekSeconds)}
          </b>
        </div>
        <div className="rounded-xl bg-black/10 px-1.5 py-1.5">
          <span className="mono-label text-[0.6rem] block opacity-75">Month</span>
          <b className="text-xs font-semibold tabular-nums">
            {formatStudyDuration(studyTotals.monthSeconds)}
          </b>
        </div>
        <div className="rounded-xl bg-black/10 px-1.5 py-1.5">
          <span className="mono-label text-[0.6rem] block opacity-75">Total</span>
          <b className="text-xs font-semibold tabular-nums">
            {formatStudyDuration(studyTotals.allTimeSeconds)}
          </b>
        </div>
      </div>
    </div>
  );
}
