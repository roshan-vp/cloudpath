import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { addDaysStr, computeStudyTotals, formatLocalDate, getWeekStartStr } from '../lib/dates';
import {
  calculateStreakStats,
  isLateNightStreakWindow,
  type WeeklyFreezeThresholdHours,
} from '../lib/streaks';
import type {
  Checkin,
  DailyChecklistItem,
  Deadline,
  FocusSession,
  Milestone,
  ToastItem,
  WeeklyReview,
} from '../types';

export const DAILY_CHECKLIST_ITEMS = [
  'First 10 minutes: do the sticky-note task',
  'Hands-on lab or practice, not just videos',
  'Phone in another room during the block',
  'Write one line in my learning log',
  'Set up tomorrow: laptop open, first action noted',
];

const DEFAULT_MILESTONES: Array<{ quarter: Milestone['quarter']; title: string }> = [
  { quarter: 'Q1', title: '30+ GitHub commits' },
  { quarter: 'Q1', title: 'Shell script project' },
  { quarter: 'Q1', title: 'Portfolio site live on S3' },
  { quarter: 'Q2', title: 'Cloud cert booked or passed' },
  { quarter: 'Q2', title: 'Project 1: static site with Terraform' },
  { quarter: 'Q3', title: 'Project 2: 3-tier app on AWS' },
  { quarter: 'Q3', title: 'Project 3: CI/CD pipeline' },
  { quarter: 'Q4', title: 'A "broke it and fixed it" project' },
  { quarter: 'Q4', title: 'Resume and LinkedIn done' },
  { quarter: 'Q4', title: '5+ applications per week' },
];

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export function useTracker(
  userId: string | undefined,
  showToast: ShowToastFn,
  shieldDates: string[] = [],
  weeklyAvgHoursRequired: WeeklyFreezeThresholdHours = 1.5,
) {
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [checklist, setChecklist] = useState<DailyChecklistItem[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [weeklyReview, setWeeklyReview] = useState<WeeklyReview | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [clockTick, setClockTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setClockTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const todayStr = formatLocalDate();
  const yesterdayStr = addDaysStr(todayStr, -1);
  const weekStartStr = getWeekStartStr();

  const loadAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ckRes, clRes, fsRes, wrRes, msRes, dlRes] = await Promise.all([
        supabase.from('checkins').select('*').order('date', { ascending: false }).limit(365),
        supabase.from('daily_checklist').select('*').eq('date', todayStr),
        supabase.from('focus_sessions').select('*').order('started_at', { ascending: false }),
        supabase
          .from('weekly_reviews')
          .select('*')
          .eq('week_start', weekStartStr)
          .maybeSingle(),
        supabase.from('milestones').select('*').order('position', { ascending: true }),
        supabase.from('deadlines').select('*').order('target_at', { ascending: true }),
      ]);

      if (ckRes.data) setCheckins(ckRes.data as Checkin[]);
      if (clRes.data) setChecklist(clRes.data as DailyChecklistItem[]);
      if (fsRes.data) setFocusSessions(fsRes.data as FocusSession[]);
      if (wrRes.data) setWeeklyReview(wrRes.data as WeeklyReview);
      if (dlRes.data) setDeadlines(dlRes.data as Deadline[]);

      if (msRes.data && msRes.data.length > 0) {
        setMilestones(msRes.data as Milestone[]);
      } else if (msRes.data && msRes.data.length === 0) {
        const seedRows = DEFAULT_MILESTONES.map((m, idx) => ({
          quarter: m.quarter,
          title: m.title,
          done: false,
          position: idx,
        }));
        const { data: seeded } = await supabase
          .from('milestones')
          .insert(seedRows)
          .select('*')
          .order('position', { ascending: true });
        if (seeded) setMilestones(seeded as Milestone[]);
      }
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Failed to load tracker data',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [userId, todayStr, weekStartStr, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const todayCheckin = useMemo(
    () => checkins.find((c) => c.date === todayStr) ?? null,
    [checkins, todayStr],
  );

  const yesterdayTomorrowAction = useMemo(() => {
    const recentWithAction = checkins.find(
      (c) => c.date < todayStr && c.tomorrow_action && c.tomorrow_action.trim().length > 0,
    );
    return recentWithAction?.tomorrow_action ?? '';
  }, [checkins, todayStr]);

  const studyTotals = useMemo(
    () => computeStudyTotals(focusSessions, new Date()),
    [focusSessions],
  );

  const streakStats = useMemo(() => {
    const doneDates = checkins.filter((c) => c.done).map((c) => c.date);
    const badDayDates = checkins.filter((c) => c.bad_day).map((c) => c.date);
    return calculateStreakStats(doneDates, todayStr, shieldDates, {
      byDayMinutes: studyTotals.byDayMinutes,
      dailyTargetMinutes: 120,
      weeklyAvgHoursRequired,
      badDayDates,
      lateNightTodayMinutes: Math.round(studyTotals.lateNightTodaySeconds / 60),
      isLateNightWindow: isLateNightStreakWindow(new Date(clockTick)),
    });
  }, [
    checkins,
    todayStr,
    shieldDates,
    studyTotals.byDayMinutes,
    studyTotals.lateNightTodaySeconds,
    weeklyAvgHoursRequired,
    clockTick,
  ]);

  const upsertTodayCheckin = useCallback(
    async (patch: Partial<Pick<Checkin, 'done' | 'bad_day' | 'learned' | 'tomorrow_action'>>) => {
      if (!userId) return;
      const existing = todayCheckin;
      const next: Omit<Checkin, 'id'> = {
        date: todayStr,
        done: patch.done ?? existing?.done ?? false,
        bad_day: patch.bad_day ?? existing?.bad_day ?? false,
        learned: patch.learned ?? existing?.learned ?? '',
        tomorrow_action: patch.tomorrow_action ?? existing?.tomorrow_action ?? '',
      };

      const prevCheckins = checkins;
      setCheckins((prev) => {
        const idx = prev.findIndex((c) => c.date === todayStr);
        const optimistic: Checkin = { id: existing?.id ?? 'temp', ...next };
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = optimistic;
          return copy;
        }
        return [optimistic, ...prev];
      });

      const { data, error } = await supabase
        .from('checkins')
        .upsert(next, { onConflict: 'user_id,date' })
        .select('*')
        .single();

      if (error) {
        setCheckins(prevCheckins);
        showToast({ message: `Could not save check-in: ${error.message}`, variant: 'error' });
        return;
      }

      if (data) {
        setCheckins((prev) => {
          const saved = data as Checkin;
          const idx = prev.findIndex((c) => c.date === todayStr);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = saved;
            return copy;
          }
          return [saved, ...prev];
        });
      }
    },
    [userId, todayCheckin, todayStr, checkins, showToast],
  );

  const toggleTodayDone = useCallback(async (): Promise<boolean> => {
    const nextDone = !todayCheckin?.done;
    const lateNightAllowed = isLateNightStreakWindow();
    const qualifiedFull = streakStats.todayFocusMinutes >= 120;
    const qualifiedLateNight = lateNightAllowed && streakStats.lateNightTodayMinutes >= 10;

    if (nextDone && !qualifiedFull && !qualifiedLateNight) {
      if (!lateNightAllowed) {
        const rem = Math.max(1, 120 - streakStats.todayFocusMinutes);
        showToast({
          message: `Need ${rem}m more timer work today for your 2h streak. (10m rescue unlocks after 11:00 PM.)`,
          variant: 'info',
        });
      } else {
        const remLate = Math.max(1, 10 - streakStats.lateNightTodayMinutes);
        showToast({
          message: `Need ${remLate}m timer work after 11:00 PM (or reach 2h total) to save today's streak.`,
          variant: 'info',
        });
      }
      return false;
    }

    await upsertTodayCheckin({
      done: nextDone,
      bad_day:
        nextDone && !qualifiedFull && qualifiedLateNight
          ? true
          : todayCheckin?.bad_day ?? false,
    });
    return nextDone;
  }, [
    todayCheckin,
    streakStats.todayFocusMinutes,
    streakStats.lateNightTodayMinutes,
    upsertTodayCheckin,
    showToast,
  ]);

  const toggleBadDayMode = useCallback(() => {
    const nextBadDay = !todayCheckin?.bad_day;
    if (nextBadDay && !isLateNightStreakWindow()) {
      showToast({
        message: '10-minute streak rescue is only permissible after 11:00 PM.',
        variant: 'info',
      });
      return;
    }
    const qualifiedLateNight = nextBadDay && streakStats.lateNightTodayMinutes >= 10;
    upsertTodayCheckin({
      bad_day: nextBadDay,
      done: qualifiedLateNight ? true : todayCheckin?.done ?? false,
    });
    showToast({
      message: nextBadDay
        ? 'After-11 PM 10-min rescue active: log 10m on the timer now to save today.'
        : 'Exited 10-min mode.',
      variant: 'info',
    });
  }, [todayCheckin, streakStats.lateNightTodayMinutes, upsertTodayCheckin, showToast]);

  const toggleChecklistItem = useCallback(
    async (itemIndex: number): Promise<{ itemIndex: number; nextDone: boolean } | null> => {
      if (!userId) return null;
      const existing = checklist.find((c) => c.item_index === itemIndex);
      const nextDone = !existing?.done;
      const prev = checklist;

      setChecklist((curr) => {
        const filtered = curr.filter((c) => c.item_index !== itemIndex);
        return [...filtered, { date: todayStr, item_index: itemIndex, done: nextDone }];
      });

      const { error } = await supabase
        .from('daily_checklist')
        .upsert(
          { date: todayStr, item_index: itemIndex, done: nextDone },
          { onConflict: 'user_id,date,item_index' },
        );

      if (error) {
        setChecklist(prev);
        showToast({ message: `Checklist error: ${error.message}`, variant: 'error' });
        return null;
      }
      return { itemIndex, nextDone };
    },
    [userId, checklist, todayStr, showToast],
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
      const nextSessions = [saved, ...focusSessions];
      setFocusSessions(nextSessions);

      // Automatically ignite today's checkin in DB once daily target (2h, or 10m in bad-day) is crossed
      const nextTotals = computeStudyTotals(nextSessions, new Date());
      const todayMins = Math.round(nextTotals.byDayMinutes[todayStr] ?? 0);
      const targetMins = todayCheckin?.bad_day ? 10 : 120;
      if (todayMins >= targetMins && !todayCheckin?.done) {
        await upsertTodayCheckin({ done: true });
      }
      return saved;
    },
    [userId, focusSessions, todayStr, todayCheckin, upsertTodayCheckin, showToast],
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

  const toggleMilestone = useCallback(
    async (id: string): Promise<{ milestone: Milestone; nextDone: boolean } | null> => {
      const target = milestones.find((m) => m.id === id);
      if (!target) return null;
      const nextDone = !target.done;
      setMilestones((prev) => prev.map((m) => (m.id === id ? { ...m, done: nextDone } : m)));
      const { error } = await supabase.from('milestones').update({ done: nextDone }).eq('id', id);
      if (error) {
        setMilestones((prev) => prev.map((m) => (m.id === id ? target : m)));
        showToast({ message: `Milestone error: ${error.message}`, variant: 'error' });
        return null;
      }
      return { milestone: target, nextDone };
    },
    [milestones, showToast],
  );

  const addDeadline = useCallback(
    async (title: string, targetAtIso: string, category = 'Exam'): Promise<Deadline | null> => {
      if (!userId) return null;
      const cleanTitle = title.trim().slice(0, 80);
      if (!cleanTitle || !targetAtIso) return null;

      const { data, error } = await supabase
        .from('deadlines')
        .insert({ title: cleanTitle, target_at: targetAtIso, category })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Could not save deadline: ${error.message}`, variant: 'error' });
        return null;
      }
      const created = data as Deadline;
      setDeadlines((prev) =>
        [...prev, created].sort(
          (a, b) => new Date(a.target_at).getTime() - new Date(b.target_at).getTime(),
        ),
      );
      showToast({ message: `Deadline "${cleanTitle}" added`, variant: 'success' });
      return created;
    },
    [userId, showToast],
  );

  const deleteDeadline = useCallback(
    async (id: string) => {
      const prev = deadlines;
      setDeadlines((curr) => curr.filter((d) => d.id !== id));
      const { error } = await supabase.from('deadlines').delete().eq('id', id);
      if (error) {
        setDeadlines(prev);
        showToast({ message: `Delete deadline failed: ${error.message}`, variant: 'error' });
      }
    },
    [deadlines, showToast],
  );

  const roadmapProgressPct = useMemo(() => {
    if (milestones.length === 0) return 0;
    const doneCount = milestones.filter((m) => m.done).length;
    return Math.round((doneCount / milestones.length) * 100);
  }, [milestones]);

  return {
    loading,
    todayStr,
    yesterdayStr,
    weekStartStr,
    checkins,
    todayCheckin,
    yesterdayTomorrowAction,
    streakStats,
    checklist,
    focusSessions,
    studyTotals,
    weeklyReview,
    milestones,
    roadmapProgressPct,
    deadlines,
    upsertTodayCheckin,
    toggleTodayDone,
    toggleBadDayMode,
    toggleChecklistItem,
    addFocusSession,
    saveWeeklyReview,
    toggleMilestone,
    addDeadline,
    deleteDeadline,
  };
}
