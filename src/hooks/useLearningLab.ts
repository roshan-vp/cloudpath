import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatLocalDate, getWeekStartStr } from '../lib/dates';
import {
  calculateSM2,
  computeCalibration,
  type ConfidenceLevel,
  type ReviewRating,
} from '../lib/sm2';
import type {
  CardReview,
  Deck,
  ErrorLogEntry,
  Flashcard,
  LearningLogEntry,
  SkillLevel,
  SkillMastery,
  TeachSession,
  ToastItem,
} from '../types';

export const DEFAULT_CLOUD_SKILLS = [
  'Linux',
  'Networking',
  'Git',
  'Python',
  'AWS',
  'Terraform',
  'Docker',
  'CI/CD',
  'Kubernetes',
  'Monitoring',
];

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

export function useLearningLab(userId: string | undefined, showToast: ShowToastFn) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [reviews, setReviews] = useState<CardReview[]>([]);
  const [learningLogs, setLearningLogs] = useState<LearningLogEntry[]>([]);
  const [errorLogs, setErrorLogs] = useState<ErrorLogEntry[]>([]);
  const [teachSessions, setTeachSessions] = useState<TeachSession[]>([]);
  const [skills, setSkills] = useState<SkillMastery[]>([]);
  const [loading, setLoading] = useState(true);

  const todayStr = formatLocalDate();
  const weekStartStr = getWeekStartStr();

  const loadAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dkRes, cdRes, rvRes, llRes, elRes, tsRes, smRes] = await Promise.all([
        supabase.from('decks').select('*').order('created_at', { ascending: true }),
        supabase.from('cards').select('*').order('next_due', { ascending: true }),
        supabase.from('reviews').select('*').order('reviewed_at', { ascending: false }).limit(500),
        supabase.from('learning_log').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.from('error_logs').select('*').order('date', { ascending: false }).limit(100),
        supabase.from('teach_sessions').select('*').order('created_at', { ascending: false }).limit(20),
        supabase.from('skill_mastery').select('*').order('skill', { ascending: true }),
      ]);

      if (dkRes.data) setDecks(dkRes.data as Deck[]);
      if (cdRes.data) setCards(cdRes.data as Flashcard[]);
      if (rvRes.data) setReviews(rvRes.data as CardReview[]);
      if (llRes.data) setLearningLogs(llRes.data as LearningLogEntry[]);
      if (elRes.data) setErrorLogs(elRes.data as ErrorLogEntry[]);
      if (tsRes.data) setTeachSessions(tsRes.data as TeachSession[]);

      if (smRes.data && smRes.data.length > 0) {
        setSkills(smRes.data as SkillMastery[]);
      } else if (smRes.data && smRes.data.length === 0) {
        const seedRows = DEFAULT_CLOUD_SKILLS.map((skill) => ({
          skill,
          level: 'seen' as SkillLevel,
        }));
        const { data: seeded } = await supabase.from('skill_mastery').insert(seedRows).select('*');
        if (seeded) setSkills(seeded as SkillMastery[]);
      }
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Failed to load Learning Lab',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const dueCards = useMemo(
    () => cards.filter((c) => c.next_due <= todayStr),
    [cards, todayStr],
  );

  const calibration = useMemo(() => computeCalibration(reviews), [reviews]);

  const createDeck = useCallback(
    async (title: string, description = '') => {
      if (!userId) return null;
      const clean = title.trim().slice(0, 100);
      if (!clean) return null;
      const { data, error } = await supabase
        .from('decks')
        .insert({ title: clean, description: description.trim().slice(0, 240) })
        .select('*')
        .single();
      if (error) {
        showToast({ message: `Deck error: ${error.message}`, variant: 'error' });
        return null;
      }
      const deck = data as Deck;
      setDecks((prev) => [...prev, deck]);
      return deck;
    },
    [userId, showToast],
  );

  const createCard = useCallback(
    async (input: { deck_id?: string; front: string; back: string; tags?: string[] }) => {
      if (!userId) return null;
      const front = input.front.trim().slice(0, 400);
      const back = input.back.trim().slice(0, 1200);
      if (!front || !back) return null;

      let deckId = input.deck_id;
      if (!deckId) {
        const tagTerms = (input.tags ?? [])
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        const matchedDeck =
          tagTerms.length > 0
            ? decks.find((d) => tagTerms.some((t) => d.title.toLowerCase().includes(t)))
            : undefined;
        if (matchedDeck) {
          deckId = matchedDeck.id;
        } else if (decks.length > 0) {
          deckId = decks[0].id;
        } else {
          const created = await createDeck('Cloud & DevOps Core', 'Spaced repetition flashcards');
          if (!created) return null;
          deckId = created.id;
        }
      }

      const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 6);
      const { data, error } = await supabase
        .from('cards')
        .insert({
          deck_id: deckId,
          front,
          back,
          tags,
          next_due: todayStr,
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Card error: ${error.message}`, variant: 'error' });
        return null;
      }
      const saved = data as Flashcard;
      setCards((prev) => [...prev, saved]);
      showToast({ message: 'Flashcard added', variant: 'success' });
      return saved;
    },
    [userId, decks, createDeck, todayStr, showToast],
  );

  const deleteCard = useCallback(
    async (cardId: string) => {
      const prev = cards;
      setCards((curr) => curr.filter((c) => c.id !== cardId));
      const { error } = await supabase.from('cards').delete().eq('id', cardId);
      if (error) {
        setCards(prev);
        showToast({ message: `Delete card failed: ${error.message}`, variant: 'error' });
      }
    },
    [cards, showToast],
  );

  const reviewCard = useCallback(
    async (card: Flashcard, rating: ReviewRating, confidence: ConfidenceLevel) => {
      if (!userId) return;
      const next = calculateSM2(
        {
          ease_factor: card.ease_factor,
          interval_days: card.interval_days,
          repetitions: card.repetitions,
        },
        rating,
        todayStr,
      );

      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, ...next } : c)));

      const [cardRes, revRes] = await Promise.all([
        supabase
          .from('cards')
          .update({
            ease_factor: next.ease_factor,
            interval_days: next.interval_days,
            repetitions: next.repetitions,
            next_due: next.next_due,
          })
          .eq('id', card.id),
        supabase
          .from('reviews')
          .insert({
            card_id: card.id,
            rating,
            confidence,
            next_due: next.next_due,
          })
          .select('*')
          .single(),
      ]);

      if (cardRes.error || revRes.error) {
        showToast({
          message: cardRes.error?.message || revRes.error?.message || 'Review save failed',
          variant: 'error',
        });
      } else if (revRes.data) {
        setReviews((prev) => [revRes.data as CardReview, ...prev]);
      }
    },
    [userId, todayStr, showToast],
  );

  const addLearningLog = useCallback(
    async (topic: string, recallText: string, focusSessionId?: string | null) => {
      if (!userId) return null;
      const cleanRecall = recallText.trim().slice(0, 2000);
      if (!cleanRecall) return null;
      const { data, error } = await supabase
        .from('learning_log')
        .insert({
          date: todayStr,
          topic: topic.trim().slice(0, 120) || 'Study recall',
          recall_text: cleanRecall,
          focus_session_id: focusSessionId ?? null,
        })
        .select('*')
        .single();
      if (error) {
        showToast({ message: `Recall log error: ${error.message}`, variant: 'error' });
        return null;
      }
      const saved = data as LearningLogEntry;
      setLearningLogs((prev) => [saved, ...prev]);
      showToast({ message: 'Active recall saved to learning log', variant: 'success' });
      return saved;
    },
    [userId, todayStr, showToast],
  );

  const addErrorLog = useCallback(
    async (input: { topic: string; what_happened: string; why: string; fix: string }) => {
      if (!userId) return null;
      const topic = input.topic.trim().slice(0, 100);
      const what = input.what_happened.trim().slice(0, 600);
      if (!topic || !what) return null;

      const { data, error } = await supabase
        .from('error_logs')
        .insert({
          date: todayStr,
          topic,
          what_happened: what,
          why: input.why.trim().slice(0, 600),
          fix: input.fix.trim().slice(0, 600),
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Error log failed: ${error.message}`, variant: 'error' });
        return null;
      }
      const saved = data as ErrorLogEntry;
      setErrorLogs((prev) => [saved, ...prev]);
      showToast({ message: 'Logged mistake for future review', variant: 'success' });
      return saved;
    },
    [userId, todayStr, showToast],
  );

  const markErrorReviewed = useCallback(
    async (entry: ErrorLogEntry) => {
      const nextCount = (entry.reviewed_count || 0) + 1;
      const nowIso = new Date().toISOString();
      setErrorLogs((prev) =>
        prev.map((e) =>
          e.id === entry.id ? { ...e, reviewed_count: nextCount, last_reviewed_at: nowIso } : e,
        ),
      );
      await supabase
        .from('error_logs')
        .update({ reviewed_count: nextCount, last_reviewed_at: nowIso })
        .eq('id', entry.id);
    },
    [],
  );

  const saveTeachSession = useCallback(
    async (params: { topic: string; notes: string; audioBlob?: Blob | null }) => {
      if (!userId) return null;
      const topic = params.topic.trim().slice(0, 140) || 'Weekly concept explanation';
      let audioPath: string | null = null;

      if (params.audioBlob && params.audioBlob.size > 0) {
        const ext = params.audioBlob.type.includes('mp4') ? 'm4a' : 'webm';
        const path = `${userId}/${weekStartStr}-${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('teach-audio')
          .upload(path, params.audioBlob, { contentType: params.audioBlob.type || 'audio/webm' });

        if (uploadErr) {
          showToast({
            message: `Audio upload failed (${uploadErr.message}); saving notes only.`,
            variant: 'error',
          });
        } else {
          audioPath = path;
        }
      }

      const { data, error } = await supabase
        .from('teach_sessions')
        .insert({
          week_start: weekStartStr,
          topic,
          notes: params.notes.trim().slice(0, 2000),
          audio_path: audioPath,
        })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Teach session save failed: ${error.message}`, variant: 'error' });
        return null;
      }
      const saved = data as TeachSession;
      setTeachSessions((prev) => [saved, ...prev]);
      showToast({ message: 'Teach-out-loud session saved', variant: 'success' });
      return saved;
    },
    [userId, weekStartStr, showToast],
  );

  const getTeachAudioSignedUrl = useCallback(async (audioPath: string) => {
    const { data, error } = await supabase.storage
      .from('teach-audio')
      .createSignedUrl(audioPath, 300);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }, []);

  const setSkillLevel = useCallback(
    async (skillName: string, level: SkillLevel) => {
      if (!userId) return;
      const nowIso = new Date().toISOString();
      setSkills((prev) => {
        const idx = prev.findIndex((s) => s.skill === skillName);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], level, updated_at: nowIso };
          return copy;
        }
        return [...prev, { id: `temp-${skillName}`, skill: skillName, level, updated_at: nowIso }];
      });

      const { data, error } = await supabase
        .from('skill_mastery')
        .upsert({ skill: skillName, level, updated_at: nowIso }, { onConflict: 'user_id,skill' })
        .select('*')
        .single();

      if (error) {
        showToast({ message: `Skill update failed: ${error.message}`, variant: 'error' });
      } else if (data) {
        setSkills((prev) =>
          prev.map((s) => (s.skill === skillName ? (data as SkillMastery) : s)),
        );
      }
    },
    [userId, showToast],
  );

  return {
    loading,
    decks,
    cards,
    dueCards,
    reviews,
    calibration,
    learningLogs,
    errorLogs,
    teachSessions,
    skills,
    createDeck,
    createCard,
    deleteCard,
    reviewCard,
    addLearningLog,
    addErrorLog,
    markErrorReviewed,
    saveTeachSession,
    getTeachAudioSignedUrl,
    setSkillLevel,
  };
}
