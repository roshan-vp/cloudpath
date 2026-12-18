import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import {
  BookmarkPlus,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  GripVertical,
  Layers,
  Pin,
  Play,
  Plus,
  Repeat,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatCountdown, formatStudyDuration } from '../lib/dates';
import {
  DEFAULT_TASK_CATEGORIES,
  mergeTaskCategories,
  normalizeCategoryName,
} from '../lib/taskCategories';
import { formatRecurrenceLabel } from '../lib/todoistParser';
import { extractUrls, extractYouTubeLinks } from '../lib/youtube';
import {
  extractYouTubeToLearningLab,
  type YouTubeExtractionResult,
} from '../lib/youtubeExtract';
import type { Deadline, Subtask, Task, TaskPriority } from '../types';

interface Props {
  task: Task;
  todayStr: string;
  trackedSeconds: number;
  draggable: boolean;
  onToggleComplete: (id: string) => void;
  onUpdate: (id: string, patch: Partial<Task>) => Promise<boolean>;
  onDelete: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragOver: (id: string) => void;
  onDragEnd: () => void;
  onSaveImportantPoints?: (topic: string, recallText: string) => Promise<unknown>;
  onCreateFlashcard?: (input: {
    front: string;
    back: string;
    tags?: string[];
  }) => Promise<unknown>;
  categories?: string[];
  onAddCategory?: (name: string) => void;
  linkedDeadline?: Deadline | null;
  onCreateDeadlineForTask?: (task: Task) => Promise<void>;
  onDeleteDeadline?: (deadlineId: string) => Promise<void>;
}

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  high: 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30',
  medium: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  low: 'bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/25',
};

