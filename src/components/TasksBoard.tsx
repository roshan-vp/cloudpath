import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Columns3,
  FolderKanban,
  List,
  Pencil,
  Pin,
  Play,
  Plus,
  Repeat,
  X,
} from 'lucide-react';
import type { CreateTaskInput } from '../hooks/useTasks';
import { findDeadlineForTask, type DeadlineTaskLinks } from '../lib/deadlineLinks';
import {
  DEFAULT_TASK_CATEGORIES,
  groupTasksByCategory,
  loadTaskCategories,
  mergeTaskCategories,
  normalizeCategoryName,
  saveTaskCategories,
} from '../lib/taskCategories';
import { formatRecurrenceLabel, parseQuickTask } from '../lib/todoistParser';
import { extractYouTubeLinks } from '../lib/youtube';
import type { Deadline, Task, TaskFilter, TaskPriority, TaskSort, TaskStatus } from '../types';
import {
  ExpandableSearch,
  GlidingTabs,
  ProgressActionButton,
  TaskQueueSkeleton,
  type ButtonProgressState,
} from './MotionPrimitives';
import { TaskRow } from './TaskRow';

interface Props {
  tasks: Task[];
  loading: boolean;
  todayStr: string;
  byTaskSeconds: Record<string, number>;
  onCreateTask: (input: CreateTaskInput) => Promise<Task | null>;
  onUpdateTask: (id: string, patch: Partial<Task>) => Promise<boolean>;
  onToggleComplete: (id: string) => void;
  onSetTaskStatus?: (id: string, status: TaskStatus) => void;
  onDeleteTask: (id: string) => void;
  onReorderTasks: (draggedId: string, targetId: string) => void;
  onSaveImportantPoints?: (topic: string, recallText: string) => Promise<unknown>;
  onCreateFlashcard?: (input: {
    front: string;
    back: string;
    tags?: string[];
  }) => Promise<unknown>;
  deadlines?: Deadline[];
  deadlineTaskLinks?: DeadlineTaskLinks;
  onCreateDeadlineForTask?: (task: Task) => Promise<void>;
  onDeleteDeadline?: (deadlineId: string) => Promise<void>;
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
  onSetTaskStatus,
  onDeleteTask,
  onReorderTasks,
  onSaveImportantPoints,
  onCreateFlashcard,
  deadlines = [],
  deadlineTaskLinks = {},
  onCreateDeadlineForTask,
  onDeleteDeadline,
}: Props) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [savedCategories, setSavedCategories] = useState<string[]>(() => loadTaskCategories());
  const [category, setCategory] = useState('AWS');
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [renamingCat, setRenamingCat] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [recurrenceNew, setRecurrenceNew] = useState('');
  const [mustDoNew, setMustDoNew] = useState(false);

  const allCategories = useMemo(
    () =>
      mergeTaskCategories(
        savedCategories,
        tasks.map((t) => t.category),
      ),
    [savedCategories, tasks],
  );

  function addCategory(raw: string): string | null {
    const clean = normalizeCategoryName(raw);
    if (!clean) return null;
    const existing = allCategories.find((c) => c.toLowerCase() === clean.toLowerCase());
    if (existing) {
      setCategory(existing);
      return existing;
    }
    const next = saveTaskCategories([...savedCategories, clean]);
    setSavedCategories(next);
    setCategory(clean);
    return clean;
  }

  async function renameCategory(oldName: string, rawNew: string) {
    const clean = normalizeCategoryName(rawNew);
    if (!clean || clean === oldName) {
      setRenamingCat(null);
      return;
    }
    const base = savedCategories.includes(oldName) ? savedCategories : allCategories;
    const next = saveTaskCategories(base.map((c) => (c === oldName ? clean : c)));
    setSavedCategories(next);
    if (category === oldName) setCategory(clean);
    setRenamingCat(null);

    const matchingTasks = tasks.filter(
      (t) => t.category.trim().toLowerCase() === oldName.toLowerCase(),
    );
    await Promise.all(matchingTasks.map((t) => onUpdateTask(t.id, { category: clean })));
  }

  function removeCategory(name: string) {
    const current = savedCategories.length > 0 ? savedCategories : [...DEFAULT_TASK_CATEGORIES];
    const remaining = current.filter((c) => c !== name);
    if (remaining.length === 0) return;
    const next = saveTaskCategories(remaining);
    setSavedCategories(next);
    if (category === name) setCategory(next[0] ?? 'General');
  }

  const [viewMode, setViewMode] = useState<'list' | 'board' | 'categories'>(() => {
    try {
      const saved = window.localStorage.getItem('cloudpath:task-view-mode');
      if (saved === 'list' || saved === 'board' || saved === 'categories') return saved;
    } catch {
      // ignore
    }
    return 'categories';
  });
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [dragOverCategory, setDragOverCategory] = useState<string | null>(null);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<TaskSort>('position');
  const [showDoneSection, setShowDoneSection] = useState(true);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [boardDragId, setBoardDragId] = useState<string | null>(null);
  const [addStatus, setAddStatus] = useState<ButtonProgressState>('idle');
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  function changeViewMode(next: 'list' | 'board' | 'categories') {
    setViewMode(next);
    try {
      window.localStorage.setItem('cloudpath:task-view-mode', next);
    } catch {
      // ignore
    }
  }

  const parsedPreview = useMemo(() => parseQuickTask(title, todayStr), [title, todayStr]);
  const hasQuickTokens = Boolean(
    parsedPreview.priority ||
      parsedPreview.category ||
      parsedPreview.labels.length > 0 ||
      parsedPreview.due_date ||
      parsedPreview.recurrence,
  );

  const mustDoTasks = useMemo(
    () => tasks.filter((t) => t.is_must_do && t.status !== 'done').slice(0, 3),
    [tasks],
  );

  const categoryOpenCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tasks) {
      if (t.status === 'done') continue;
      const key = (normalizeCategoryName(t.category || '') || 'General').toLowerCase();
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (selectedCategory !== 'all') {
        const taskCat = (normalizeCategoryName(t.category || '') || 'General').toLowerCase();
        if (taskCat !== selectedCategory.toLowerCase()) return false;
      }
      if (q) {
        const hay = `${t.title} ${t.notes} ${t.category} ${(t.labels ?? []).join(' ')}`.toLowerCase();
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
  }, [tasks, selectedCategory, search, filter, sortBy, todayStr]);

  const activeList = filteredTasks.filter((t) => t.status !== 'done');
  const doneList = filteredTasks.filter((t) => t.status === 'done');

  const categoryGroups = useMemo(() => {
    const targetCats =
      selectedCategory === 'all' ? allCategories : [selectedCategory];
    return groupTasksByCategory(activeList, targetCats);
  }, [activeList, allCategories, selectedCategory]);

  const visibleCategoryGroups = useMemo(
    () =>
      selectedCategory === 'all'
        ? categoryGroups.filter((g) => g.tasks.length > 0)
        : categoryGroups,
    [categoryGroups, selectedCategory],
  );

  const emptyCategoryNames = useMemo(
    () =>
      selectedCategory === 'all'
        ? categoryGroups.filter((g) => g.tasks.length === 0).map((g) => g.category)
        : [],
    [categoryGroups, selectedCategory],
  );

  function focusAddForCategory(cat: string) {
    setCategory(cat);
    titleInputRef.current?.focus();
    titleInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleDropIntoCategory(targetCat: string) {
    setDragOverCategory(null);
    if (!draggedId) return;
    const moving = tasks.find((t) => t.id === draggedId);
    setDraggedId(null);
    if (!moving) return;
    const currentCat = normalizeCategoryName(moving.category || '') || 'General';
    if (currentCat.toLowerCase() === targetCat.toLowerCase()) return;
    await onUpdateTask(moving.id, { category: targetCat });
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || addStatus === 'loading') return;
    setAddStatus('loading');
    const parsed = parseQuickTask(title, todayStr);
    const finalTitle = parsed.title || title.trim();
    const resolvedCategory = normalizeCategoryName(parsed.category ?? category) || 'General';
    addCategory(resolvedCategory);
    const created = await onCreateTask({
      title: finalTitle,
      priority: parsed.priority ?? priority,
      category: resolvedCategory,
      due_date: parsed.due_date !== undefined ? parsed.due_date : dueDate || null,
      is_must_do: mustDoNew,
      recurrence: parsed.recurrence ?? (recurrenceNew || null),
      labels: parsed.labels,
    });
    if (created) {
      setTitle('');
      setMustDoNew(false);
      setRecurrenceNew('');
      setAddStatus('success');
      window.setTimeout(() => setAddStatus('idle'), 1100);
    } else {
      setAddStatus('idle');
    }
  }

  const canDrag = sortBy === 'position' && filter === 'all' && !search.trim();

  function renderTaskRow(
    task: Task,
    opts: { draggable: boolean; sameCategoryOnly?: boolean },
  ) {
    return (
      <TaskRow
        key={task.id}
        task={task}
        todayStr={todayStr}
        trackedSeconds={byTaskSeconds[task.id] ?? 0}
        draggable={opts.draggable}
        onToggleComplete={onToggleComplete}
        onUpdate={onUpdateTask}
        onDelete={onDeleteTask}
        onDragStart={(id) => setDraggedId(id)}
        onDragOver={(overId) => {
          if (!draggedId || draggedId === overId) return;
          if (opts.sameCategoryOnly) {
            if (!canDrag) return;
            const draggedTask = tasks.find((t) => t.id === draggedId);
            const overTask = tasks.find((t) => t.id === overId);
            if (
              !draggedTask ||
              !overTask ||
              draggedTask.category.toLowerCase() !== overTask.category.toLowerCase()
            ) {
              return;
            }
          }
          onReorderTasks(draggedId, overId);
          setDraggedId(overId);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverCategory(null);
        }}
        onSaveImportantPoints={onSaveImportantPoints}
        onCreateFlashcard={onCreateFlashcard}
        categories={allCategories}
        onAddCategory={(name) => {
          addCategory(name);
        }}
        linkedDeadline={findDeadlineForTask(deadlines, deadlineTaskLinks, task.id)}
        onCreateDeadlineForTask={onCreateDeadlineForTask}
        onDeleteDeadline={onDeleteDeadline}
      />
    );
  }

  function renderDoneSection() {
    if ((filter !== 'all' && filter !== 'done') || doneList.length === 0) return null;
    return (
      <div className="pt-2">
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
            {doneList.map((task) => renderTaskRow(task, { draggable: false }))}
          </div>
        )}
      </div>
    );
  }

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
          <ExpandableSearch
            value={search}
            onChange={setSearch}
            placeholder="Search tasks…"
            ariaLabel="Search tasks"
          />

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

          <GlidingTabs
            items={[
              {
                id: 'categories' as const,
                label: (
                  <span className="inline-flex items-center gap-1">
                    <FolderKanban className="w-3.5 h-3.5" aria-hidden="true" />
                    Categories
                  </span>
                ),
              },
              {
                id: 'list' as const,
                label: (
                  <span className="inline-flex items-center gap-1">
                    <List className="w-3.5 h-3.5" aria-hidden="true" />
                    List
                  </span>
                ),
              },
              {
                id: 'board' as const,
                label: (
                  <span className="inline-flex items-center gap-1">
                    <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
                    Status
                  </span>
                ),
              },
            ]}
            activeId={viewMode}
            onChange={(m) => changeViewMode(m)}
            ariaLabel="Task view mode"
            role="group"
            containerClassName="inline-flex rounded-full border border-[var(--line)] bg-[var(--bg)] p-0.5"
            pillClassName="rounded-full bg-[#0b0d12]"
            getTabClassName={(active) =>
              `px-2.5 py-1 rounded-full mono-label text-[11px] transition-colors ${
                active ? 'text-[#d6ff4d] font-semibold' : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`
            }
          />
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

      {/* Add Task Form (supports Todoist-style natural language) */}
      <form onSubmit={handleAdd} className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            ref={titleInputRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder='Quick add… try "Deploy VPC tomorrow p1 #AWS @lab every week"'
            aria-label="New task title"
            className="flex-1 px-4 py-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
          />
          <ProgressActionButton
            status={addStatus}
            idleLabel="Add task"
            loadingLabel="Adding…"
            successLabel="Added"
            idleIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            className="px-5 py-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 shrink-0"
          />
        </div>

        {hasQuickTokens && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] px-1">
            <span className="mono-label text-[10px] text-[var(--mut)]">Parsed:</span>
            {parsedPreview.priority && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 font-mono">
                {parsedPreview.priority}
              </span>
            )}
            {parsedPreview.category && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] font-mono">
                #{parsedPreview.category}
              </span>
            )}
            {parsedPreview.due_date && (
              <span className="px-2 py-0.5 rounded-full bg-[#0a63e8]/15 text-[#0a63e8] dark:text-[#7cc6ff] border border-[#2a93fb]/30 font-mono">
                {parsedPreview.due_date === todayStr ? 'Today' : parsedPreview.due_date}
              </span>
            )}
            {parsedPreview.recurrence && (
              <span className="px-2 py-0.5 rounded-full bg-[#0a63e8]/15 text-[#0a63e8] dark:text-[#7cc6ff] border border-[#2a93fb]/30 inline-flex items-center gap-1 font-mono">
                <Repeat className="w-3 h-3" aria-hidden="true" />
                {formatRecurrenceLabel(parsedPreview.recurrence)}
              </span>
            )}
            {parsedPreview.labels.map((lbl) => (
              <span
                key={lbl}
                className="px-2 py-0.5 rounded-full bg-[#d6ff4d]/25 border border-[#d6ff4d]/50 font-mono"
              >
                @{lbl}
              </span>
            ))}
          </div>
        )}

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

          <div className="inline-flex items-center gap-1">
            <select
              value={allCategories.includes(category) ? category : allCategories[0] ?? 'AWS'}
              onChange={(e) => {
                if (e.target.value === '__add__') {
                  setCategoryManagerOpen(true);
                  return;
                }
                setCategory(e.target.value);
              }}
              aria-label="New task category"
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)]"
            >
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__add__">+ Add category…</option>
            </select>

            <button
              type="button"
              onClick={() => setCategoryManagerOpen((v) => !v)}
              aria-expanded={categoryManagerOpen}
              aria-label="Add or edit categories"
              title="Add or edit categories"
              className={`px-2.5 py-1.5 rounded-full border text-xs inline-flex items-center gap-1 transition ${
                categoryManagerOpen
                  ? 'bg-[#0a63e8] border-[#0a63e8] text-white'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)] hover:border-[var(--mut)]'
              }`}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          </div>

          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="New task due date"
            className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)]"
          />

          <select
            value={recurrenceNew}
            onChange={(e) => setRecurrenceNew(e.target.value)}
            aria-label="New task recurrence"
            className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)]"
          >
            <option value="">No repeat</option>
            <option value="daily">Every day</option>
            <option value="every 3 days">Every 3 days</option>
            <option value="weekdays">Weekdays</option>
            <option value="weekly">Every week</option>
            <option value="monthly">Every month</option>
          </select>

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

        {categoryManagerOpen && (
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5 space-y-3 text-xs origin-top-left cp-menu-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="mono-label text-[var(--mut)]">
                Categories · Click to select, pencil to rename
              </span>
              <button
                type="button"
                onClick={() => setCategoryManagerOpen(false)}
                className="text-[var(--mut)] hover:text-[var(--ink)] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Close
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (addCategory(newCategoryName)) setNewCategoryName('');
                  }
                }}
                placeholder="Add new category (e.g. Docker, Linux, System Design)…"
                aria-label="Add new category"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--gray)] text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[#2a93fb]"
              />
              <button
                type="button"
                onClick={() => {
                  if (addCategory(newCategoryName)) setNewCategoryName('');
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add category
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {allCategories.map((cat) => {
                const isSelected = category === cat;
                const isEditingThis = renamingCat === cat;
                const canDelete = savedCategories.includes(cat) && savedCategories.length > 1;

                if (isEditingThis) {
                  return (
                    <div
                      key={cat}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#2a93fb] bg-[var(--gray)]"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void renameCategory(cat, renameDraft);
                          } else if (e.key === 'Escape') {
                            setRenamingCat(null);
                          }
                        }}
                        className="w-28 bg-transparent text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void renameCategory(cat, renameDraft)}
                        aria-label={`Save rename for ${cat}`}
                        className="text-[#d6ff4d] hover:opacity-80"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingCat(null)}
                        aria-label="Cancel rename"
                        className="text-[var(--mut)] hover:text-[var(--ink)]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={cat}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border transition ${
                      isSelected
                        ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12] font-semibold'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="text-xs"
                    >
                      {cat}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingCat(cat);
                        setRenameDraft(cat);
                      }}
                      aria-label={`Rename ${cat}`}
                      title={`Rename ${cat}`}
                      className={`p-0.5 rounded-full transition ${
                        isSelected
                          ? 'text-[#0b0d12]/70 hover:text-[#0b0d12]'
                          : 'text-[var(--mut)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => removeCategory(cat)}
                        aria-label={`Remove ${cat}`}
                        title={`Remove ${cat}`}
                        className={`p-0.5 rounded-full transition ${
                          isSelected
                            ? 'text-[#0b0d12]/70 hover:text-red-700'
                            : 'text-[var(--mut)] hover:text-red-500'
                        }`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </form>

      {/* Filter Tabs + Category Filter Bar */}
      <div className="flex flex-col gap-2">
        <GlidingTabs
          items={(['all', 'today', 'upcoming', 'overdue', 'done'] as TaskFilter[]).map((f) => ({
            id: f,
            label: f,
          }))}
          activeId={filter}
          onChange={setFilter}
          ariaLabel="Task filters"
          containerClassName="inline-flex flex-wrap gap-1 p-1 rounded-2xl sm:rounded-full border border-[var(--line)] bg-[var(--bg)] self-start"
          pillClassName="rounded-full bg-[#0b0d12] dark:bg-[#d6ff4d]"
          getTabClassName={(active) =>
            `mono-label px-3 py-1 rounded-full transition-colors ${
              active
                ? 'text-[#d6ff4d] dark:text-[#0b0d12] font-semibold'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`
          }
        />

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1 rounded-full mono-label text-[11px] border transition ${
              selectedCategory === 'all'
                ? 'bg-[#0a63e8] border-[#0a63e8] text-white font-semibold'
                : 'bg-[var(--bg)] border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            All Categories
          </button>
          {allCategories.map((cat) => {
            const count = categoryOpenCounts[cat.toLowerCase()] ?? 0;
            const active = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  const next = active ? 'all' : cat;
                  setSelectedCategory(next);
                  if (next !== 'all') setCategory(cat);
                }}
                className={`px-3 py-1 rounded-full mono-label text-[11px] border transition inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0a63e8] border-[#0a63e8] text-white font-semibold'
                    : 'bg-[var(--bg)] border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{cat}</span>
                {count > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[var(--gray)] text-[var(--ink)]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Task Rows, Category Boards, or Kanban Board with Skeleton Handoff */}
      {loading ? (
        <TaskQueueSkeleton />
      ) : viewMode === 'categories' ? (
        <div className="space-y-4 cp-handoff">
          {filter !== 'done' && visibleCategoryGroups.length === 0 && (
            <p className="text-sm text-[var(--mut)] py-6 text-center rounded-2xl border border-dashed border-[var(--line)]">
              No active tasks match this view. Add your own above.
            </p>
          )}

          {filter !== 'done' &&
            visibleCategoryGroups.map((group) => {
              const isCollapsed = Boolean(collapsedCategories[group.category]);
              const isDragTarget = dragOverCategory === group.category;
              return (
                <div
                  key={group.category}
                  onDragOver={(e) => {
                    if (!draggedId) return;
                    e.preventDefault();
                    setDragOverCategory(group.category);
                  }}
                  onDragLeave={() => {
                    if (dragOverCategory === group.category) setDragOverCategory(null);
                  }}
                  onDrop={() => void handleDropIntoCategory(group.category)}
                  className={`rounded-2xl bg-[var(--bg)] border p-3.5 sm:p-4 space-y-2.5 transition ${
                    isDragTarget
                      ? 'border-[#2a93fb] ring-2 ring-[#2a93fb]/25'
                      : 'border-[var(--line)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCategories((prev) => ({
                          ...prev,
                          [group.category]: !prev[group.category],
                        }))
                      }
                      className="inline-flex items-center gap-2 text-left group/hdr"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-[var(--mut)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--mut)]" />
                      )}
                      <FolderKanban className="w-4 h-4 text-[#0a63e8] dark:text-[#7cc6ff]" aria-hidden="true" />
                      <span className="font-semibold text-sm sm:text-base">{group.category}</span>
                      <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)] tabular-nums">
                        {group.tasks.length} open
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => focusAddForCategory(group.category)}
                      className="mono-label text-[10px] px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--gray)] hover:border-[#2a93fb] text-[var(--mut)] hover:text-[var(--ink)] inline-flex items-center gap-1 transition"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      Add to {group.category}
                    </button>
                  </div>

                  {!isCollapsed && (
                    group.tasks.length === 0 ? (
                      <p className="text-xs text-[var(--mut)] py-4 text-center rounded-xl border border-dashed border-[var(--line)]">
                        No open tasks in {group.category}. Click &ldquo;Add to {group.category}&rdquo; or drop a task here.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {group.tasks.map((task) =>
                          renderTaskRow(task, { draggable: true, sameCategoryOnly: true }),
                        )}
                      </div>
                    )
                  )}
                </div>
              );
            })}

          {filter !== 'done' && emptyCategoryNames.length > 0 && (
            <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--bg)]/60 px-3.5 py-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mono-label text-[10px] text-[var(--mut)] mr-1">
                Empty boards (click to add or drop task):
              </span>
              {emptyCategoryNames.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => focusAddForCategory(cat)}
                  onDragOver={(e) => {
                    if (!draggedId) return;
                    e.preventDefault();
                    setDragOverCategory(cat);
                  }}
                  onDragLeave={() => {
                    if (dragOverCategory === cat) setDragOverCategory(null);
                  }}
                  onDrop={() => void handleDropIntoCategory(cat)}
                  className={`px-2.5 py-1 rounded-full border mono-label text-[10px] inline-flex items-center gap-1 transition ${
                    dragOverCategory === cat
                      ? 'border-[#2a93fb] bg-[#0a63e8]/15 text-[#0a63e8] dark:text-[#7cc6ff]'
                      : 'border-[var(--line)] bg-[var(--gray)] text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                  {cat}
                </button>
              ))}
            </div>
          )}

          {renderDoneSection()}
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 cp-handoff">
          {(
            [
              { status: 'todo', label: 'To Do', accent: 'text-[var(--ink)]' },
              { status: 'doing', label: 'Doing', accent: 'text-[#0a63e8] dark:text-[#7cc6ff]' },
              { status: 'done', label: 'Done', accent: 'text-emerald-600 dark:text-[#d6ff4d]' },
            ] as Array<{ status: TaskStatus; label: string; accent: string }>
          ).map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (boardDragId) {
                    if (onSetTaskStatus) onSetTaskStatus(boardDragId, col.status);
                    else onUpdateTask(boardDragId, { status: col.status });
                    setBoardDragId(null);
                  }
                }}
                className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2.5 min-h-[220px]"
              >
                <div className="flex items-center justify-between px-1">
                  <span className={`mono-label text-xs font-semibold ${col.accent}`}>
                    {col.label}
                  </span>
                  <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] text-[var(--mut)]">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-[var(--mut)] py-8 text-center rounded-xl border border-dashed border-[var(--line)]">
                    Drop tasks here
                  </p>
                ) : (
                  <div className="space-y-2">
                    {colTasks.map((t) => {
                      const yt = extractYouTubeLinks(`${t.title}\n${t.notes}`)[0];
                      const subs = t.subtasks ?? [];
                      const subsDone = subs.filter((s) => s.done).length;
                      const rec = formatRecurrenceLabel(t.recurrence);
                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={() => setBoardDragId(t.id)}
                          onDragEnd={() => setBoardDragId(null)}
                          className="rounded-xl border border-[var(--line)] bg-[var(--gray)] p-3 space-y-2 cursor-grab active:cursor-grabbing hover:border-[#2a93fb]/60 transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-xs font-medium leading-snug break-words flex-1 ${
                                t.status === 'done' ? 'line-through opacity-60' : ''
                              }`}
                            >
                              {t.title}
                            </p>
                            {yt && (
                              <a
                                href={yt.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="relative w-14 h-8 rounded-lg overflow-hidden border border-[var(--line)] shrink-0"
                              >
                                <img
                                  src={yt.thumbnailUrl}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                                  <Play className="w-2.5 h-2.5 text-white fill-current" />
                                </span>
                              </a>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span className="mono-label px-1.5 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)]">
                              {t.priority}
                            </span>
                            {t.category && (
                              <span className="mono-label px-1.5 py-0.5 rounded-full bg-[var(--bg)] text-[var(--mut)]">
                                {t.category}
                              </span>
                            )}
                            {t.due_date && (
                              <span className="mono-label px-1.5 py-0.5 rounded-full bg-[var(--bg)] text-[var(--mut)]">
                                {t.due_date === todayStr ? 'Today' : t.due_date}
                              </span>
                            )}
                            {findDeadlineForTask(deadlines, deadlineTaskLinks, t.id) && (
                              <span className="mono-label px-1.5 py-0.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] inline-flex items-center gap-0.5">
                                <CalendarClock className="w-2.5 h-2.5" aria-hidden="true" />
                                DL
                              </span>
                            )}
                            {rec && (
                              <span className="mono-label px-1.5 py-0.5 rounded-full bg-[#0a63e8]/15 text-[#0a63e8] dark:text-[#7cc6ff] inline-flex items-center gap-0.5">
                                <Repeat className="w-2.5 h-2.5" />
                                {rec}
                              </span>
                            )}
                            {subs.length > 0 && (
                              <span className="mono-label px-1.5 py-0.5 rounded-full bg-[var(--bg)] text-[var(--mut)] inline-flex items-center gap-0.5">
                                <CheckSquare className="w-2.5 h-2.5" />
                                {subsDone}/{subs.length}
                              </span>
                            )}
                            {(t.labels ?? []).map((lbl) => (
                              <span
                                key={lbl}
                                className="px-1.5 py-0.5 rounded-full bg-[#d6ff4d]/25 font-mono"
                              >
                                @{lbl}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--line)]">
                            <div className="flex gap-1">
                              {(['todo', 'doing', 'done'] as TaskStatus[])
                                .filter((s) => s !== t.status)
                                .map((nextS) => (
                                  <button
                                    key={nextS}
                                    type="button"
                                    onClick={() => {
                                      if (onSetTaskStatus) onSetTaskStatus(t.id, nextS);
                                      else onUpdateTask(t.id, { status: nextS });
                                    }}
                                    className="px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] hover:border-[#2a93fb] mono-label text-[9px]"
                                  >
                                    → {nextS}
                                  </button>
                                ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => onToggleComplete(t.id)}
                              className="mono-label text-[9px] text-[#0a63e8] dark:text-[#7cc6ff] hover:underline"
                            >
                              {t.status === 'done' ? 'Reopen' : 'Complete'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2 cp-handoff">
          {filter !== 'done' && activeList.length === 0 && (
            <p className="text-sm text-[var(--mut)] py-6 text-center rounded-2xl border border-dashed border-[var(--line)]">
              No active tasks match this view. Add your own above.
            </p>
          )}

          {filter !== 'done' &&
            activeList.map((task) => renderTaskRow(task, { draggable: canDrag }))}

          {renderDoneSection()}
        </div>
      )}
    </div>
  );
}
