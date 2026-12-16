import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatLocalDate } from '../lib/dates';
import type { Task, TaskPriority, TaskStatus, ToastItem } from '../types';

export interface CreateTaskInput {
  title: string;
  notes?: string;
  priority?: TaskPriority;
  category?: string;
  due_date?: string | null;
  is_must_do?: boolean;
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
      setTasks((data ?? []) as Task[]);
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
        completed_at: null,
        created_at: new Date().toISOString(),
      };

      setTasks((prev) => [...prev, optimistic]);

      const { data, error } = await supabase
        .from('tasks')
        .insert({
          id: tempId,
          title: optimistic.title,
          notes: optimistic.notes,
          status: optimistic.status,
          priority: optimistic.priority,
          category: optimistic.category,
          due_date: optimistic.due_date,
          position: optimistic.position,
          is_must_do: optimistic.is_must_do,
        })
        .select('*')
        .single();

      if (error) {
        setTasks((prev) => prev.filter((t) => t.id !== tempId));
        showToast({ message: `Could not add task: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = data as Task;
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

      const { error } = await supabase.from('tasks').update(nextPatch).eq('id', id);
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
    async (id: string): Promise<{ task: Task; nextDone: boolean } | null> => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return null;
      const nextDone = existing.status !== 'done';
      const nextStatus: TaskStatus = nextDone ? 'done' : 'todo';
      const ok = await updateTask(id, {
        status: nextStatus,
        completed_at: nextDone ? new Date().toISOString() : null,
      });
      return ok ? { task: existing, nextDone } : null;
    },
    [tasks, updateTask],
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
    deleteTask,
    reorderTasks,
  };
}
