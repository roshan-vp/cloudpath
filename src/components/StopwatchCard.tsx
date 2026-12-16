import { useEffect, useRef, useState } from 'react';
import { Save } from 'lucide-react';
import { formatStudyDuration, pad2 } from '../lib/dates';
import type { StudyTotals } from '../lib/dates';
import type { Task } from '../types';

interface StopwatchCardProps {
  tasks: Task[];
  studyTotals: StudyTotals;
  onSaveSession: (params: {
    minutes: number;
    durationSeconds: number;
    source: 'stopwatch';
    taskId?: string | null;
  }) => Promise<unknown>;
}

function formatStopwatch(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const secs = Math.floor(tenths / 10) % 60;
  const mins = Math.floor(tenths / 600) % 60;
  const hrs = Math.floor(tenths / 36000);
  return `${hrs > 0 ? `${hrs}:` : ''}${pad2(mins)}:${pad2(secs)}.${tenths % 10}`;
}

export function StopwatchCard({ tasks, studyTotals, onSaveSession }: StopwatchCardProps) {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<string[]>([]);
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const baseMsRef = useRef(0);
  const startAtRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedMs(baseMsRef.current + (Date.now() - startAtRef.current));
    }, 100);
    return () => window.clearInterval(id);
  }, [running]);

  const handleStartPause = () => {
    if (running) {
      const current = baseMsRef.current + (Date.now() - startAtRef.current);
      baseMsRef.current = current;
      setElapsedMs(current);
      setRunning(false);
    } else {
      startAtRef.current = Date.now();
      setRunning(true);
    }
  };

  const handleLap = () => {
    if (!running) return;
    const current = baseMsRef.current + (Date.now() - startAtRef.current);
    setLaps((prev) => [formatStopwatch(current), ...prev]);
  };

  const handleReset = () => {
    setRunning(false);
    baseMsRef.current = 0;
    setElapsedMs(0);
    setLaps([]);
  };

  const handleLogStopwatch = async () => {
    const current = running
      ? baseMsRef.current + (Date.now() - startAtRef.current)
      : elapsedMs;
    const secs = Math.floor(current / 1000);
    if (secs < 10) return;

    setSaving(true);
    await onSaveSession({
      minutes: Math.max(1, Math.round(secs / 60)),
      durationSeconds: secs,
      source: 'stopwatch',
      taskId: linkedTaskId || null,
    });
    setSaving(false);
    handleReset();
  };

  const openTasks = tasks.filter((t) => t.status !== 'done');
  const elapsedSecs = Math.floor(elapsedMs / 1000);

  return (
    <div className="w-full rounded-[24px] p-6 bg-[var(--blk)] text-white flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="font-medium text-lg tracking-tight">Stopwatch</h3>
          <span className="mono-label text-white/60">
            Combined today: {formatStudyDuration(studyTotals.todaySeconds)}
          </span>
        </div>

        <div className="font-medium text-5xl sm:text-6xl tracking-[-0.05em] leading-none tabular-nums mt-2">
          {formatStopwatch(elapsedMs)}
        </div>

        <div className="mt-3">
          <label htmlFor="sw-task" className="sr-only">
            Link stopwatch session to task
          </label>
          <select
            id="sw-task"
            value={linkedTaskId}
            onChange={(e) => setLinkedTaskId(e.target.value)}
            className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs text-white"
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

        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={handleStartPause}
            className="flex-1 py-2.5 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 transition"
          >
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={handleLap}
            className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
          >
            Lap
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex-1 py-2.5 px-3 rounded-full border border-white/30 mono-label hover:bg-white/10 transition"
          >
            Reset
          </button>
        </div>

        {elapsedSecs >= 10 && (
          <button
            type="button"
            disabled={saving}
            onClick={handleLogStopwatch}
            className="mt-2.5 w-full py-2 px-3 rounded-full bg-white/15 hover:bg-white/25 mono-label text-xs inline-flex items-center justify-center gap-1.5 transition"
          >
            <Save className="w-3.5 h-3.5 text-[#d6ff4d]" />
            {saving ? 'Logging…' : 'Log to combined study hours'}
          </button>
        )}
      </div>

      {laps.length > 0 && (
        <ol className="mt-3 max-h-24 overflow-y-auto text-xs font-mono tabular-nums text-white/70 space-y-0.5">
          {laps.map((lap, idx) => (
            <li key={`${lap}-${idx}`}>
              Lap {laps.length - idx} · {lap}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