function loadDraftPoints(taskId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`cloudpath:task-points:${taskId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function TaskRow({
  task,
  todayStr,
  trackedSeconds,
  draggable,
  onToggleComplete,
  onUpdate,
  onDelete,
  onDragStart,
  onDragOver,
  onDragEnd,
  onSaveImportantPoints,
  onCreateFlashcard,
  categories,
  onAddCategory,
  linkedDeadline = null,
  onCreateDeadlineForTask,
  onDeleteDeadline,
}: Props) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [expanded, setExpanded] = useState(false);
  const [draftNotes, setDraftNotes] = useState(task.notes);
  const [points, setPoints] = useState<string[]>(() => loadDraftPoints(task.id));
  const [newPoint, setNewPoint] = useState('');
  const [savingPoints, setSavingPoints] = useState(false);
  const [extractingYt, setExtractingYt] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [ytExtract, setYtExtract] = useState<YouTubeExtractionResult | null>(null);
  const [selectedPoints, setSelectedPoints] = useState<boolean[]>([]);
  const [selectedCards, setSelectedCards] = useState<boolean[]>([]);
  const [savingExtract, setSavingExtract] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');
  const [labelsDraft, setLabelsDraft] = useState((task.labels ?? []).join(', '));
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');

  const categoryOptions = useMemo(
    () =>
      mergeTaskCategories(
        categories ?? [...DEFAULT_TASK_CATEGORIES],
        task.category ? [task.category] : [],
      ),
    [categories, task.category],
  );

  const subtasks = task.subtasks ?? [];
  const subtasksDoneCount = subtasks.filter((s) => s.done).length;
  const recurrenceLabel = formatRecurrenceLabel(task.recurrence);

  const isDone = task.status === 'done';
  const isOverdue = Boolean(!isDone && task.due_date && task.due_date < todayStr);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!linkedDeadline || isDone) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [linkedDeadline, isDone]);

  const linkedCountdown = useMemo(
    () => (linkedDeadline && !isDone ? formatCountdown(linkedDeadline.target_at, nowMs) : null),
    [linkedDeadline, isDone, nowMs],
  );

  useEffect(() => {
    try {
      const key = `cloudpath:task-points:${task.id}`;
      if (points.length === 0) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(points));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [task.id, points]);

  const activeText = `${task.title}\n${expanded ? draftNotes : task.notes}`;
  const youtubeLinks = useMemo(() => extractYouTubeLinks(activeText), [activeText]);
  const allUrls = useMemo(
    () => extractUrls(expanded ? draftNotes : task.notes),
    [expanded, draftNotes, task.notes],
  );
  const nonYoutubeUrls = useMemo(
    () => allUrls.filter((u) => !youtubeLinks.some((yt) => yt.url === u)),
    [allUrls, youtubeLinks],
  );

  async function commitTitle() {
    setEditingTitle(false);
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setDraftTitle(task.title);
      return;
    }
    if (trimmed !== task.title) {
      await onUpdate(task.id, { title: trimmed });
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitTitle();
    } else if (e.key === 'Escape') {
      setDraftTitle(task.title);
      setEditingTitle(false);
    }
  }

  function handleAddPoint() {
    const clean = newPoint.trim();
    if (!clean) return;
    setPoints((prev) => [...prev, clean]);
    setNewPoint('');
  }

  async function handleSaveAllPoints() {
    if (!onSaveImportantPoints || points.length === 0) return;
    setSavingPoints(true);
    const bullets = points.map((p) => `- ${p}`).join('\n');
    const ytSuffix =
      youtubeLinks.length > 0 ? `\n\nSource: ${youtubeLinks[0].url}` : '';
    const saved = await onSaveImportantPoints(task.title, `${bullets}${ytSuffix}`);
    setSavingPoints(false);
    if (saved) {
      setPoints([]);
    }
  }

  async function handlePointToCard(point: string) {
    if (!onCreateFlashcard) return;
    await onCreateFlashcard({
      front: `${task.title}: key concept`,
      back: point,
      tags: [task.category.toLowerCase(), 'important-point'].filter(Boolean),
    });
  }

  async function handleExtractFromYouTube() {
    if (youtubeLinks.length === 0 || extractingYt) return;
    setExpanded(true);
    setExtractingYt(true);
    setExtractError(null);
    try {
      const result = await extractYouTubeToLearningLab({
        url: youtubeLinks[0].url,
        taskTitle: task.title,
        category: task.category,
      });
      setYtExtract(result);
      setSelectedPoints(result.importantPoints.map(() => true));
      setSelectedCards(result.flashcards.map(() => true));
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'YouTube extraction failed.');
    } finally {
      setExtractingYt(false);
    }
  }

  async function handleSaveExtracted() {
    if (!ytExtract) return;
    setSavingExtract(true);
    try {
      const chosenPts = ytExtract.importantPoints.filter((_, i) => selectedPoints[i]);
      const chosenCards = ytExtract.flashcards.filter((_, i) => selectedCards[i]);

      if (onSaveImportantPoints && chosenPts.length > 0) {
        const bullets = chosenPts.map((p) => `- ${p}`).join('\n');
        const metaLine = ytExtract.authorName
          ? `\n\nSource: ${ytExtract.videoTitle} (${ytExtract.authorName}) — ${ytExtract.videoUrl}`
          : `\n\nSource: ${ytExtract.videoUrl}`;
        await onSaveImportantPoints(ytExtract.topic || task.title, `${bullets}${metaLine}`);
      }

      if (onCreateFlashcard) {
        for (const card of chosenCards) {
          await onCreateFlashcard({
            front: card.front,
            back: card.back,
            tags:
              card.tags.length > 0
                ? card.tags
                : [task.category.toLowerCase(), 'youtube'].filter(Boolean),
          });
        }
      }

      setYtExtract(null);
    } finally {
      setSavingExtract(false);
    }
  }

  return (
    <div
      draggable={draggable && !editingTitle}
      onDragStart={() => onDragStart(task.id)}
      onDragOver={(e) => {
        if (!draggable) return;
        e.preventDefault();
        onDragOver(task.id);
      }}
      onDragEnd={onDragEnd}
      className={`group rounded-2xl border px-3.5 py-3 transition ${
        isDone
          ? 'bg-[var(--gray)]/50 border-[var(--line)] opacity-75'
          : 'bg-[var(--bg)] border-[var(--line)] hover:border-[#2a93fb]/60'
      }`}
    >
      <div className="flex flex-wrap sm:flex-nowrap items-start gap-2.5">
        {draggable && (
          <span
            className="mt-1 cursor-grab text-[var(--mut)] opacity-50 group-hover:opacity-100 shrink-0"
            title="Drag to reorder"
            aria-hidden="true"
          >
            <GripVertical className="w-4 h-4" />
          </span>
        )}

        <input
          type="checkbox"
          checked={isDone}
          onChange={() => onToggleComplete(task.id)}
          aria-label={`Mark "${task.title}" as ${isDone ? 'incomplete' : 'complete'}`}
          className="cp-check mt-0.5 text-[var(--ink)] shrink-0"
        />

        <div className="flex-1 min-w-0">
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={handleTitleKeyDown}
              aria-label="Edit task title"
              className="w-full px-2 py-0.5 rounded-lg border border-[#2a93fb] bg-[var(--gray)] text-sm font-medium"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftTitle(task.title);
                setEditingTitle(true);
              }}
              title="Click to edit title"
              className={`text-left w-full text-sm font-medium break-words hover:text-[#0a63e8] dark:hover:text-[#7cc6ff] ${
                isDone ? 'line-through opacity-60' : ''
              }`}
            >
              {task.title}
            </button>
          )}

          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span
              className={`mono-label text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap ${
                PRIORITY_STYLE[task.priority]
              }`}
            >
              {task.priority}
            </span>

            {task.category && (
              <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)] whitespace-nowrap">
                {task.category}
              </span>
            )}

            {task.due_date && (
              <span
                className={`mono-label text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap ${
                  isOverdue
                    ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/40'
                    : 'bg-[var(--gray)] text-[var(--mut)] border-[var(--line)]'
                }`}
              >
                {task.due_date === todayStr ? 'Today' : task.due_date}
              </span>
            )}

            {linkedDeadline && linkedCountdown && (
              <span
                title={`Linked countdown: ${linkedDeadline.title}`}
                className={`mono-label text-[10px] px-2 py-0.5 rounded-full border inline-flex items-center gap-1 whitespace-nowrap font-mono tabular-nums ${
                  linkedCountdown.expired
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                    : 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12] dark:border-[#d6ff4d]/35'
                }`}
              >
                <CalendarClock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                {linkedCountdown.expired
                  ? 'Deadline reached'
                  : `${linkedCountdown.days > 0 ? `${linkedCountdown.days}d ` : ''}${linkedCountdown.hms}`}
              </span>
            )}

            {recurrenceLabel && (
              <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[#0a63e8]/10 text-[#0a63e8] dark:text-[#7cc6ff] border border-[#2a93fb]/30 inline-flex items-center gap-1 whitespace-nowrap">
                <Repeat className="w-2.5 h-2.5" aria-hidden="true" />
                {recurrenceLabel}
              </span>
            )}

            {subtasks.length > 0 && (
              <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)] inline-flex items-center gap-1 whitespace-nowrap">
                <CheckSquare className="w-2.5 h-2.5" aria-hidden="true" />
                {subtasksDoneCount}/{subtasks.length}
              </span>
            )}

            {(task.labels ?? []).map((lbl) => (
              <span
                key={lbl}
                className="text-[10px] px-2 py-0.5 rounded-full bg-[#d6ff4d]/20 text-[var(--ink)] border border-[#d6ff4d]/40 font-mono"
              >
                @{lbl}
              </span>
            ))}

            {trackedSeconds > 0 && (
              <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[#d6ff4d]/30 text-[var(--ink)] inline-flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                {formatStudyDuration(trackedSeconds)}
              </span>
            )}

            {!expanded &&
              youtubeLinks.map((yt) => (
                <a
                  key={yt.videoId}
                  href={yt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-300 border border-red-500/25 hover:bg-red-500/20 transition"
                >
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  YouTube
                </a>
              ))}

            {!expanded &&
              nonYoutubeUrls.slice(0, 2).map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#0a63e8] dark:text-[#7cc6ff] hover:underline truncate max-w-[180px]"
                >
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  {url.replace(/^https?:\/\//, '')}
                </a>
              ))}

            {task.notes && !expanded && youtubeLinks.length === 0 && nonYoutubeUrls.length === 0 && (
              <span className="text-xs text-[var(--mut)] truncate max-w-[220px]">
                · {task.notes}
              </span>
            )}
          </div>
        </div>

        {/* Right Side (stacks below on mobile so title & badges stay readable): YouTube Thumbnail(s) + Action Buttons */}
        <div className="w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-7 sm:pl-0 pt-1 sm:pt-0 sm:shrink-0">
          {youtubeLinks.length > 0 && (
            <div className="flex items-center gap-1.5">
              {youtubeLinks.slice(0, 2).map((yt) => (
                <a
                  key={yt.videoId}
                  href={yt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Watch on YouTube (${yt.url})`}
                  aria-label={`Open YouTube video for ${task.title}`}
                  className="relative w-24 h-[54px] rounded-xl overflow-hidden border border-[var(--line)] hover:border-[#2a93fb] shrink-0 group/yt transition shadow-sm"
                >
                  <img
                    src={yt.thumbnailUrl}
                    alt={`YouTube thumbnail for ${task.title}`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover/yt:scale-105 transition-transform"
                  />
                  <span className="absolute inset-0 bg-black/25 group-hover/yt:bg-black/10 flex items-center justify-center transition">
                    <span className="w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow">
                      <Play className="w-3 h-3 fill-current ml-0.5" aria-hidden="true" />
                    </span>
                  </span>
                </a>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
            {youtubeLinks.length > 0 && onSaveImportantPoints && (
            <button
              type="button"
              disabled={extractingYt}
              onClick={handleExtractFromYouTube}
              title="Extract important points & flashcards from YouTube into Learning Lab"
              aria-label="AI extract from YouTube"
              className="px-2.5 py-1.5 rounded-full bg-[#0a63e8] text-white mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-110 disabled:opacity-50 shrink-0"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">{extractingYt ? 'Extracting…' : 'Extract'}</span>
            </button>
          )}

          {!isDone && (
            <button
              type="button"
              onClick={() => onUpdate(task.id, { is_must_do: !task.is_must_do })}
              aria-label={task.is_must_do ? 'Remove from Today top 3' : 'Pin to Today top 3'}
              aria-pressed={task.is_must_do}
              title="Pin to Today's Top 3"
              className={`p-1.5 rounded-full transition ${
                task.is_must_do
                  ? 'bg-[#d6ff4d] text-[#0b0d12]'
                  : 'row-actions text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--gray)]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}

          {!isDone && (linkedDeadline && onDeleteDeadline ? (
            <button
              type="button"
              onClick={() => void onDeleteDeadline(linkedDeadline.id)}
              aria-label={`Remove live deadline for "${task.title}"`}
              aria-pressed={true}
              title="Remove linked live deadline"
              className="p-1.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] dark:border dark:border-[#d6ff4d]/40 transition"
            >
              <CalendarClock className="w-3.5 h-3.5" />
            </button>
          ) : onCreateDeadlineForTask ? (
            <button
              type="button"
              onClick={() => void onCreateDeadlineForTask(task)}
              aria-label={`Set live deadline countdown for "${task.title}"`}
              title="Link to live hero countdown"
              className="row-actions p-1.5 rounded-full text-[var(--mut)] hover:text-[#0a63e8] dark:hover:text-[#7cc6ff] hover:bg-[var(--gray)] transition"
            >
              <CalendarClock className="w-3.5 h-3.5" />
            </button>
          ) : null)}

          {onSaveImportantPoints && (
            <button
              type="button"
              onClick={() => {
                setDraftNotes(task.notes);
                setExpanded(true);
              }}
              aria-label="Collect important points for Learning Lab"
              title="Collect important points → Learning Lab"
              className={`relative p-1.5 rounded-full transition ${
                points.length > 0
                  ? 'bg-[#0a63e8]/15 text-[#0a63e8] dark:text-[#7cc6ff]'
                  : 'row-actions text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--gray)]'
              }`}
            >
              <BookmarkPlus className="w-4 h-4" />
              {points.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] text-[9px] font-bold flex items-center justify-center">
                  {points.length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDraftNotes(task.notes);
              setExpanded((v) => !v);
            }}
            aria-label={expanded ? 'Collapse task details' : 'Edit task details'}
            aria-expanded={expanded}
            className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--gray)]"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => onDelete(task.id)}
            aria-label={`Delete "${task.title}"`}
            className="row-actions p-1.5 rounded-full text-[var(--mut)] hover:text-red-500 hover:bg-red-500/10"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div>
            <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">Priority</label>
            <select
              value={task.priority}
              onChange={(e) =>
                onUpdate(task.id, { priority: e.target.value as TaskPriority })
              }
              className="w-full px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)]"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <div>
            <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">Category</label>
            {addingCategory ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newCategoryDraft}
                  onChange={(e) => setNewCategoryDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const clean = normalizeCategoryName(newCategoryDraft);
                      if (clean) {
                        onAddCategory?.(clean);
                        onUpdate(task.id, { category: clean });
                      }
                      setAddingCategory(false);
                      setNewCategoryDraft('');
                    } else if (e.key === 'Escape') {
                      setAddingCategory(false);
                      setNewCategoryDraft('');
                    }
                  }}
                  placeholder="New category..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-[#2a93fb] bg-[var(--gray)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = normalizeCategoryName(newCategoryDraft);
                    if (clean) {
                      onAddCategory?.(clean);
                      onUpdate(task.id, { category: clean });
                    }
                    setAddingCategory(false);
                    setNewCategoryDraft('');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0a63e8] text-white mono-label text-[10px]"
                >
                  Save
                </button>
              </div>
            ) : (
              <select
                value={task.category || 'General'}
                onChange={(e) => {
                  if (e.target.value === '__add__') {
                    setAddingCategory(true);
                    setNewCategoryDraft('');
                    return;
                  }
                  onUpdate(task.id, { category: e.target.value });
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)]"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__add__">+ Add category…</option>
              </select>
            )}
          </div>

          <div>
            <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">Due date</label>
            <input
              type="date"
              value={task.due_date ?? ''}
              onChange={(e) => onUpdate(task.id, { due_date: e.target.value || null })}
              className="w-full px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)]"
            />
          </div>

          <div>
            <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">Repeat</label>
            <select
              value={task.recurrence ?? ''}
              onChange={(e) => onUpdate(task.id, { recurrence: e.target.value || null })}
              className="w-full px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)]"
            >
              <option value="">No repeat</option>
              <option value="daily">Every day</option>
              <option value="every 3 days">Every 3 days</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
              <option value="mon,wed,fri">Mon / Wed / Fri</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">
              Labels (comma separated)
            </label>
            <input
              type="text"
              value={labelsDraft}
              onChange={(e) => setLabelsDraft(e.target.value)}
              onBlur={() => {
                const parsed = Array.from(
                  new Set(
                    labelsDraft
                      .split(',')
                      .map((s) => s.trim().replace(/^@/, '').toLowerCase())
                      .filter(Boolean),
                  ),
                );
                onUpdate(task.id, { labels: parsed });
              }}
              placeholder="lab, video, deep-work"
              className="w-full px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)]"
            />
          </div>

          {/* Sub-tasks checklist */}
          <div className="sm:col-span-3 rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="mono-label text-[10px] text-[var(--mut)] flex items-center gap-1">
                <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                Sub-tasks ({subtasksDoneCount}/{subtasks.length})
              </span>
              {subtasks.length > 0 && (
                <div className="w-24 h-1.5 rounded-full bg-[var(--bg)] overflow-hidden">
                  <div
                    className="h-full bg-[#d6ff4d] transition-all"
                    style={{
                      width: `${Math.round((subtasksDoneCount / subtasks.length) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>

            {subtasks.length > 0 && (
              <div className="space-y-1">
                {subtasks.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg)] border border-[var(--line)] px-2.5 py-1.5"
                  >
                    <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sub.done}
                        onChange={() => {
                          const next = subtasks.map((s) =>
                            s.id === sub.id ? { ...s, done: !s.done } : s,
                          );
                          onUpdate(task.id, { subtasks: next });
                        }}
                        className="cp-check !w-4 !h-4"
                      />
                      <span className={`truncate ${sub.done ? 'line-through opacity-55' : ''}`}>
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate(task.id, {
                          subtasks: subtasks.filter((s) => s.id !== sub.id),
                        })
                      }
                      aria-label={`Delete sub-task ${sub.title}`}
                      className="p-0.5 rounded-full text-[var(--mut)] hover:text-red-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1.5">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const clean = newSubtask.trim();
                    if (!clean) return;
                    const item: Subtask = {
                      id:
                        typeof crypto !== 'undefined' && crypto.randomUUID
                          ? crypto.randomUUID()
                          : `${Date.now()}`,
                      title: clean,
                      done: false,
                    };
                    onUpdate(task.id, { subtasks: [...subtasks, item] });
                    setNewSubtask('');
                  }
                }}
                placeholder="Add a sub-task and press Enter…"
                className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newSubtask.trim();
                  if (!clean) return;
                  const item: Subtask = {
                    id:
                      typeof crypto !== 'undefined' && crypto.randomUUID
                        ? crypto.randomUUID()
                        : `${Date.now()}`,
                    title: clean,
                    done: false,
                  };
                  onUpdate(task.id, { subtasks: [...subtasks, item] });
                  setNewSubtask('');
                }}
                className="px-3 py-1.5 rounded-full bg-[#0b0d12] text-white dark:bg-white dark:text-[#0b0d12] mono-label text-[10px] inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                Add
              </button>
            </div>
          </div>

          <div className="sm:col-span-3 space-y-2">
            <label className="mono-label text-[10px] text-[var(--mut)] block">Notes & Links</label>
            <textarea
              rows={2}
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              onBlur={() => {
                if (draftNotes !== task.notes) onUpdate(task.id, { notes: draftNotes });
              }}
              placeholder="Add steps, commands, or YouTube links…"
              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />

            {allUrls.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {allUrls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--gray)] text-[#0a63e8] dark:text-[#7cc6ff] hover:border-[#2a93fb] text-[11px] break-all"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {url}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Collect Important Points → Learning Lab */}
          {onSaveImportantPoints && (
            <div className="sm:col-span-3 rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="mono-label text-[10px] text-[#0a63e8] dark:text-[#7cc6ff] flex items-center gap-1">
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Collect Important Points → Learning Lab
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {youtubeLinks.length > 0 && (
                    <button
                      type="button"
                      disabled={extractingYt}
                      onClick={handleExtractFromYouTube}
                      className="px-3 py-1 rounded-full bg-[#0a63e8] text-white mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-110 disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      {extractingYt ? 'Extracting video…' : 'AI Extract from YouTube'}
                    </button>
                  )}
                  {points.length > 0 && (
                    <button
                      type="button"
                      disabled={savingPoints}
                      onClick={handleSaveAllPoints}
                      className="px-3 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-95 disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" aria-hidden="true" />
                      {savingPoints ? 'Saving…' : `Save ${points.length} to Learning Lab`}
                    </button>
                  )}
                </div>
              </div>

              {extractError && (
                <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                  {extractError}
                </p>
              )}

              {ytExtract && (
                <div className="rounded-xl bg-[var(--bg)] border border-[#2a93fb]/50 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="mono-label text-[10px] text-[#0a63e8] dark:text-[#7cc6ff] block">
                        Extracted for Learning Lab ·{' '}
                        {ytExtract.hasTranscript ? 'From transcript' : 'From video title & topic'}
                      </span>
                      <p className="font-semibold text-xs">
                        {ytExtract.videoTitle}
                        {ytExtract.authorName ? ` · ${ytExtract.authorName}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setYtExtract(null)}
                      aria-label="Dismiss extracted preview"
                      className="p-1 rounded-full text-[var(--mut)] hover:text-[var(--ink)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {ytExtract.importantPoints.length > 0 && (
                    <div className="space-y-1">
                      <span className="mono-label text-[10px] text-[var(--mut)] block">
                        Important Points
                      </span>
                      {ytExtract.importantPoints.map((pt, idx) => (
                        <label key={idx} className="flex items-start gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedPoints[idx])}
                            onChange={(e) =>
                              setSelectedPoints((prev) =>
                                prev.map((v, i) => (i === idx ? e.target.checked : v)),
                              )
                            }
                            className="mt-0.5"
                          />
                          <span>{pt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {ytExtract.flashcards.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-[var(--line)]">
                      <span className="mono-label text-[10px] text-[var(--mut)] block">
                        Suggested Flashcards
                      </span>
                      {ytExtract.flashcards.map((card, idx) => (
                        <label
                          key={idx}
                          className="flex items-start gap-2 text-xs cursor-pointer rounded-lg bg-[var(--gray)] p-2"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(selectedCards[idx])}
                            onChange={(e) =>
                              setSelectedCards((prev) =>
                                prev.map((v, i) => (i === idx ? e.target.checked : v)),
                              )
                            }
                            className="mt-0.5"
                          />
                          <div className="space-y-0.5">
                            <p className="font-medium">Q: {card.front}</p>
                            <p className="text-[var(--mut)]">A: {card.back}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingExtract}
                      onClick={handleSaveExtracted}
                      className="px-4 py-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-[10px] font-semibold inline-flex items-center gap-1 hover:brightness-95 disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" aria-hidden="true" />
                      {savingExtract ? 'Adding…' : 'Add Selected to Learning Lab'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newPoint}
                  onChange={(e) => setNewPoint(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPoint();
                    }
                  }}
                  placeholder="Type a key takeaway from this video or chapter and press Enter…"
                  className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddPoint}
                  className="px-3 py-1.5 rounded-full bg-[#0b0d12] text-white dark:bg-white dark:text-[#0b0d12] mono-label text-[10px] inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  Add
                </button>
              </div>

              {points.length > 0 && (
                <ul className="space-y-1.5">
                  {points.map((pt, idx) => (
                    <li
                      key={`${idx}-${pt.slice(0, 12)}`}
                      className="flex items-start justify-between gap-2 rounded-xl bg-[var(--bg)] border border-[var(--line)] px-3 py-2 text-xs"
                    >
                      <span className="flex-1 break-words">• {pt}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {onCreateFlashcard && (
                          <button
                            type="button"
                            onClick={() => handlePointToCard(pt)}
                            title="Create a flashcard in Learning Lab from this point"
                            className="px-2 py-0.5 rounded-full border border-[var(--line)] hover:border-[#2a93fb] mono-label text-[9px] inline-flex items-center gap-1"
                          >
                            <Layers className="w-2.5 h-2.5" aria-hidden="true" />
                            Card
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPoints((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove point"
                          className="p-0.5 rounded-full text-[var(--mut)] hover:text-red-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
