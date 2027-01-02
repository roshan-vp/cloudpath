import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { RoadmapProgressRow, ToastItem } from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

function cacheKey(userId: string): string {
  return `cloudpath:roadmap-progress-v1:${userId}`;
}

function readLocalCache(userId: string): RoadmapProgressRow[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RoadmapProgressRow[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCache(userId: string, rows: RoadmapProgressRow[]): void {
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

function upsertRowInList(
  rows: RoadmapProgressRow[],
  next: RoadmapProgressRow,
): RoadmapProgressRow[] {
  const idx = rows.findIndex((r) => r.node === next.node);
  if (idx >= 0) {
    const copy = [...rows];
    copy[idx] = next;
    return copy;
  }
  return [...rows, next];
}

export function useRoadmapProgress(userId: string | undefined, showToast: ShowToastFn) {
  const [rows, setRows] = useState<RoadmapProgressRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [needsMigration, setNeedsMigration] = useState<boolean>(false);

  const loadProgress = useCallback(async () => {
    if (!userId) {
      setRows([]);
      setLoading(false);
      return;
    }

    const cached = readLocalCache(userId);
    if (cached.length > 0) setRows(cached);

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('roadmap_progress')
        .select('*')
        .order('updated_at', { ascending: true });

      if (error) {
        if (isMissingTableError(error)) {
          setNeedsMigration(true);
        } else {
          showToast({ message: `Failed to load progress: ${error.message}`, variant: 'error' });
        }
        return;
      }

      setNeedsMigration(false);
      const loaded = (data ?? []) as RoadmapProgressRow[];
      setRows(loaded);
      writeLocalCache(userId, loaded);
    } finally {
      setLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress]);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured || needsMigration) return;
    const channel = supabase
      .channel(`roadmap_progress:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'roadmap_progress',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldNode = (payload.old as { node?: string } | null)?.node;
            if (!oldNode) return;
            setRows((prev) => {
              const next = prev.filter((r) => r.node !== oldNode);
              writeLocalCache(userId, next);
              return next;
            });
            return;
          }
          const incoming = payload.new as RoadmapProgressRow | null;
          if (!incoming?.node) return;
          setRows((prev) => {
            const next = upsertRowInList(prev, incoming);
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

  const upsertNodeRow = useCallback(
    async (nextRow: RoadmapProgressRow): Promise<boolean> => {
      if (!userId) return false;
      const prevRows = rows;
      const optimistic = upsertRowInList(rows, nextRow);
      setRows(optimistic);
      writeLocalCache(userId, optimistic);

      if (!isSupabaseConfigured || needsMigration) {
        return true;
      }

      setSaving(true);
      try {
        const dbPayload = {
          user_id: userId,
          node: nextRow.node,
          status: nextRow.status,
          proof_link: nextRow.proof_link,
          note: nextRow.note,
          date: nextRow.date,
          solo_verified: nextRow.solo_verified,
          cost_confirmed: nextRow.cost_confirmed,
          retest_passed_at: nextRow.retest_passed_at ?? null,
          updated_at: nextRow.updated_at,
        };

        const { data, error } = await supabase
          .from('roadmap_progress')
          .upsert(dbPayload, { onConflict: 'user_id,node' })
          .select('*')
          .single();

        if (error) {
          if (isMissingTableError(error)) {
            setNeedsMigration(true);
            return true;
          }
          setRows(prevRows);
          writeLocalCache(userId, prevRows);
          showToast({ message: `Could not save proof: ${error.message}`, variant: 'error' });
          return false;
        }

        if (data) {
          setRows((curr) => {
            const next = upsertRowInList(curr, data as RoadmapProgressRow);
            writeLocalCache(userId, next);
            return next;
          });
        }
        return true;
      } finally {
        setSaving(false);
      }
    },
    [userId, rows, needsMigration, showToast],
  );

  const submitProof = useCallback(
    async (params: {
      nodeId: string;
      proofLink: string;
      note: string;
      soloVerified: boolean;
      costConfirmed: boolean;
    }): Promise<boolean> => {
      const existing = rows.find((r) => r.node === params.nodeId);
      const nowIso = new Date().toISOString();
      const ok = await upsertNodeRow({
        id: existing?.id,
        user_id: userId,
        node: params.nodeId,
        status: 'passed',
        proof_link: params.proofLink.trim(),
        note: params.note.trim(),
        date: existing?.date ?? nowIso,
        solo_verified: params.soloVerified,
        cost_confirmed: params.costConfirmed,
        retest_passed_at: existing?.status === 'reopened' ? nowIso : existing?.retest_passed_at ?? null,
        updated_at: nowIso,
      });
      if (ok) {
        showToast({ message: 'Proof saved. Next node unlocked.', variant: 'success' });
      }
      return ok;
    },
    [rows, userId, upsertNodeRow, showToast],
  );

  const markStuck = useCallback(
    async (nodeId: string, whatITried: string): Promise<boolean> => {
      const existing = rows.find((r) => r.node === nodeId);
      const nowIso = new Date().toISOString();
      return await upsertNodeRow({
        id: existing?.id,
        user_id: userId,
        node: nodeId,
        status: existing?.status === 'reopened' ? 'reopened' : 'stuck',
        proof_link: existing?.proof_link ?? '',
        note: whatITried.trim(),
        date: existing?.date ?? nowIso,
        solo_verified: existing?.solo_verified ?? false,
        cost_confirmed: existing?.cost_confirmed ?? false,
        retest_passed_at: existing?.retest_passed_at ?? null,
        updated_at: nowIso,
      });
    },
    [rows, userId, upsertNodeRow],
  );

  const resolveRetest = useCallback(
    async (nodeId: string, passed: boolean): Promise<boolean> => {
      const existing = rows.find((r) => r.node === nodeId);
      if (!existing) return false;
      const nowIso = new Date().toISOString();
      const ok = await upsertNodeRow({
        ...existing,
        status: passed ? 'passed' : 'reopened',
        retest_passed_at: passed ? nowIso : existing.retest_passed_at ?? null,
        updated_at: nowIso,
      });
      if (ok) {
        showToast({
          message: passed
            ? 'Recall check passed.'
            : 'Node reopened. Submit fresh proof to pass again.',
          variant: passed ? 'success' : 'info',
        });
      }
      return ok;
    },
    [rows, upsertNodeRow, showToast],
  );

  return {
    rows,
    loading,
    saving,
    needsMigration,
    submitProof,
    markStuck,
    resolveRetest,
  };
}
