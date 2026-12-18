import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BellRing, CalendarClock, Link2, Plus, Trash2, Unlink, X } from 'lucide-react';
import type { CreateTaskInput } from '../hooks/useTasks';
import { formatClockHMS, formatCountdown } from '../lib/dates';
import {
  buildTaskDeadlineDefault,
  findTaskForDeadline,
  toLocalDateStr,
  type DeadlineTaskLinks,
} from '../lib/deadlineLinks';
import type { Deadline, Task } from '../types';

interface Props {
  deadlines: Deadline[];
  tasks?: Task[];
  todayStr?: string;
  deadlineTaskLinks?: DeadlineTaskLinks;
  onAddDeadline: (title: string, targetAtIso: string, category?: string) => Promise<Deadline | null>;
  onDeleteDeadline: (id: string) => Promise<void>;
  onLinkDeadlineToTask?: (deadlineId: string, taskId: string) => void;
  onUnlinkDeadline?: (deadlineId: string) => void;
  onSyncTaskDueDate?: (taskId: string, dueDate: string) => Promise<unknown>;
  onCreateTaskFromDeadline?: (input: CreateTaskInput) => Promise<Task | null>;
  onOpenTasksTab?: () => void;
  onOpenSettings?: () => void;
}

export function LiveClockDeadlines({
  deadlines,
  tasks = [],
  todayStr = '',
  deadlineTaskLinks = {},
  onAddDeadline,
  onDeleteDeadline,
  onLinkDeadlineToTask,
  onUnlinkDeadline,
  onSyncTaskDueDate,
  onCreateTaskFromDeadline,
  onOpenTasksTab,
  onOpenSettings,
}: Props) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [openManager, setOpenManager] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [createLinkedTask, setCreateLinkedTask] = useState(true);
  const [title, setTitle] = useState('');
  const [targetLocal, setTargetLocal] = useState('');
  const [category, setCategory] = useState('Cert / Goal');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);

  const nowDate = new Date(nowMs);
  const clockStr = formatClockHMS(nowDate);
  const upcoming = deadlines
    .filter((d) => {
      if (new Date(d.target_at).getTime() <= nowMs) return false;
      const linked = findTaskForDeadline(tasks, deadlineTaskLinks, d.id);
      return !linked || linked.status !== 'done';
    })
    .slice(0, 2);

  function handleSelectTaskToLink(taskId: string) {
    setSelectedTaskId(taskId);
    if (!taskId) return;
    const task = openTasks.find((t) => t.id === taskId);
    if (!task) return;
    const defaults = buildTaskDeadlineDefault(task, todayStr || toLocalDateStr(new Date().toISOString()));
    setTitle(defaults.title);
    setCategory(defaults.category);
    setTargetLocal(defaults.targetLocal);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !targetLocal) return;
    const targetIso = new Date(targetLocal).toISOString();
    const createdDeadline = await onAddDeadline(title, targetIso, category);
    if (createdDeadline) {
      const dueDate = toLocalDateStr(targetIso);
      if (selectedTaskId) {
        onLinkDeadlineToTask?.(createdDeadline.id, selectedTaskId);
        if (dueDate && onSyncTaskDueDate) {
          await onSyncTaskDueDate(selectedTaskId, dueDate);
        }
      } else if (createLinkedTask && onCreateTaskFromDeadline) {
        const createdTask = await onCreateTaskFromDeadline({
          title: createdDeadline.title,
          category: createdDeadline.category || 'Cloud / DevOps',
          due_date: dueDate || null,
          priority: 'high',
        });
        if (createdTask) {
          onLinkDeadlineToTask?.(createdDeadline.id, createdTask.id);
        }
      }
      setTitle('');
      setTargetLocal('');
      setSelectedTaskId('');
    }
  }

  return (
    <div className="relative flex flex-wrap items-center justify-end gap-2">
      {/* Live Deadlines near current time with moving h:m:s */}
      {upcoming.map((dl) => {
        const cd = formatCountdown(dl.target_at, nowMs);
        const linkedTask = findTaskForDeadline(tasks, deadlineTaskLinks, dl.id);
        return (
          <button
            key={dl.id}
            type="button"
            onClick={() => setOpenManager((v) => !v)}
            className="flex items-center gap-2 rounded-full bg-[#0b0d12]/70 backdrop-blur-md border border-white/20 px-3 py-1.5 text-xs text-white hover:border-[#d6ff4d]/60 transition"
            title={
              linkedTask
                ? `${dl.category}: ${dl.title} · Linked to task "${linkedTask.title}"`
                : `${dl.category}: ${dl.title}`
            }
          >
            {linkedTask && <Link2 className="w-3 h-3 text-[#7cc6ff] shrink-0" aria-hidden="true" />}
            <span className="truncate max-w-[110px] text-white/85 font-medium">{dl.title}</span>
            <span className="font-mono tabular-nums text-[#d6ff4d] font-semibold">
              {cd.days > 0 ? `${cd.days}d ` : ''}
              {cd.hms}
            </span>
          </button>
        );
      })}

      {/* Current running time in right corner */}
      <button
        type="button"
        onClick={() => setOpenManager((v) => !v)}
        aria-label="Manage deadlines and view live clock"
        className="flex items-center gap-2 rounded-full bg-[#0b0d12]/80 backdrop-blur-md border border-white/25 px-3.5 py-1.5 text-white hover:bg-[#0b0d12] transition"
      >
        <CalendarClock className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
        <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold tracking-wider">
          {clockStr}
        </span>
        <span className="mono-label text-[10px] text-[#d6ff4d] border-l border-white/20 pl-2">
          {deadlines.length > 0 ? `${deadlines.length} DL` : '+ DL'}
        </span>
      </button>

      {openManager && (
        <div
          role="dialog"
          aria-label="Manage personal deadlines"
          className="absolute right-0 top-12 z-40 w-80 sm:w-96 rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] shadow-2xl p-5 origin-top-right cp-menu-in"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="mono-label text-[var(--mut)]">Live Countdowns · Task Linked</span>
              <h4 className="font-medium text-base">Your Deadlines</h4>
            </div>
            <div className="flex items-center gap-1">
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenManager(false);
                    onOpenSettings();
                  }}
                  title="Configure CallMeBot WhatsApp deadline reminders in Settings"
                  aria-label="WhatsApp deadline alerts settings"
                  className="px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--gray)] hover:border-[#2a93fb] mono-label text-[10px] inline-flex items-center gap-1"
                >
                  <BellRing className="w-3 h-3 text-[#0a63e8] dark:text-[#7cc6ff]" />
                  WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenManager(false)}
                aria-label="Close deadlines manager"
                className="p-1.5 rounded-full hover:bg-[var(--gray)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2 mb-4">
            {openTasks.length > 0 && (
              <select
                value={selectedTaskId}
                onChange={(e) => handleSelectTaskToLink(e.target.value)}
                aria-label="Link deadline to existing task"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-xs"
              >
                <option value="">Link to an existing task (optional)...</option>
                {openTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                    {t.due_date ? ` (${t.due_date})` : ''}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Deadline title (e.g. AWS SAA Exam)"
              aria-label="Deadline title"
              required
              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={targetLocal}
                onChange={(e) => setTargetLocal(e.target.value)}
                aria-label="Deadline date and time"
                required
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-xs"
              />
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Category"
                aria-label="Deadline category"
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-xs"
              />
            </div>

            {!selectedTaskId && onCreateTaskFromDeadline ? (
              <label className="flex items-center gap-2 text-[11px] text-[var(--mut)] cursor-pointer select-none px-0.5">
                <input
                  type="checkbox"
                  checked={createLinkedTask}
                  onChange={(e) => setCreateLinkedTask(e.target.checked)}
                  className="rounded border-[var(--line)] accent-[#0a63e8]"
                />
                Also create a linked task with this due date
              </label>
            ) : selectedTaskId ? (
              <p className="text-[11px] text-[#0a63e8] dark:text-[#7cc6ff] px-0.5">
                Saving updates the linked task&apos;s due date automatically.
              </p>
            ) : null}

            <button
              type="submit"
              className="w-full py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-95"
            >
              <Plus className="w-3.5 h-3.5" />
              Add deadline
            </button>
          </form>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {deadlines.length === 0 ? (
              <p className="text-xs text-[var(--mut)] text-center py-3">
                No deadlines set yet. Link a task above or promote any task with its countdown button.
              </p>
            ) : (
              deadlines.map((dl) => {
                const cd = formatCountdown(dl.target_at, nowMs);
                const linkedTask = findTaskForDeadline(tasks, deadlineTaskLinks, dl.id);
                const linkedTaskDone = linkedTask?.status === 'done';
                return (
                  <div
                    key={dl.id}
                    className="rounded-xl bg-[var(--gray)] px-3 py-2 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className={`font-medium truncate ${linkedTaskDone ? 'line-through opacity-60' : ''}`}>
                          {dl.title}
                        </p>
                        <p className="font-mono tabular-nums text-[11px] text-[#0a63e8] dark:text-[#7cc6ff]">
                          {cd.expired
                            ? 'Reached'
                            : `${cd.days > 0 ? `${cd.days}d ` : ''}${cd.hms}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {linkedTask && onUnlinkDeadline && (
                          <button
                            type="button"
                            onClick={() => onUnlinkDeadline(dl.id)}
                            title="Unlink from task"
                            aria-label={`Unlink ${dl.title} from task`}
                            className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--ink)]"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteDeadline(dl.id)}
                          aria-label={`Delete deadline ${dl.title}`}
                          className="p-1.5 rounded-full text-[var(--mut)] hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {linkedTask ? (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--line)]">
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] truncate">
                          <Link2 className="w-3 h-3 text-[#2a93fb] shrink-0" aria-hidden="true" />
                          <span className="truncate">{linkedTask.title}</span>
                          {linkedTaskDone && (
                            <span className="mono-label text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Done
                            </span>
                          )}
                        </span>
                        {onOpenTasksTab && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenTasksTab();
                              setOpenManager(false);
                            }}
                            className="mono-label text-[9px] text-[#0a63e8] dark:text-[#7cc6ff] hover:underline shrink-0"
                          >
                            View
                          </button>
                        )}
                      </div>
                    ) : openTasks.length > 0 && onLinkDeadlineToTask ? (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          onLinkDeadlineToTask(dl.id, e.target.value);
                          const dueDate = toLocalDateStr(dl.target_at);
                          if (dueDate && onSyncTaskDueDate) {
                            void onSyncTaskDueDate(e.target.value, dueDate);
                          }
                        }}
                        aria-label={`Link deadline ${dl.title} to a task`}
                        className="w-full px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[11px] text-[var(--mut)]"
                      >
                        <option value="">Link to task...</option>
                        {openTasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
