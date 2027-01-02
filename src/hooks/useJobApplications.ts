import { useCallback, useEffect, useState } from 'react';
import { getTodayLocalDateStr } from '../lib/roadmapEngine';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { JobApplicationRow, ToastItem } from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

function cacheKey(userId: string): string {
  return `cloudpath:job-apps-v1:${userId}`;
}

function readLocalCache(userId: string): JobApplicationRow[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JobApplicationRow[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCache(userId: string, rows: JobApplicationRow[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(rows));
  } catch {
    // Ignore storage limits.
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

export function useJobApplications(
  userId: string | undefined,
  enabled: boolean,
  showToast: ShowToastFn,
) {
  const [applications, setApplications] = useState<JobApplicationRow[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [needsMigration, setNeedsMigration] = useState<boolean>(false);

  const loadApplications = useCallback(async () => {
    if (!userId || !enabled) {
      setApplications([]);
      setLoading(false);
      return;
    }

    const cached = readLocalCache(userId);
    if (cached.length > 0) setApplications(cached);

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('job_applications')
        .select('*')
        .order('applied_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        if (isMissingTableError(error)) {
          setNeedsMigration(true);
        } else {
          showToast({ message: `Failed to load applications: ${error.message}`, variant: 'error' });
        }
        return;
      }

      setNeedsMigration(false);
      const loaded = (data ?? []) as JobApplicationRow[];
      setApplications(loaded);
      writeLocalCache(userId, loaded);
    } finally {
      setLoading(false);
    }
  }, [userId, enabled, showToast]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const addApplication = useCallback(
    async (input: {
      company: string;
      role: string;
      applied_date?: string;
      reply?: string;
    }): Promise<boolean> => {
      if (!userId) return false;
      const company = input.company.trim().slice(0, 120);
      const role = input.role.trim().slice(0, 120);
      if (!company || !role) return false;

      const applied_date = input.applied_date || getTodayLocalDateStr();
      const reply = (input.reply ?? 'Waiting').trim().slice(0, 120) || 'Waiting';

      const tempRow: JobApplicationRow = {
        id: `local-${Date.now()}`,
        user_id: userId,
        company,
        role,
        applied_date,
        reply,
        created_at: new Date().toISOString(),
      };

      const prev = applications;
      const optimistic = [tempRow, ...applications];
      setApplications(optimistic);
      writeLocalCache(userId, optimistic);

      if (!isSupabaseConfigured || needsMigration) {
        showToast({ message: 'Application logged.', variant: 'success' });
        return true;
      }

      const { data, error } = await supabase
        .from('job_applications')
        .insert({ user_id: userId, company, role, applied_date, reply })
        .select('*')
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          setNeedsMigration(true);
          return true;
        }
        setApplications(prev);
        writeLocalCache(userId, prev);
        showToast({ message: `Could not log application: ${error.message}`, variant: 'error' });
        return false;
      }

      if (data) {
        setApplications((curr) => {
          const next = curr.map((a) => (a.id === tempRow.id ? (data as JobApplicationRow) : a));
          writeLocalCache(userId, next);
          return next;
        });
      }
      showToast({ message: 'Application logged.', variant: 'success' });
      return true;
    },
    [userId, applications, needsMigration, showToast],
  );

  const updateReply = useCallback(
    async (id: string, reply: string): Promise<void> => {
      if (!userId) return;
      const cleanReply = reply.trim().slice(0, 120) || 'Waiting';
      const prev = applications;
      const optimistic = applications.map((a) => (a.id === id ? { ...a, reply: cleanReply } : a));
      setApplications(optimistic);
      writeLocalCache(userId, optimistic);

      if (!isSupabaseConfigured || needsMigration || id.startsWith('local-')) return;

      const { error } = await supabase
        .from('job_applications')
        .update({ reply: cleanReply })
        .eq('id', id);

      if (error) {
        setApplications(prev);
        writeLocalCache(userId, prev);
        showToast({ message: `Could not update reply: ${error.message}`, variant: 'error' });
      }
    },
    [userId, applications, needsMigration, showToast],
  );

  return {
    applications,
    loading,
    needsMigration,
    addApplication,
    updateReply,
  };
}
