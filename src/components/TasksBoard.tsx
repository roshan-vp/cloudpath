import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Pin, Plus, Search } from 'lucide-react';
import type { CreateTaskInput } from '../hooks/useTasks';
import type { Task, TaskFilter, TaskPriority, TaskSort } from '../types';
import { TaskRow } from './TaskRow';

interface Props {
  tasks: Task[];
  loading: boolean;
  todayStr: string;
  byTaskSeconds: Record<string, number>;
  onCreateTask: (input: CreateTaskInput) => Promise<Task | null>;
  onUpdateTask: (id: string, patch: Partial<Task>) => Promise<boolean>;
  onToggleComplete: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onReorderTasks: (draggedId: string, targetId: string) => void;
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export function TasksBoard({
  tasks,
  loading,
  todayStr,
  byTaskSeconds,
  onCreateTask,
  onUpdateTask,
  onToggleComplete,
  onDeleteTask,
  onReorderTasks,
}: Props) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [category, setCategory] = useState('AWS');
  const [dueDate, setDueDate] = useState('');
  const [mustDoNew, setMustDoNew] = useState(false);

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<TaskSort>('position');
  const [showDoneSection, setShowDoneSection] = useState(true);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const mustDoTasks = useMemo(
    () => tasks.filter((t) => t.is_must_do && t.status !== 'done').slice(0, 3),
    [tasks],
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (q) {
        const hay = `${t.title} ${t.notes} ${t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filter === 'done') return t.status === 'done';
      if (filter === 'today') return t.status !== 'done' && (t.due_date === todayStr || t.is_must_do);
      if (filter === 'upcoming')
        return t.status !== 'done' && Boolean(t.due_date && t.due_date > todayStr);
      if (filter === 'overdue')
        return t.status !== 'done' && Boolean(t.due_date && t.due_date < todayStr);
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (diff !== 0) return diff;
      } else if (sortBy === 'due_date') {
        const da = a.due_date ?? '9999-12-31';
        const db = b.due_date ?? '9999-12-31';
        if (da !== db) return da.localeCompare(db);
      }
      return a.position - b.position;
    });
  }, [tasks, search, filter, sortBy, todayStr]);

  const activeList = filteredTasks.filter((t) => t.status !== 'done');
  const doneList = filteredTasks.filter((t) => t.status === 'done');

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const created = await onCreateTask({
      title,
      priority,
      category,
      due_date: dueDate || null,
      is_must_do: mustDoNew,
    });
    if (created) {
      setTitle('');
      setMustDoNew(false);
    }
  }

  const canDrag = sortBy === 'position' && filter === 'all' && !search.trim();

  return (
    <div className="rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="mono-label text-[var(--mut)]">• Tasks & Priorities</span>
          <h3 className="text-xl sm:text-2xl font-medium tracking-tight mt-0.5">
            Your task queue
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
              className="pl-8 pr-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs w-44"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TaskSort)}
            aria-label="Sort tasks"
            className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs mono-label"
          >
            <option value="position">Custom Order</option>
            <option value="priority">Priority</option>
            <option value="due_date">Due Date</option>
          </select>
        </div>
      </div>

      {/* Today's Top 3 Must-Do Focus Strip */}
      <div className="rounded-2xl p-4 bg-[#0b0d12] text-white border border-white/10">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="mono-label text-[#d6ff4d] inline-flex items-center gap-1.5">
            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
            Today’s Top 3 Focus ({mustDoTasks.length}/3)
          </span>
          <span className="text-xs text-white/65">
            Pin up to 3 must-do tasks to start easily
          </span>
        </div>

        {mustDoTasks.length === 0 ? (
          <p className="text-xs text-white/60">
            No pinned tasks yet. Click the pin icon on any task below to make it a Top 3 priority.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {mustDoTasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onToggleComplete(t.id)}
                  className="text-left flex items-center gap-2 flex-1 min-w-0 hover:text-[#d6ff4d]"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#d6ff4d]" aria-hidden="true" />
                  <span className="truncate font-medium">{t.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateTask(t.id, { is_must_do: false })}
                  aria-label={`Unpin ${t.title}`}
                  className="text-[10px] mono-label opacity-65 hover:opacity-100"
                >
                  Unpin
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleAdd} className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add your own task and press Enter… (e.g. Deploy S3 static site with Terraform)"
            aria-label="New task title"
            className="flex-1 px-4 py-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
          />
          <button
            type="submit"
            className="px-5 py-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add task
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            aria-label="New task priority"
            className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)]"
          >
            <option value="low">Low priority</option>
            <option value="medium">Medium priority</option>
            <option value="high">High priority</option>
          </select>

          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            aria-label="New task category"
            className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] w-28"
          />

          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="New task due date"
            className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)]"
          />

          <label
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border cursor-pointer select-none transition focus-within:ring-2 focus-within:ring-[#2a93fb] ${
              mustDoNew
                ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12] font-medium'
                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)] hover:border-[var(--mut)]'
            }`}
          >
            <input
              type="checkbox"
              checked={mustDoNew}
              onChange={(e) => setMustDoNew(e.target.checked)}
              className="sr-only"
            />
            <Pin
              className={`w-3.5 h-3.5 transition-transform ${
                mustDoNew ? 'fill-current -rotate-12' : ''
              }`}
              aria-hidden="true"
            />
            <span>Pin to Today (max 3)</span>
          </label>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Task filters">
        {(['all', 'today', 'upcoming', 'overdue', 'done'] as TaskFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`mono-label px-3.5 py-1.5 rounded-full border transition ${
              filter === f
                ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12]'
                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Task Rows */}
      {loading ? (
        <p className="text-sm text-[var(--mut)] py-6 text-center">Loading your tasks…</p>
      ) : (
        <div className="space-y-2">
          {filter !== 'done' && activeList.length === 0 && (
            <p className="text-sm text-[var(--mut)] py-6 text-center rounded-2xl border border-dashed border-[var(--line)]">
              No active tasks match this view. Add your own above or import from Notion.
            </p>
          )}

          {filter !== 'done' &&
            activeList.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                todayStr={todayStr}
                trackedSeconds={byTaskSeconds[task.id] ?? 0}
                draggable={canDrag}
                onToggleComplete={onToggleComplete}
                onUpdate={onUpdateTask}
                onDelete={onDeleteTask}
                onDragStart={(id) => setDraggedId(id)}
                onDragOver={(overId) => {
                  if (draggedId && draggedId !== overId) {
                    onReorderTasks(draggedId, overId);
                    setDraggedId(overId);
                  }
                }}
                onDragEnd={() => setDraggedId(null)}
              />
            ))}

          {(filter === 'all' || filter === 'done') && doneList.length > 0 && (
            <div className="pt-3">
              <button
                type="button"
                onClick={() => setShowDoneSection((v) => !v)}
                className="mono-label text-[var(--mut)] flex items-center gap-1.5 mb-2 hover:text-[var(--ink)]"
              >
                {showDoneSection ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
                Done ({doneList.length})
              </button>

              {showDoneSection && (
                <div className="space-y-2">
                  {doneList.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      todayStr={todayStr}
                      trackedSeconds={byTaskSeconds[task.id] ?? 0}
                      draggable={false}
                      onToggleComplete={onToggleComplete}
                      onUpdate={onUpdateTask}
                      onDelete={onDeleteTask}
                      onDragStart={() => {}}
                      onDragOver={() => {}}
                      onDragEnd={() => {}}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
