import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatLocalDate } from '../lib/dates';
import { computeNextDueDate } from '../lib/todoistParser';
import type { Subtask, Task, TaskPriority, TaskStatus, ToastItem } from '../types';

export interface CreateTaskInput {
  title: string;
  notes?: string;
  priority?: TaskPriority;
  category?: string;
  due_date?: string | null;
  is_must_do?: boolean;
  recurrence?: string | null;
  labels?: string[];
  subtasks?: Subtask[];
}

type TaskExtras = {
  recurrence?: string | null;
  labels?: string[];
  subtasks?: Subtask[];
};

const EXTRAS_KEY = 'cloudpath:task-extras';

function readLocalExtras(): Record<string, TaskExtras> {
  try {
    const raw = window.localStorage.getItem(EXTRAS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, TaskExtras>) : {};
  } catch {
    return {};
  }
}

function writeLocalExtra(taskId: string, patch: TaskExtras) {
  try {
    const all = readLocalExtras();
    all[taskId] = { ...all[taskId], ...patch };
    window.localStorage.setItem(EXTRAS_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

function isMissingColumnErr(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message ?? '').toLowerCase();
  return (
    err.code === 'PGRST204' ||
    err.code === '42703' ||
    msg.includes('subtasks') ||
    msg.includes('recurrence') ||
    msg.includes('labels')
  );
}

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export function useTasks(userId: string | undefined, showToast: ShowToastFn) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const pendingDeletesRef = useRef<Record<string, number>>({});

  const fetchTasks = useCallback(async () => {
    if (!userId) {
      setTasks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .order('position', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      showToast({ message: `Failed to load tasks: ${error.message}`, variant: 'error' });
    } else {
      const localExtras = readLocalExtras();
      const normalized = ((data ?? []) as Task[]).map((t) => {
        const ex = localExtras[t.id];
        return {
          ...t,
          recurrence: t.recurrence ?? ex?.recurrence ?? null,
          labels: Array.isArray(t.labels) ? t.labels : ex?.labels ?? [],
          subtasks: Array.isArray(t.subtasks) ? t.subtasks : ex?.subtasks ?? [],
        };
      });
      setTasks(normalized);
    }
    setLoading(false);
  }, [userId, showToast]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  useEffect(() => {
    return () => {
      Object.values(pendingDeletesRef.current).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<Task | null> => {
      if (!userId) return null;
      const cleanTitle = input.title.trim().slice(0, 240);
      if (!cleanTitle) return null;

      if (input.is_must_do) {
        const mustDoCount = tasks.filter((t) => t.is_must_do && t.status !== 'done').length;
        if (mustDoCount >= 3) {
          showToast({
            message: 'Today focus is capped at 3 must-do tasks. Added to your main list instead.',
            variant: 'info',
          });
          input = { ...input, is_must_do: false };
        }
      }

      const maxPos = tasks.reduce((max, t) => Math.max(max, t.position), -1);
      const tempId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `temp-${Date.now()}`;

      const optimistic: Task = {
        id: tempId,
        user_id: userId,
        title: cleanTitle,
        notes: (input.notes ?? '').trim(),
        status: 'todo',
        priority: input.priority ?? 'medium',
        category: (input.category ?? 'General').trim() || 'General',
        due_date: input.due_date ?? null,
        position: maxPos + 1,
        is_must_do: Boolean(input.is_must_do),
        recurrence: input.recurrence ?? null,
        labels: input.labels ?? [],
        subtasks: input.subtasks ?? [],
        completed_at: null,
        created_at: new Date().toISOString(),
      };

      setTasks((prev) => [...prev, optimistic]);

      const baseInsert = {
        id: tempId,
        title: optimistic.title,
        notes: optimistic.notes,
        status: optimistic.status,
        priority: optimistic.priority,
        category: optimistic.category,
        due_date: optimistic.due_date,
        position: optimistic.position,
        is_must_do: optimistic.is_must_do,
      };

      const hasExtras =
        Boolean(optimistic.recurrence) ||
        (optimistic.labels?.length ?? 0) > 0 ||
        (optimistic.subtasks?.length ?? 0) > 0;

      const insertPayload = hasExtras
        ? {
            ...baseInsert,
            recurrence: optimistic.recurrence,
            labels: optimistic.labels,
            subtasks: optimistic.subtasks,
          }
        : baseInsert;

      let { data, error } = await supabase
        .from('tasks')
        .insert(insertPayload)
        .select('*')
        .single();

      if (error && hasExtras && isMissingColumnErr(error)) {
        writeLocalExtra(tempId, {
          recurrence: optimistic.recurrence,
          labels: optimistic.labels,
          subtasks: optimistic.subtasks,
        });
        const retry = await supabase.from('tasks').insert(baseInsert).select('*').single();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        setTasks((prev) => prev.filter((t) => t.id !== tempId));
        showToast({ message: `Could not add task: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = {
        ...(data as Task),
        recurrence: (data as Task).recurrence ?? optimistic.recurrence ?? null,
        labels: Array.isArray((data as Task).labels)
          ? (data as Task).labels
          : optimistic.labels ?? [],
        subtasks: Array.isArray((data as Task).subtasks)
          ? (data as Task).subtasks
          : optimistic.subtasks ?? [],
      };
      setTasks((prev) => prev.map((t) => (t.id === tempId ? saved : t)));
      return saved;
    },
    [userId, tasks, showToast],
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>): Promise<boolean> => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return false;

      if (patch.is_must_do === true && !existing.is_must_do) {
        const currentMustDo = tasks.filter((t) => t.is_must_do && t.status !== 'done').length;
        if (currentMustDo >= 3) {
          showToast({
            message: 'Today focus limit is 3 must-do tasks. Finish or unpin one first.',
            variant: 'info',
          });
          return false;
        }
      }

      const nextPatch: Partial<Task> = { ...patch };
      if (typeof nextPatch.title === 'string') {
        nextPatch.title = nextPatch.title.trim().slice(0, 240);
        if (!nextPatch.title) return false;
      }

      const snapshot = existing;
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...nextPatch } : t)));

      let { error } = await supabase.from('tasks').update(nextPatch).eq('id', id);
      if (error && isMissingColumnErr(error)) {
        writeLocalExtra(id, {
          ...(nextPatch.recurrence !== undefined ? { recurrence: nextPatch.recurrence } : {}),
          ...(nextPatch.labels !== undefined ? { labels: nextPatch.labels } : {}),
          ...(nextPatch.subtasks !== undefined ? { subtasks: nextPatch.subtasks } : {}),
        });
        const { recurrence: _r, labels: _l, subtasks: _s, ...corePatch } = nextPatch;
        if (Object.keys(corePatch).length === 0) {
          return true;
        }
        const retry = await supabase.from('tasks').update(corePatch).eq('id', id);
        error = retry.error;
      }
      if (error) {
        setTasks((prev) => prev.map((t) => (t.id === id ? snapshot : t)));
        showToast({ message: `Update failed: ${error.message}`, variant: 'error' });
        return false;
      }
      return true;
    },
    [tasks, showToast],
  );

  const toggleComplete = useCallback(
    async (
      id: string,
    ): Promise<{ task: Task; nextDone: boolean; recurringRescheduled?: boolean } | null> => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return null;
      const nextDone = existing.status !== 'done';

      if (nextDone && existing.recurrence) {
        const nextDue = computeNextDueDate(
          existing.due_date,
          existing.recurrence,
          formatLocalDate(),
        );
        const resetSubtasks = (existing.subtasks ?? []).map((s) => ({ ...s, done: false }));
        const ok = await updateTask(id, {
          status: 'todo',
          due_date: nextDue,
          completed_at: null,
          subtasks: resetSubtasks,
        });
        if (ok) {
          showToast({
            message: `Completed "${existing.title}" · Next due ${nextDue}`,
            variant: 'success',
          });
        }
        return ok ? { task: existing, nextDone: true, recurringRescheduled: true } : null;
      }

      const nextStatus: TaskStatus = nextDone ? 'done' : 'todo';
      const ok = await updateTask(id, {
        status: nextStatus,
        completed_at: nextDone ? new Date().toISOString() : null,
      });
      return ok ? { task: existing, nextDone } : null;
    },
    [tasks, updateTask, showToast],
  );

  const setTaskStatus = useCallback(
    async (
      id: string,
      nextStatus: TaskStatus,
    ): Promise<{ task: Task; prevStatus: TaskStatus; nextStatus: TaskStatus } | null> => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing || existing.status === nextStatus) return null;

      if (nextStatus === 'done' && existing.recurrence) {
        const res = await toggleComplete(id);
        return res ? { task: existing, prevStatus: existing.status, nextStatus: 'done' } : null;
      }

      const ok = await updateTask(id, {
        status: nextStatus,
        completed_at: nextStatus === 'done' ? new Date().toISOString() : null,
      });
      return ok ? { task: existing, prevStatus: existing.status, nextStatus } : null;
    },
    [tasks, toggleComplete, updateTask],
  );

  const deleteTask = useCallback(
    (id: string) => {
      const index = tasks.findIndex((t) => t.id === id);
      if (index === -1) return;
      const removed = tasks[index];

      setTasks((prev) => prev.filter((t) => t.id !== id));

      let undone = false;
      const commitTimer = window.setTimeout(async () => {
        delete pendingDeletesRef.current[id];
        if (undone) return;
        const { error } = await supabase.from('tasks').delete().eq('id', id);
        if (error) {
          setTasks((prev) => {
            const copy = [...prev];
            copy.splice(Math.min(index, copy.length), 0, removed);
            return copy;
          });
          showToast({ message: `Delete failed: ${error.message}`, variant: 'error' });
        }
      }, 5000);

      pendingDeletesRef.current[id] = commitTimer;

      showToast(
        {
          message: `Deleted "${removed.title.slice(0, 40)}"`,
          variant: 'info',
          actionLabel: 'Undo',
          onAction: () => {
            undone = true;
            if (pendingDeletesRef.current[id]) {
              window.clearTimeout(pendingDeletesRef.current[id]);
              delete pendingDeletesRef.current[id];
            }
            setTasks((prev) => {
              if (prev.some((t) => t.id === removed.id)) return prev;
              const copy = [...prev];
              copy.splice(Math.min(index, copy.length), 0, removed);
              return copy;
            });
          },
        },
        5000,
      );
    },
    [tasks, showToast],
  );

  const reorderTasks = useCallback(
    async (draggedId: string, targetId: string) => {
      if (draggedId === targetId) return;
      const ordered = [...tasks].sort((a, b) => a.position - b.position);
      const fromIdx = ordered.findIndex((t) => t.id === draggedId);
      const toIdx = ordered.findIndex((t) => t.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return;

      const snapshot = tasks;
      const [moved] = ordered.splice(fromIdx, 1);
      ordered.splice(toIdx, 0, moved);

      const updated = ordered.map((t, idx) => ({ ...t, position: idx }));
      setTasks(updated);

      const updates = updated.map((t) =>
        supabase.from('tasks').update({ position: t.position }).eq('id', t.id),
      );
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        setTasks(snapshot);
        showToast({ message: `Reorder failed: ${failed.error.message}`, variant: 'error' });
      }
    },
    [tasks, showToast],
  );

  const todayStr = formatLocalDate();

  return {
    tasks,
    loading,
    todayStr,
    fetchTasks,
    createTask,
    updateTask,
    toggleComplete,
    setTaskStatus,
    deleteTask,
    reorderTasks,
  };
}
