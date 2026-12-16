import { useCallback, useEffect, useMemo, useState } from 'react';
import { calculateRecoveryStats, getKolkataDateStr, getKolkataTimeStr } from '../lib/recovery';
import { supabase } from '../lib/supabase';
import type {
  RecoveryArticleProgress,
  RecoveryCheckin,
  RecoveryCheckinStatus,
  RecoverySlip,
  RecoveryUrge,
  ToastItem,
} from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export function useRecovery(userId: string | undefined, showToast: ShowToastFn) {
  const [checkins, setCheckins] = useState<RecoveryCheckin[]>([]);
  const [slips, setSlips] = useState<RecoverySlip[]>([]);
  const [urges, setUrges] = useState<RecoveryUrge[]>([]);
  const [articleProgress, setArticleProgress] = useState<RecoveryArticleProgress[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [migrationMissing, setMigrationMissing] = useState<boolean>(false);

  const todayStr = getKolkataDateStr();

  const loadAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ckRes, slRes, urRes, arRes] = await Promise.all([
        supabase
          .from('recovery_checkins')
          .select('*')
          .order('date', { ascending: false })
          .limit(365),
        supabase
          .from('recovery_slips')
          .select('*')
          .order('occurred_at', { ascending: false })
          .limit(200),
        supabase
          .from('recovery_urges')
          .select('*')
          .order('occurred_at', { ascending: false })
          .limit(200),
        supabase
          .from('recovery_articles')
          .select('*')
          .order('day_number', { ascending: true }),
      ]);

      const err = ckRes.error || slRes.error || urRes.error || arRes.error;
      if (err) {
        if (err.code === '42P01' || err.message.includes('recovery_')) {
          setMigrationMissing(true);
        }
        setLoading(false);
        return;
      }

      setMigrationMissing(false);
      if (ckRes.data) setCheckins(ckRes.data as RecoveryCheckin[]);
      if (slRes.data) setSlips(slRes.data as RecoverySlip[]);
      if (urRes.data) setUrges(urRes.data as RecoveryUrge[]);
      if (arRes.data) setArticleProgress(arRes.data as RecoveryArticleProgress[]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const stats = useMemo(
    () => calculateRecoveryStats(checkins, urges, todayStr),
    [checkins, urges, todayStr],
  );

  const todayCheckin = useMemo(
    () => checkins.find((c) => c.date === todayStr) ?? null,
    [checkins, todayStr],
  );

  const saveCheckin = useCallback(
    async (
      dateStr: string,
      status: RecoveryCheckinStatus,
      note = '',
    ): Promise<RecoveryCheckin | null> => {
      if (!userId || migrationMissing) return null;
      const cleanNote = note.trim().slice(0, 1000);
      const { data, error } = await supabase
        .from('recovery_checkins')
        .upsert(
          {
            date: dateStr,
            status,
            note: cleanNote,
          },
          { onConflict: 'user_id,date' },
        )
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not save check-in: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = data as RecoveryCheckin;
      setCheckins((prev) => {
        const filtered = prev.filter((c) => c.date !== dateStr);
        return [saved, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
      });

      showToast({
        message:
          status === 'clean'
            ? `Check-in saved for ${dateStr}.`
            : 'Logged. One day never erases your progress—restart right here.',
        variant: status === 'clean' ? 'success' : 'info',
      });

      return saved;
    },
    [userId, migrationMissing, showToast],
  );

  const logUrge = useCallback(
    async (input: {
      intensityBefore: number;
      intensityAfter: number;
      actionTaken: string;
      resisted: boolean;
    }): Promise<RecoveryUrge | null> => {
      if (!userId || migrationMissing) return null;
      const now = new Date();
      const localDate = getKolkataDateStr(now);
      const { data, error } = await supabase
        .from('recovery_urges')
        .insert({
          occurred_at: now.toISOString(),
          local_date: localDate,
          intensity_before: Math.max(1, Math.min(5, Math.round(input.intensityBefore))),
          intensity_after: Math.max(1, Math.min(5, Math.round(input.intensityAfter))),
          action_taken: input.actionTaken.trim().slice(0, 160),
          resisted: input.resisted,
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not log urge: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = data as RecoveryUrge;
      setUrges((prev) => [saved, ...prev]);
      showToast({
        message: input.resisted
          ? 'Urge rode out and logged. Well handled.'
          : 'Urge logged. Take one calm step right now.',
        variant: input.resisted ? 'success' : 'info',
      });
      return saved;
    },
    [userId, migrationMissing, showToast],
  );

  const logSlip = useCallback(
    async (input: {
      timeOfDay: string;
      place: string;
      feeling: string;
      trigger: string;
      nextStep: string;
    }): Promise<RecoverySlip | null> => {
      if (!userId || migrationMissing) return null;
      const now = new Date();
      const localDate = getKolkataDateStr(now);
      const timeLabel = input.timeOfDay.trim() || getKolkataTimeStr(now);
      const nextStep = input.nextStep.trim().slice(0, 300) || 'Leave phone outside the room and rest';

      const { data, error } = await supabase
        .from('recovery_slips')
        .insert({
          occurred_at: now.toISOString(),
          local_date: localDate,
          time_of_day: timeLabel.slice(0, 40),
          place: input.place.trim().slice(0, 120),
          feeling: input.feeling.trim().slice(0, 120),
          trigger: input.trigger.trim().slice(0, 120),
          next_step: nextStep,
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not save slip log: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = data as RecoverySlip;
      setSlips((prev) => [saved, ...prev]);

      // Mark today's check-in as 'slip' without touching best streak or Cloudpath XP
      const { data: ckData } = await supabase
        .from('recovery_checkins')
        .upsert(
          {
            date: localDate,
            status: 'slip',
            note: nextStep ? `Next step: ${nextStep}` : '',
          },
          { onConflict: 'user_id,date' },
        )
        .select('*')
        .single();

      if (ckData) {
        const savedCk = ckData as RecoveryCheckin;
        setCheckins((prev) => {
          const filtered = prev.filter((c) => c.date !== localDate);
          return [savedCk, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
        });
      }

      return saved;
    },
    [userId, migrationMissing, showToast],
  );

  const saveArticleProgress = useCallback(
    async (dayNumber: number, reflection: string): Promise<RecoveryArticleProgress | null> => {
      if (!userId || migrationMissing) return null;

      const safeDay = Math.min(30, Math.max(1, Math.round(dayNumber)));
      const localDate = getKolkataDateStr();

      const { data, error } = await supabase
        .from('recovery_articles')
        .upsert(
          {
            day_number: safeDay,
            read_date: localDate,
            reflection: reflection.trim().slice(0, 1000),
          },
          { onConflict: 'user_id,day_number' },
        )
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not save reflection: ${error.message}`, variant: 'error' });
        return null;
      }

      const saved = data as RecoveryArticleProgress;
      setArticleProgress((prev) => {
        const filtered = prev.filter((item) => item.day_number !== safeDay);
        return [...filtered, saved].sort((a, b) => a.day_number - b.day_number);
      });
      showToast({ message: `Day ${safeDay} reading saved.` });
      return saved;
    },
    [userId, migrationMissing, showToast],
  );

  return {
    loading,
    migrationMissing,
    todayStr,
    checkins,
    todayCheckin,
    slips,
    urges,
    articleProgress,
    stats,
    saveCheckin,
    logUrge,
    logSlip,
    saveArticleProgress,
    reloadRecovery: loadAll,
  };
}
