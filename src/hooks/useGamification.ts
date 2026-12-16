import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatLocalDate } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { computeHabitStreak, computeXpSummary, getLevelProgress } from '../lib/xp';
import { DEFAULT_STARTER_HABITS, DEFAULT_XP_CONFIG } from '../lib/xpConfig';
import type {
  Habit,
  HabitLog,
  HabitType,
  ToastItem,
  XpConfig,
  XpEvent,
  XpSource,
} from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export interface CreateHabitInput {
  name: string;
  type: HabitType;
  icon: string;
  penalty: number;
  is_private: boolean;
  neutral_label: string;
}

export function useGamification(
  userId: string | undefined,
  xpConfig: XpConfig = DEFAULT_XP_CONFIG,
  showToast: ShowToastFn,
) {
  const [xpEvents, setXpEvents] = useState<XpEvent[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [migrationMissing, setMigrationMissing] = useState<boolean>(false);
  const [levelUpBanner, setLevelUpBanner] = useState<{ level: number; title: string } | null>(
    null,
  );

  const todayStr = formatLocalDate();

  const loadAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [xpRes, habitRes, logRes] = await Promise.all([
        supabase
          .from('xp_events')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
        supabase.from('habits').select('*').order('position', { ascending: true }),
        supabase
          .from('habit_logs')
          .select('*')
          .order('date', { ascending: false })
          .limit(400),
      ]);

      if (xpRes.error || habitRes.error || logRes.error) {
        const msg =
          xpRes.error?.message || habitRes.error?.message || logRes.error?.message || '';
        if (
          xpRes.error?.code === '42P01' ||
          habitRes.error?.code === '42P01' ||
          msg.includes('xp_events') ||
          msg.includes('habits')
        ) {
          setMigrationMissing(true);
        }
        setLoading(false);
        return;
      }

      setMigrationMissing(false);
      if (xpRes.data) setXpEvents(xpRes.data as XpEvent[]);
      if (logRes.data) setHabitLogs(logRes.data as HabitLog[]);

      if (habitRes.data && habitRes.data.length > 0) {
        setHabits(habitRes.data as Habit[]);
      } else if (habitRes.data && habitRes.data.length === 0) {
        const seedRows = DEFAULT_STARTER_HABITS.map((h, idx) => ({
          ...h,
          active: true,
          position: idx,
        }));
        const { data: seeded } = await supabase
          .from('habits')
          .insert(seedRows)
          .select('*')
          .order('position', { ascending: true });
        if (seeded) setHabits(seeded as Habit[]);
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const xpSummary = useMemo(() => computeXpSummary(xpEvents, new Date()), [xpEvents]);

  const levelProgress = useMemo(
    () => getLevelProgress(xpSummary.skillXp, xpConfig.titles),
    [xpSummary.skillXp, xpConfig.titles],
  );

  const habitStreaks = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeHabitStreak>> = {};
    for (const h of habits) {
      map[h.id] = computeHabitStreak(habitLogs, h.id, h.type, todayStr);
    }
    return map;
  }, [habits, habitLogs, todayStr]);

  const awardXp = useCallback(
    async (
      source: XpSource,
      refId?: string | null,
      note?: string,
      meta?: Record<string, unknown>,
    ): Promise<{ awarded: boolean; points: number }> => {
      if (!userId || migrationMissing) return { awarded: false, points: 0 };

      const prevLevel = getLevelProgress(xpSummary.skillXp, xpConfig.titles).level;

      const { data, error } = await supabase.rpc('award_xp', {
        p_source: source,
        p_ref_id: refId ?? null,
        p_note: note ?? '',
        p_meta: meta ?? {},
      });

      if (error) {
        showToast({ message: `XP error: ${error.message}`, variant: 'error' });
        return { awarded: false, points: 0 };
      }

      const res = data as {
        awarded?: boolean;
        points?: number;
        reason?: string;
        event?: XpEvent;
        recovery_event?: XpEvent | null;
      } | null;

      if (!res?.awarded || !res.event) {
        if (res?.reason && res.reason !== 'Already awarded') {
          showToast({ message: res.reason, variant: 'info' });
        }
        return { awarded: false, points: 0 };
      }

      const addedEvents = [res.event];
      if (res.recovery_event) addedEvents.unshift(res.recovery_event);

      setXpEvents((prev) => [...addedEvents, ...prev]);

      const addedSkillXp = addedEvents
        .filter((e) => e.counts_toward_level && e.points > 0)
        .reduce((sum, e) => sum + e.points, 0);
      const nextProgress = getLevelProgress(xpSummary.skillXp + addedSkillXp, xpConfig.titles);
      if (nextProgress.level > prevLevel) {
        setLevelUpBanner({ level: nextProgress.level, title: nextProgress.title });
      }

      if (source !== 'slip') {
        const sign = (res.points ?? 0) >= 0 ? '+' : '';
        showToast({
          message: `${sign}${res.points} XP ${res.event.note || note || source}`,
          variant: 'success',
        });
      }

      if (res.recovery_event) {
        showToast({
          message: `+${res.recovery_event.points} XP Bounce-back bonus!`,
          variant: 'success',
        });
      }

      return { awarded: true, points: res.points ?? 0 };
    },
    [userId, migrationMissing, xpSummary.skillXp, xpConfig.titles, showToast],
  );

  const revokeXp = useCallback(
    async (source: XpSource, refId: string, label?: string): Promise<number> => {
      if (!userId || migrationMissing) return 0;
      const { data, error } = await supabase.rpc('revoke_xp', {
        p_source: source,
        p_ref_id: refId,
      });
      if (error) return 0;

      const removed = Number(data ?? 0);
      setXpEvents((prev) => prev.filter((e) => !(e.source === source && e.ref_id === refId)));
      if (removed > 0) {
        showToast({
          message: `-${removed} XP removed${label ? ` (${label})` : ''}`,
          variant: 'info',
        });
      }
      return removed;
    },
    [userId, migrationMissing, showToast],
  );

  const undoLastXpEvent = useCallback(async (): Promise<boolean> => {
    if (!userId || migrationMissing) return false;
    const { data, error } = await supabase.rpc('undo_last_xp_event');
    if (error) {
      showToast({ message: `Undo failed: ${error.message}`, variant: 'error' });
      return false;
    }
    const res = data as { undone?: boolean; event?: XpEvent } | null;
    if (!res?.undone || !res.event) {
      showToast({ message: 'No XP events to undo.', variant: 'info' });
      return false;
    }
    setXpEvents((prev) => prev.filter((e) => e.id !== res.event!.id));
    showToast({
      message: `Undid ${res.event.points >= 0 ? '+' : ''}${res.event.points} XP (${res.event.note})`,
      variant: 'info',
    });
    return true;
  }, [userId, migrationMissing, showToast]);

  const createHabit = useCallback(
    async (input: CreateHabitInput): Promise<Habit | null> => {
      if (!userId || migrationMissing) return null;
      const name = input.name.trim().slice(0, 100);
      if (!name) return null;
      const penalty = Math.max(-20, Math.min(-5, Math.round(input.penalty || -10)));
      const maxPos = habits.reduce((m, h) => Math.max(m, h.position), -1);

      const { data, error } = await supabase
        .from('habits')
        .insert({
          name,
          type: input.type,
          icon: input.icon || 'sparkles',
          penalty,
          is_private: input.is_private,
          neutral_label: input.neutral_label.trim().slice(0, 80) || 'Private habit',
          active: true,
          position: maxPos + 1,
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not add habit: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = data as Habit;
      setHabits((prev) => [...prev, saved]);
      showToast({ message: `Added "${saved.is_private ? saved.neutral_label : saved.name}"`, variant: 'success' });
      return saved;
    },
    [userId, migrationMissing, habits, showToast],
  );

  const updateHabit = useCallback(
    async (id: string, patch: Partial<Habit>): Promise<boolean> => {
      const existing = habits.find((h) => h.id === id);
      if (!existing) return false;
      const cleanPatch = { ...patch };
      if (typeof cleanPatch.penalty === 'number') {
        cleanPatch.penalty = Math.max(-20, Math.min(-5, Math.round(cleanPatch.penalty)));
      }
      setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, ...cleanPatch } : h)));
      const { error } = await supabase.from('habits').update(cleanPatch).eq('id', id);
      if (error) {
        setHabits((prev) => prev.map((h) => (h.id === id ? existing : h)));
        showToast({ message: `Habit update failed: ${error.message}`, variant: 'error' });
        return false;
      }
      return true;
    },
    [habits, showToast],
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      const prev = habits;
      setHabits((curr) => curr.filter((h) => h.id !== id));
      const { error } = await supabase.from('habits').delete().eq('id', id);
      if (error) {
        setHabits(prev);
        showToast({ message: `Could not delete habit: ${error.message}`, variant: 'error' });
      }
    },
    [habits, showToast],
  );

  const toggleBuildHabit = useCallback(
    async (habit: Habit) => {
      if (!userId) return;
      const existing = habitLogs.find((l) => l.habit_id === habit.id && l.date === todayStr);
      const label = habit.is_private ? habit.neutral_label || 'Private habit' : habit.name;
      const refId = `${habit.id}:${todayStr}`;

      if (existing?.status === 'done') {
        setHabitLogs((prev) => prev.filter((l) => l.id !== existing.id));
        await supabase.from('habit_logs').delete().eq('id', existing.id);
        await revokeXp('habit', refId, label);
      } else {
        const { data, error } = await supabase
          .from('habit_logs')
          .upsert(
            { habit_id: habit.id, date: todayStr, status: 'done' },
            { onConflict: 'habit_id,date' },
          )
          .select('*')
          .single();

        if (error) {
          showToast({ message: `Habit log error: ${error.message}`, variant: 'error' });
          return;
        }
        if (data) {
          const saved = data as HabitLog;
          setHabitLogs((prev) => [
            saved,
            ...prev.filter((l) => !(l.habit_id === habit.id && l.date === todayStr)),
          ]);
        }
        await awardXp('habit', refId, label);
      }
    },
    [userId, habitLogs, todayStr, awardXp, revokeXp, showToast],
  );

  const toggleAvoidClean = useCallback(
    async (habit: Habit) => {
      if (!userId) return;
      const existing = habitLogs.find((l) => l.habit_id === habit.id && l.date === todayStr);
      const label = habit.is_private ? habit.neutral_label || 'Private habit' : habit.name;
      const refId = `${habit.id}:${todayStr}`;

      if (existing?.status === 'clean') {
        setHabitLogs((prev) => prev.filter((l) => l.id !== existing.id));
        await supabase.from('habit_logs').delete().eq('id', existing.id);
        await revokeXp('avoid_clean', refId, label);
      } else {
        const { data, error } = await supabase
          .from('habit_logs')
          .upsert(
            { habit_id: habit.id, date: todayStr, status: 'clean' },
            { onConflict: 'habit_id,date' },
          )
          .select('*')
          .single();

        if (error) {
          showToast({ message: `Avoid habit error: ${error.message}`, variant: 'error' });
          return;
        }
        if (data) {
          const saved = data as HabitLog;
          setHabitLogs((prev) => [
            saved,
            ...prev.filter((l) => !(l.habit_id === habit.id && l.date === todayStr)),
          ]);
        }
        await awardXp('avoid_clean', refId, `Clean day: ${label}`);
      }
    },
    [userId, habitLogs, todayStr, awardXp, revokeXp, showToast],
  );

  const logAvoidSlip = useCallback(
    async (habit: Habit) => {
      if (!userId) return;
      const label = habit.is_private ? habit.neutral_label || 'Private habit' : habit.name;
      const cleanRefId = `${habit.id}:${todayStr}`;

      // Remove today's clean bonus if previously marked clean
      await revokeXp('avoid_clean', cleanRefId);

      const { data, error } = await supabase
        .from('habit_logs')
        .upsert(
          { habit_id: habit.id, date: todayStr, status: 'slip' },
          { onConflict: 'habit_id,date' },
        )
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Slip log error: ${error.message}`, variant: 'error' });
        return;
      }

      if (data) {
        const saved = data as HabitLog;
        setHabitLogs((prev) => [
          saved,
          ...prev.filter((l) => !(l.habit_id === habit.id && l.date === todayStr)),
        ]);
      }

      await awardXp('slip', `${habit.id}:${todayStr}:${Date.now()}`, `Slip: ${label}`, {
        habit_id: habit.id,
      });

      showToast(
        {
          message:
            "Logged. One slip doesn't erase your progress. Do a 10-minute task now to rebuild.",
          variant: 'info',
        },
        6500,
      );
    },
    [userId, todayStr, awardXp, revokeXp, showToast],
  );

  return {
    loading,
    migrationMissing,
    xpEvents,
    habits,
    habitLogs,
    xpSummary,
    levelProgress,
    habitStreaks,
    levelUpBanner,
    dismissLevelUp: () => setLevelUpBanner(null),
    awardXp,
    revokeXp,
    undoLastXpEvent,
    createHabit,
    updateHabit,
    deleteHabit,
    toggleBuildHabit,
    toggleAvoidClean,
    logAvoidSlip,
    reloadGamification: loadAll,
  };
}
