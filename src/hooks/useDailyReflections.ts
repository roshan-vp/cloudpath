import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatLocalDate } from '../lib/dates';
import {
  createEmptyReflection,
  normalizeReflectionRow,
  type ReflectionFieldKey,
} from '../lib/dailyReflections';
import { supabase } from '../lib/supabase';
import type { DailyReflection, ToastItem } from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export type ReflectionPatch = Partial<Record<ReflectionFieldKey, string>>;

function getCacheKey(userId: string): string {
  return `cloudpath:daily_reflections:${userId}`;
}

function readLocalCache(userId: string): DailyReflection[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Partial<DailyReflection> & { date: string } =>
        Boolean(item && typeof item.date === 'string'),
      )
      .map(normalizeReflectionRow)
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return [];
  }
}

function writeLocalCache(userId: string, rows: DailyReflection[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCacheKey(userId), JSON.stringify(rows.slice(0, 90)));
  } catch {
    // Ignore storage quota issues.
  }
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function upsertRowInList(list: DailyReflection[], nextRow: DailyReflection): DailyReflection[] {
  const idx = list.findIndex((r) => r.date === nextRow.date);
  if (idx >= 0) {
    const copy = [...list];
    copy[idx] = nextRow;
    return copy.sort((a, b) => b.date.localeCompare(a.date));
  }
  return [nextRow, ...list].sort((a, b) => b.date.localeCompare(a.date));
}

export function useDailyReflections(userId: string | undefined, showToast: ShowToastFn) {
  const [reflections, setReflections] = useState<DailyReflection[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [needsMigration, setNeedsMigration] = useState<boolean>(false);
  const [todayStr, setTodayStr] = useState<string>(() => formatLocalDate());

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = formatLocalDate();
      setTodayStr((prev) => (prev === current ? prev : current));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const loadReflections = useCallback(async () => {
    if (!userId) {
      setReflections([]);
      setLoading(false);
      return;
    }

    const cached = readLocalCache(userId);
    if (cached.length > 0) {
      setReflections(cached);
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('daily_reflections')
        .select('*')
        .order('date', { ascending: false })
        .limit(60);

      if (error) {
        if (isMissingTableError(error)) {
          setNeedsMigration(true);
        } else {
          showToast({
            message: `Could not load daily reflections: ${error.message}`,
            variant: 'error',
          });
        }
        return;
      }

      setNeedsMigration(false);
      const normalized = (data ?? [])
        .map((row) => normalizeReflectionRow(row as Partial<DailyReflection> & { date: string }))
        .sort((a, b) => b.date.localeCompare(a.date));
      setReflections(normalized);
      writeLocalCache(userId, normalized);
    } finally {
      setLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    void loadReflections();
  }, [loadReflections]);

  useEffect(() => {
    if (!userId || needsMigration) return;
    const channel = supabase
      .channel(`daily_reflections:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_reflections',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldDate = (payload.old as { date?: string } | null)?.date;
            if (!oldDate) return;
            setReflections((prev) => {
              const next = prev.filter((r) => r.date !== oldDate);
              writeLocalCache(userId, next);
              return next;
            });
            return;
          }
          const row = payload.new as (Partial<DailyReflection> & { date?: string }) | null;
          if (!row?.date) return;
          const normalized = normalizeReflectionRow(row as Partial<DailyReflection> & { date: string });
          setReflections((prev) => {
            const next = upsertRowInList(prev, normalized);
            writeLocalCache(userId, next);
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, needsMigration]);

  const todayReflection = useMemo(
    () => reflections.find((r) => r.date === todayStr) ?? createEmptyReflection(todayStr),
    [reflections, todayStr],
  );

  const getReflectionForDate = useCallback(
    (date: string): DailyReflection =>
      reflections.find((r) => r.date === date) ?? createEmptyReflection(date),
    [reflections],
  );

  const saveReflection = useCallback(
    async (date: string, patch: ReflectionPatch): Promise<boolean> => {
      if (!userId) return false;
      const existing = reflections.find((r) => r.date === date) ?? createEmptyReflection(date);
      const nextRow: DailyReflection = {
        ...existing,
        ...patch,
        date,
        updated_at: new Date().toISOString(),
      };

      const prevReflections = reflections;
      const optimisticList = upsertRowInList(reflections, nextRow);
      setReflections(optimisticList);
      writeLocalCache(userId, optimisticList);

      if (needsMigration) {
        return true;
      }

      setSaving(true);
      try {
        const dbPayload = {
          user_id: userId,
          date,
          morning_grounding: nextRow.morning_grounding,
          morning_priority: nextRow.morning_priority,
          morning_guardrail: nextRow.morning_guardrail,
          evening_learned: nextRow.evening_learned,
          evening_disagreed: nextRow.evening_disagreed,
          evening_life_link: nextRow.evening_life_link,
          evening_differently: nextRow.evening_differently,
          updated_at: nextRow.updated_at,
        };

        const { data, error } = await supabase
          .from('daily_reflections')
          .upsert(dbPayload, { onConflict: 'user_id,date' })
          .select('*')
          .single();

        if (error) {
          if (isMissingTableError(error)) {
            setNeedsMigration(true);
            return true;
          }
          setReflections(prevReflections);
          writeLocalCache(userId, prevReflections);
          showToast({
            message: `Could not save reflection: ${error.message}`,
            variant: 'error',
          });
          return false;
        }

        if (data) {
          const saved = normalizeReflectionRow(
            data as Partial<DailyReflection> & { date: string },
          );
          setReflections((curr) => {
            const next = upsertRowInList(curr, saved);
            writeLocalCache(userId, next);
            return next;
          });
        }
        return true;
      } finally {
        setSaving(false);
      }
    },
    [userId, reflections, needsMigration, showToast],
  );

  return {
    reflections,
    todayStr,
    todayReflection,
    loading,
    saving,
    needsMigration,
    getReflectionForDate,
    saveReflection,
  };
}
