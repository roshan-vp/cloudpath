import { useCallback, useEffect, useRef, useState } from 'react';
import { buildConversationMemoryDigest, buildSanitizedHabitsForBot, buildTimeFlowContext } from '../lib/botContext';
import { getKolkataDateStr } from '../lib/recovery';
import { getEdgeFunctionErrorMessage, supabase } from '../lib/supabase';
import type { HabitStreakStats } from '../lib/xp';
import type {
  BotProfile,
  CoachMessage,
  CoachMode,
  DailyBriefing,
  Habit,
  ProposedAction,
  ToastItem,
} from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

function newSessionId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

export interface CoachContextPayload {
  botProfile?: BotProfile;
  habits?: Habit[];
  habitStreaks?: Record<string, HabitStreakStats>;
  includePrivateHabits?: boolean;
  checklistTotalCount?: number;
}

export function useCoach(
  userId: string | undefined,
  showToast: ShowToastFn,
  contextPayload: CoachContextPayload = {},
) {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [sessionId, setSessionId] = useState<string>(newSessionId);
  const [mode, setMode] = useState<CoachMode>('coach');
  const [streaming, setStreaming] = useState(false);
  const [usedBackup, setUsedBackup] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [usedToday, setUsedToday] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(40);
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const autoBriefAttemptedDateRef = useRef<string | null>(null);

  const todayStr = getKolkataDateStr();

  const loadCoachState = useCallback(async () => {
    if (!userId) return;
    const [msgRes, usageRes, briefRes] = await Promise.all([
      supabase
        .from('coach_messages')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(160),
      supabase.from('ai_usage').select('count').eq('date', todayStr),
      supabase.from('daily_briefings').select('*').eq('date', todayStr).maybeSingle(),
    ]);

    if (msgRes.data && msgRes.data.length > 0) {
      const list = msgRes.data as CoachMessage[];
      setMessages(list);
      setSessionId(list[list.length - 1].session_id);
    }
    if (usageRes.data) {
      const total = usageRes.data.reduce((s, r) => s + (Number(r.count) || 0), 0);
      setUsedToday(total);
    }
    if (briefRes.data) {
      setBriefing(briefRes.data as DailyBriefing);
    }
  }, [userId, todayStr]);

  const buildSanitizedContext = useCallback(() => {
    const visibleHabits = buildSanitizedHabitsForBot(
      contextPayload.habits ?? [],
      contextPayload.habitStreaks ?? {},
      Boolean(contextPayload.includePrivateHabits),
    );
    const timeFlow = buildTimeFlowContext();
    const memory = buildConversationMemoryDigest(messages, sessionId);
    return {
      botProfile: contextPayload.botProfile,
      habits: visibleHabits,
      checklistTotalCount: contextPayload.checklistTotalCount ?? 5,
      timeFlow,
      priorSessionsMemory: memory.priorSessions,
    };
  }, [
    contextPayload.botProfile,
    contextPayload.habits,
    contextPayload.habitStreaks,
    contextPayload.includePrivateHabits,
    contextPayload.checklistTotalCount,
    messages,
    sessionId,
  ]);

  const fetchOrGenerateBriefing = useCallback(
    async (forceRefresh = false) => {
      if (!userId) return;
      setBriefingLoading(true);
      setBriefingError(null);
      try {
        const { data, error } = await supabase.functions.invoke('coach', {
          body: { mode: 'briefing', force: forceRefresh, ...buildSanitizedContext() },
        });
        if (error) {
          throw new Error(
            await getEdgeFunctionErrorMessage(error, 'Unable to generate daily briefing.'),
          );
        }
        const parsed = typeof data === 'string' ? JSON.parse(data) : data;
        if (parsed?.error) throw new Error(parsed.error);
        if (parsed?.briefing) {
          setBriefing(parsed.briefing as DailyBriefing);
          setFallbackReason(
            typeof parsed.fallbackReason === 'string' ? parsed.fallbackReason : null,
          );
        } else {
          throw new Error('Daily briefing returned empty content. Check Edge Function deployment.');
        }
      } catch (err) {
        setBriefingError(err instanceof Error ? err.message : 'Unable to generate daily briefing.');
      } finally {
        setBriefingLoading(false);
      }
    },
    [userId, buildSanitizedContext],
  );

  const fetchBriefingRef = useRef(fetchOrGenerateBriefing);
  fetchBriefingRef.current = fetchOrGenerateBriefing;

  useEffect(() => {
    void loadCoachState();
  }, [loadCoachState]);

  useEffect(() => {
    let cancelled = false;
    async function ensureTodayBriefing() {
      if (!userId || autoBriefAttemptedDateRef.current === todayStr) return;
      const { data: existing } = await supabase
        .from('daily_briefings')
        .select('*')
        .eq('date', todayStr)
        .maybeSingle();
      if (cancelled) return;
      if (existing && (existing as DailyBriefing).content !== 'Show up for 10 minutes today. Never miss twice.') {
        setBriefing(existing as DailyBriefing);
        autoBriefAttemptedDateRef.current = todayStr;
      } else {
        autoBriefAttemptedDateRef.current = todayStr;
        await fetchBriefingRef.current(Boolean(existing));
      }
    }
    void ensureTodayBriefing();
    return () => {
      cancelled = true;
    };
  }, [userId, todayStr]);

  const sendMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || streaming || !userId) return;

      const userMsg: CoachMessage = {
        id: newSessionId(),
        session_id: sessionId,
        role: 'user',
        mode,
        content: clean,
        proposed_actions: [],
        created_at: new Date().toISOString(),
      };

      const assistantTempId = newSessionId();
      const assistantPlaceholder: CoachMessage = {
        id: assistantTempId,
        session_id: sessionId,
        role: 'assistant',
        mode,
        content: '',
        proposed_actions: [],
        created_at: new Date().toISOString(),
      };

      const historyPayload = messages
        .filter((m) => m.session_id === sessionId)
        .slice(-24)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
      setStreaming(true);

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const accessToken = session?.access_token;
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
        const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

        if (!accessToken || !supabaseUrl || !anonKey) {
          throw new Error('Missing Supabase auth session or URL.');
        }

        const res = await fetch(`${supabaseUrl}/functions/v1/coach`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            apikey: anonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'chat',
            mode,
            sessionId,
            message: clean,
            history: historyPayload,
            ...buildSanitizedContext(),
          }),
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.message || errJson.error || `Request failed (${res.status})`);
        }

        if (!res.body) {
          throw new Error('Empty response stream.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonStr = line.slice(5).trim();
            try {
              const evt = JSON.parse(jsonStr);
              if (evt.type === 'meta') {
                setUsedBackup(Boolean(evt.usedBackup));
                setActiveProvider(evt.provider ?? null);
                setFallbackReason(typeof evt.fallbackReason === 'string' ? evt.fallbackReason : null);
                if (typeof evt.usedToday === 'number') setUsedToday(evt.usedToday);
                if (typeof evt.dailyCap === 'number') setDailyLimit(evt.dailyCap);
                if (typeof evt.dailyLimit === 'number') setDailyLimit(evt.dailyLimit);
              } else if (evt.type === 'delta') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantTempId ? { ...m, content: m.content + (evt.text ?? '') } : m,
                  ),
                );
              } else if (evt.type === 'done') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantTempId
                      ? {
                          ...m,
                          id: evt.messageId ?? assistantTempId,
                          content: evt.cleanText ?? evt.content ?? m.content,
                          proposed_actions: (evt.proposedActions ?? []) as ProposedAction[],
                          provider: evt.provider,
                          used_backup: Boolean(evt.usedBackup),
                        }
                      : m,
                  ),
                );
              } else if (evt.type === 'error') {
                throw new Error(evt.error || 'Stream error');
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                // ignore malformed SSE chunk
              }
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Coach unavailable';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantTempId ? { ...m, content: `Error: ${msg}` } : m,
          ),
        );
        showToast({ message: msg, variant: 'error' });
      } finally {
        setStreaming(false);
      }
    },
    [streaming, userId, sessionId, mode, messages, showToast, buildSanitizedContext],
  );

  const startNewChat = useCallback(() => {
    setSessionId(newSessionId());
    setUsedBackup(false);
  }, []);

  const clearHistory = useCallback(async () => {
    if (!userId) return;
    const prev = messages;
    setMessages([]);
    setSessionId(newSessionId());
    const { error } = await supabase.from('coach_messages').delete().eq('user_id', userId);
    if (error) {
      setMessages(prev);
      showToast({ message: `Clear history failed: ${error.message}`, variant: 'error' });
    } else {
      showToast({ message: 'Coach history cleared', variant: 'info' });
    }
  }, [userId, messages, showToast]);

  const removeProposedAction = useCallback((messageId: string, actionId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, proposed_actions: m.proposed_actions.filter((a) => a.id !== actionId) }
          : m,
      ),
    );
  }, []);

  const sessionMessages = messages.filter((m) => m.session_id === sessionId);

  return {
    sessionId,
    messages: sessionMessages,
    allMessages: messages,
    allMessagesCount: messages.length,
    mode,
    setMode,
    streaming,
    usedBackup,
    fallbackReason,
    activeProvider,
    usedToday,
    dailyLimit,
    briefing,
    briefingLoading,
    briefingError,
    fetchOrGenerateBriefing,
    sendMessage,
    startNewChat,
    clearHistory,
    removeProposedAction,
  };
}
