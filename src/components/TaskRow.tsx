import { useState, type KeyboardEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  GripVertical,
  Pin,
  Trash2,
} from 'lucide-react';
import { formatStudyDuration } from '../lib/dates';
import type { Task, TaskPriority } from '../types';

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
}

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  high: 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30',
  medium: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  low: 'bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/25',
};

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
}: Props) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [expanded, setExpanded] = useState(false);
  const [draftNotes, setDraftNotes] = useState(task.notes);

  const isDone = task.status === 'done';
  const isOverdue = Boolean(!isDone && task.due_date && task.due_date < todayStr);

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
      <div className="flex items-start gap-2.5">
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
          className="cp-check mt-0.5 text-[var(--ink)]"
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
              className={`mono-label text-[10px] px-2 py-0.5 rounded-full border ${
                PRIORITY_STYLE[task.priority]
              }`}
            >
              {task.priority}
            </span>

            {task.category && (
              <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)]">
                {task.category}
              </span>
            )}

            {task.due_date && (
              <span
                className={`mono-label text-[10px] px-2 py-0.5 rounded-full border ${
                  isOverdue
                    ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/40'
                    : 'bg-[var(--gray)] text-[var(--mut)] border-[var(--line)]'
                }`}
              >
                {task.due_date === todayStr ? 'Today' : task.due_date}
              </span>
            )}

            {trackedSeconds > 0 && (
              <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[#d6ff4d]/30 text-[var(--ink)] inline-flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                {formatStudyDuration(trackedSeconds)}
              </span>
            )}

            {task.notes && !expanded && (
              <span className="text-xs text-[var(--mut)] truncate max-w-[220px]">
                · {task.notes}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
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
            <input
              type="text"
              defaultValue={task.category}
              onBlur={(e) => {
                const v = e.target.value.trim() || 'General';
                if (v !== task.category) onUpdate(task.id, { category: v });
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)]"
            />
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

          <div className="sm:col-span-3">
            <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">Notes</label>
            <textarea
              rows={2}
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              onBlur={() => {
                if (draftNotes !== task.notes) onUpdate(task.id, { notes: draftNotes });
              }}
              placeholder="Add steps, commands, or links…"
              className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}
