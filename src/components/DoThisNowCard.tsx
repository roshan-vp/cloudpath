import { ArrowRight, Flame, Lock, Play } from 'lucide-react';
import type { Task, TaskPriority } from '../types';
import { useMagnetic } from './MotionPrimitives';

interface DoThisNowCardProps {
  tasks: Task[];
  todayStr: string;
  lateNightWindowOpen?: boolean;
  onStartFocus: (taskId: string | null, minutes: 25 | 10) => void;
  onCompleteTask?: (taskId: string) => void;
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export function pickNextTask(tasks: Task[], todayStr: string): Task | null {
  const open = tasks.filter((t) => t.status !== 'done');
  if (open.length === 0) return null;

  const sorted = [...open].sort((a, b) => {
    if (a.is_must_do !== b.is_must_do) return a.is_must_do ? -1 : 1;
    const aDueSoon = Boolean(a.due_date && a.due_date <= todayStr);
    const bDueSoon = Boolean(b.due_date && b.due_date <= todayStr);
    if (aDueSoon !== bDueSoon) return aDueSoon ? -1 : 1;
    const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pDiff !== 0) return pDiff;
    return a.position - b.position;
  });

  return sorted[0] ?? null;
}

export function DoThisNowCard({
  tasks,
  todayStr,
  lateNightWindowOpen = false,
  onStartFocus,
  onCompleteTask,
}: DoThisNowCardProps) {
  const nextTask = pickNextTask(tasks, todayStr);
  const startMagnet = useMagnetic<HTMLButtonElement>(0.24);

  return (
    <div className="rounded-[24px] p-5 sm:p-6 bg-[#0b0d12] text-white border border-white/15 shadow-lg">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono-label px-2.5 py-0.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold">
              Do this now
            </span>
            {nextTask && (
              <>
                <span className="mono-label text-xs text-white/85">
                  {nextTask.priority} · {nextTask.category}
                </span>
                {nextTask.due_date && (
                  <span className="mono-label text-xs text-[#7cc6ff]">
                    · {nextTask.due_date === todayStr ? 'Due today' : nextTask.due_date}
                  </span>
                )}
              </>
            )}
            {lateNightWindowOpen && (
              <span className="mono-label text-xs text-[#d6ff4d]">· 11 PM+ 10m save open</span>
            )}
          </div>

          {nextTask ? (
            <h2 className="text-xl sm:text-2xl font-medium tracking-tight leading-snug break-words">
              {nextTask.title}
            </h2>
          ) : (
            <h2 className="text-lg sm:text-xl font-medium tracking-tight text-white/90">
              No open tasks yet — start a 25-min or 10-min focus block, or add one task below.
            </h2>
          )}

          {nextTask && nextTask.subtasks && nextTask.subtasks.length > 0 && (
            <p className="text-xs text-white/80 flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-[#d6ff4d] shrink-0" aria-hidden="true" />
              Next step:{' '}
              {nextTask.subtasks.find((s) => !s.done)?.title ?? 'Finish remaining check'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            ref={startMagnet.ref}
            style={startMagnet.style}
            {...startMagnet.handlers}
            type="button"
            onClick={() => onStartFocus(nextTask?.id ?? null, 25)}
            className="flex-1 sm:flex-none px-5 py-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            Start 25m
          </button>

          <button
            type="button"
            onClick={() => onStartFocus(nextTask?.id ?? null, 10)}
            title={
              lateNightWindowOpen
                ? 'After 11:00 PM: 10m timer work saves today’s streak'
                : 'Starts a 10m focus block (streak rescue only unlocks after 11:00 PM)'
            }
            className="flex-1 sm:flex-none px-4 py-3 rounded-full border border-white/35 bg-white/10 text-white mono-label text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-white/20 transition"
          >
            {lateNightWindowOpen ? (
              <Flame className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-white/70" aria-hidden="true" />
            )}
            {lateNightWindowOpen ? '10m Rescue (11 PM+)' : '10m block'}
          </button>

          {nextTask && onCompleteTask && (
            <button
              type="button"
              onClick={() => onCompleteTask(nextTask.id)}
              className="px-3.5 py-3 rounded-full border border-white/20 text-white/90 mono-label text-xs hover:bg-white/10 transition"
            >
              Mark done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
