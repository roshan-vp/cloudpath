import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeStudyTotals, formatLocalDate, getWeekStartStr } from '../lib/dates';
import { supabase } from '../lib/supabase';
import type { FocusSession, Task, ToastItem, WeeklyReview } from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export function useTracker(
  userId: string | undefined,
  showToast: ShowToastFn,
  tasks: Task[] = [],
) {
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [weeklyReview, setWeeklyReview] = useState<WeeklyReview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const todayStr = formatLocalDate();
  const weekStartStr = getWeekStartStr();

  const loadAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [fsRes, wrRes] = await Promise.all([
        supabase.from('focus_sessions').select('*').order('started_at', { ascending: false }),
        supabase
          .from('weekly_reviews')
          .select('*')
          .eq('week_start', weekStartStr)
          .maybeSingle(),
      ]);

      if (fsRes.data) setFocusSessions(fsRes.data as FocusSession[]);
      if (wrRes.data) setWeeklyReview(wrRes.data as WeeklyReview);
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Failed to load study sessions',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [userId, weekStartStr, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const studyTotals = useMemo(
    () => computeStudyTotals(focusSessions, new Date(), tasks),
    [focusSessions, tasks],
  );

  const addFocusSession = useCallback(
    async (params: {
      minutes: number;
      durationSeconds: number;
      source: 'pomodoro' | 'stopwatch';
      taskId?: string | null;
    }) => {
      if (!userId) return null;
      const safeSecs = Math.max(1, Math.round(params.durationSeconds));
      const safeMins = Math.max(1, Math.round(params.minutes || safeSecs / 60));
      const startedAt = new Date(Date.now() - safeSecs * 1000).toISOString();

      const { data, error } = await supabase
        .from('focus_sessions')
        .insert({
          started_at: startedAt,
          minutes: safeMins,
          duration_seconds: safeSecs,
          source: params.source,
          task_id: params.taskId ?? null,
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not log study session: ${error.message}`, variant: 'error' });
        return null;
      }
      const saved = data as FocusSession;
      setFocusSessions((prev) => [saved, ...prev]);
      return saved;
    },
    [userId, showToast],
  );

  const saveWeeklyReview = useCallback(
    async (content: string): Promise<boolean> => {
      if (!userId) return false;
      setWeeklyReview((prev) => ({
        id: prev?.id ?? 'temp',
        week_start: weekStartStr,
        content,
      }));

      const { data, error } = await supabase
        .from('weekly_reviews')
        .upsert({ week_start: weekStartStr, content }, { onConflict: 'user_id,week_start' })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not save review: ${error.message}`, variant: 'error' });
        return false;
      }
      if (data) {
        setWeeklyReview(data as WeeklyReview);
      }
      return true;
    },
    [userId, weekStartStr, showToast],
  );

  return {
    loading,
    todayStr,
    weekStartStr,
    focusSessions,
    studyTotals,
    weeklyReview,
    addFocusSession,
    saveWeeklyReview,
  };
}
