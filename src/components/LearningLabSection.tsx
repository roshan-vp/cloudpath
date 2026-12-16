import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Bug,
  CheckCircle2,
  Mic,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type { CalibrationBucket, ConfidenceLevel, ReviewRating } from '../lib/sm2';
import type {
  Deck,
  ErrorLogEntry,
  Flashcard,
  LearningLogEntry,
  SkillLevel,
  SkillMastery,
  TeachSession,
} from '../types';

interface Props {
  decks: Deck[];
  cards: Flashcard[];
  dueCards: Flashcard[];
  calibration: CalibrationBucket[];
  learningLogs: LearningLogEntry[];
  errorLogs: ErrorLogEntry[];
  teachSessions: TeachSession[];
  skills: SkillMastery[];
  onCreateDeck: (title: string, description?: string) => Promise<Deck | null>;
  onCreateCard: (input: {
    deck_id?: string;
    front: string;
    back: string;
    tags?: string[];
  }) => Promise<Flashcard | null>;
  onDeleteCard: (id: string) => Promise<void>;
  onReviewCard: (
    card: Flashcard,
    rating: ReviewRating,
    confidence: ConfidenceLevel,
  ) => Promise<void>;
  onAddLearningLog: (topic: string, recallText: string) => Promise<unknown>;
  onAddErrorLog: (input: {
    topic: string;
    what_happened: string;
    why: string;
    fix: string;
  }) => Promise<unknown>;
  onMarkErrorReviewed: (entry: ErrorLogEntry) => Promise<void>;
  onSaveTeachSession: (params: {
    topic: string;
    notes: string;
    audioBlob?: Blob | null;
  }) => Promise<unknown>;
  onGetSignedAudioUrl: (path: string) => Promise<string | null>;
  onSetSkillLevel: (skill: string, level: SkillLevel) => Promise<void>;
}

const SKILL_LEVELS: Array<{ value: SkillLevel; label: string }> = [
  { value: 'seen', label: 'Seen' },
  { value: 'practiced', label: 'Practiced' },
  { value: 'can_do_alone', label: 'Can do alone' },
  { value: 'can_teach', label: 'Can teach' },
];

export function LearningLabSection({
  decks,
  cards,
  dueCards,
  calibration,
  learningLogs,
  errorLogs,
  teachSessions,
  skills,
  onCreateDeck,
  onCreateCard,
  onDeleteCard,
  onReviewCard,
  onAddLearningLog,
  onAddErrorLog,
  onMarkErrorReviewed,
  onSaveTeachSession,
  onGetSignedAudioUrl,
  onSetSkillLevel,
}: Props) {
  // Flashcards state
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [confidence, setConfidence] = useState<ConfidenceLevel | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [tagsText, setTagsText] = useState('');

  // Active recall state
  const [recallTopic, setRecallTopic] = useState('');
  const [recallText, setRecallText] = useState('');

  // Error log state
  const [errTopic, setErrTopic] = useState('');
  const [errWhat, setErrWhat] = useState('');
  const [errWhy, setErrWhy] = useState('');
  const [errFix, setErrFix] = useState('');
  const [errSearch, setErrSearch] = useState('');
  const [reviewOldMode, setReviewOldMode] = useState(false);

  // Teach it out loud state
  const [teachTopic, setTeachTopic] = useState('');
  const [teachNotes, setTeachNotes] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [playingSessionId, setPlayingSessionId] = useState<string | null>(null);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  // Custom skill input
  const [newSkill, setNewSkill] = useState('');

  useEffect(() => {
    return () => {
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    };
  }, [audioPreviewUrl]);

  const queueCards = useMemo(() => {
    if (selectedDeckId === 'all') return dueCards;
    return dueCards.filter((c) => c.deck_id === selectedDeckId);
  }, [dueCards, selectedDeckId]);

  const activeCard = queueCards[0] ?? null;

  const handleRateCard = async (rating: ReviewRating) => {
    if (!activeCard || !confidence) return;
    await onReviewCard(activeCard, rating, confidence);
    setConfidence(null);
    setRevealed(false);
  };

  const handleCreateDeck = async (e: FormEvent) => {
    e.preventDefault();
    if (!newDeckTitle.trim()) return;
    const d = await onCreateDeck(newDeckTitle);
    if (d) {
      setSelectedDeckId(d.id);
      setNewDeckTitle('');
    }
  };

  const handleCreateCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const created = await onCreateCard({
      deck_id: selectedDeckId !== 'all' ? selectedDeckId : decks[0]?.id,
      front,
      back,
      tags,
    });
    if (created) {
      setFront('');
      setBack('');
      setTagsText('');
    }
  };

  const handleSaveRecall = async (e: FormEvent) => {
    e.preventDefault();
    if (!recallText.trim()) return;
    await onAddLearningLog(recallTopic || 'Study recall', recallText);
    setRecallTopic('');
    setRecallText('');
  };

  const handleSaveError = async (e: FormEvent) => {
    e.preventDefault();
    if (!errTopic.trim() || !errWhat.trim()) return;
    await onAddErrorLog({
      topic: errTopic,
      what_happened: errWhat,
      why: errWhy,
      fix: errFix,
    });
    setErrTopic('');
    setErrWhat('');
    setErrWhy('');
    setErrFix('');
  };

  const filteredErrors = useMemo(() => {
    const q = errSearch.trim().toLowerCase();
    const list = errorLogs.filter((e) => {
      if (!q) return true;
      return `${e.topic} ${e.what_happened} ${e.why} ${e.fix}`.toLowerCase().includes(q);
    });
    if (reviewOldMode) {
      return [...list].sort((a, b) => {
        if ((a.reviewed_count || 0) !== (b.reviewed_count || 0)) {
          return (a.reviewed_count || 0) - (b.reviewed_count || 0);
        }
        return a.date.localeCompare(b.date);
      });
    }
    return list;
  }, [errorLogs, errSearch, reviewOldMode]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setAudioBlob(blob);
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        setAudioPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      alert('Microphone permission is required to record audio.');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleSaveTeach = async (e: FormEvent) => {
    e.preventDefault();
    if (!teachTopic.trim() && !teachNotes.trim() && !audioBlob) return;
    await onSaveTeachSession({
      topic: teachTopic || 'Weekly cloud concept',
      notes: teachNotes,
      audioBlob,
    });
    setTeachTopic('');
    setTeachNotes('');
    setAudioBlob(null);
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
      setAudioPreviewUrl(null);
    }
  };

  const handlePlaySavedAudio = async (session: TeachSession) => {
    if (!session.audio_path) return;
    const url = await onGetSignedAudioUrl(session.audio_path);
    if (url) {
      setPlayingSessionId(session.id);
      setPlaybackUrl(url);
    }
  };

  return (
    <section className="space-y-6">
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• Learning Science</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          Test yourself before it feels easy.{' '}
          <span className="text-[var(--mut)]">Recall beats passive watching.</span>
        </h2>
      </div>

      {/* Row 1: Flashcards SM-2 Queue + Calibration Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Flashcard Review Queue */}
        <div className="lg:col-span-7 rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0a63e8]" />
              <h3 className="font-medium text-lg">
                Due Today ({queueCards.length} / {cards.length} cards)
              </h3>
            </div>

            <select
              aria-label="Filter flashcards by deck"
              value={selectedDeckId}
              onChange={(e) => {
                setSelectedDeckId(e.target.value);
                setConfidence(null);
                setRevealed(false);
              }}
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs"
            >
              <option value="all">All decks</option>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>

          {activeCard ? (
            <div className="rounded-[20px] p-5 bg-[var(--bg)] border border-[var(--line)]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex flex-wrap gap-1.5">
                  {activeCard.tags.map((tag) => (
                    <span
                      key={tag}
                      className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] text-[var(--mut)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Delete flashcard"
                  onClick={() => onDeleteCard(activeCard.id)}
                  className="p-1.5 rounded-full text-[var(--mut)] hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <p className="text-lg font-medium leading-snug mb-4">{activeCard.front}</p>

              {!revealed ? (
                <div className="space-y-3">
                  <div>
                    <span className="mono-label text-[var(--mut)] block mb-2">
                      1. Rate your confidence BEFORE revealing:
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          [1, '1 · Guessing'],
                          [2, '2 · Unsure'],
                          [3, '3 · Confident'],
                        ] as Array<[ConfidenceLevel, string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setConfidence(val)}
                          className={`py-2 px-3 rounded-xl border text-xs font-medium transition ${
                            confidence === val
                              ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12] dark:bg-[#d6ff4d] dark:text-[#0b0d12]'
                              : 'border-[var(--line)] hover:bg-[var(--gray)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!confidence}
                    onClick={() => setRevealed(true)}
                    className="w-full py-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold disabled:opacity-40 transition"
                  >
                    {confidence ? 'Reveal Answer' : 'Pick confidence level first'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[var(--gray)] p-4 text-sm whitespace-pre-line border border-[var(--line)]">
                    {activeCard.back}
                  </div>
                  <div>
                    <span className="mono-label text-[var(--mut)] block mb-2">
                      2. How well did you recall it? (SM-2)
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          [1, 'Again (1d)', 'border-red-500/40 text-red-600 dark:text-red-300'],
                          [2, 'Hard', 'border-amber-500/40 text-amber-700 dark:text-amber-300'],
                          [3, 'Good', 'border-blue-500/40 text-blue-600 dark:text-blue-300'],
                          [4, 'Easy', 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'],
                        ] as Array<[ReviewRating, string, string]>
                      ).map(([rating, label, cls]) => (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => handleRateCard(rating)}
                          className={`py-2.5 px-2 rounded-xl border text-xs font-semibold hover:bg-[var(--gray)] transition ${cls}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[20px] border border-dashed border-[var(--line)] p-6 text-center text-sm text-[var(--mut)]">
              No cards due right now. Add a new flashcard below to build your queue.
            </div>
          )}

          {/* Add Deck & Add Card Forms */}
          <div className="mt-5 pt-4 border-t border-[var(--line)] grid grid-cols-1 md:grid-cols-2 gap-4">
            <form onSubmit={handleCreateCard} className="space-y-2 md:col-span-2">
              <span className="mono-label text-[var(--mut)] block">Add Flashcard</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={front}
                  onChange={(e) => setFront(e.target.value)}
                  placeholder="Front (question or CLI prompt)…"
                  className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
                />
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="Tags (comma-separated, e.g. aws, iam)"
                  className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={back}
                  onChange={(e) => setBack(e.target.value)}
                  placeholder="Back (concise answer)…"
                  className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[#0b0d12] text-white dark:bg-[#d6ff4d] dark:text-[#0b0d12] mono-label font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add card
                </button>
              </div>
            </form>

            <form onSubmit={handleCreateDeck} className="flex gap-2 md:col-span-2">
              <input
                type="text"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
                placeholder="New deck name (e.g. Terraform, Linux CLI)…"
                className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full border border-[var(--line)] mono-label text-xs hover:bg-[var(--bg)]"
              >
                Create deck
              </button>
            </form>
          </div>
        </div>

        {/* Confidence Calibration Chart */}
        <div className="lg:col-span-5 rounded-[24px] p-6 bg-[var(--blk)] text-white flex flex-col justify-between">
          <div>
            <span className="mono-label text-[#d6ff4d]">Metacognition</span>
            <h3 className="font-medium text-lg mt-1">Confidence Calibration</h3>
            <p className="text-xs text-white/70 mt-1">
              Compares your pre-reveal confidence against actual recall accuracy (Good/Easy).
            </p>

            <div className="mt-5 space-y-4">
              {calibration.map((bucket) => (
                <div key={bucket.confidence}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium">{bucket.label}</span>
                    <span className="font-mono text-white/80">
                      {bucket.total > 0
                        ? `${bucket.accuracyPct}% (${bucket.correct}/${bucket.total})`
                        : 'No reviews yet'}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#d6ff4d] transition-all"
                      style={{ width: `${bucket.accuracyPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Recall Box */}
          <form onSubmit={handleSaveRecall} className="mt-6 pt-5 border-t border-white/15 space-y-2">
            <span className="mono-label text-[#d6ff4d] block">Active Recall</span>
            <h4 className="font-medium text-sm">End-of-session: Write what you remember</h4>
            <input
              type="text"
              value={recallTopic}
              onChange={(e) => setRecallTopic(e.target.value)}
              placeholder="Topic (e.g. VPC subnets & route tables)"
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/50"
            />
            <textarea
              rows={3}
              value={recallText}
              onChange={(e) => setRecallText(e.target.value)}
              placeholder="Close notes first. Brain-dump everything you remember…"
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/50"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95"
            >
              Save to learning log
            </button>
          </form>
        </div>
      </div>

      {/* Recent Active Recall Entries */}
      {learningLogs.length > 0 && (
        <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)]">
          <span className="mono-label text-[var(--mut)] block mb-2">Recent Active Recall Log</span>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {learningLogs.slice(0, 3).map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3.5 text-xs"
              >
                <div className="flex justify-between gap-2 text-[var(--mut)] mono-label text-[10px] mb-1">
                  <span>{entry.topic}</span>
                  <span>{entry.date}</span>
                </div>
                <p className="line-clamp-3 text-[var(--ink)]">{entry.recall_text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 2: Error Log + Weekly Teach It Out Loud */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Error Log */}
        <div className="lg:col-span-7 rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Bug className="w-4 h-4 text-red-500" />
              <h3 className="font-medium text-lg">Error Log</h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReviewOldMode((v) => !v)}
                className={`mono-label px-3 py-1.5 rounded-full border text-xs inline-flex items-center gap-1 transition ${
                  reviewOldMode
                    ? 'bg-[#0b0d12] text-[#d6ff4d] border-[#0b0d12]'
                    : 'border-[var(--line)] text-[var(--mut)]'
                }`}
              >
                <RotateCcw className="w-3 h-3" />
                Review old mistakes
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveError} className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
            <input
              type="text"
              value={errTopic}
              onChange={(e) => setErrTopic(e.target.value)}
              placeholder="Topic (e.g. Terraform state lock)"
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
            />
            <input
              type="text"
              value={errWhat}
              onChange={(e) => setErrWhat(e.target.value)}
              placeholder="What happened?"
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
            />
            <input
              type="text"
              value={errWhy}
              onChange={(e) => setErrWhy(e.target.value)}
              placeholder="Why did it fail?"
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={errFix}
                onChange={(e) => setErrFix(e.target.value)}
                placeholder="Fix / takeaway"
                className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold"
              >
                Log
              </button>
            </div>
          </form>

          <div className="relative mb-3">
            <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={errSearch}
              onChange={(e) => setErrSearch(e.target.value)}
              placeholder="Search errors by topic, cause, or fix…"
              className="w-full pl-8 pr-3 py-2 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs"
            />
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {filteredErrors.length === 0 ? (
              <p className="text-xs text-[var(--mut)] text-center py-6">
                No logged mistakes yet. Every bug you document here saves hours later.
              </p>
            ) : (
              filteredErrors.map((err) => (
                <div
                  key={err.id}
                  className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{err.topic}</span>
                    <div className="flex items-center gap-2">
                      <span className="mono-label text-[10px] text-[var(--mut)]">{err.date}</span>
                      <button
                        type="button"
                        onClick={() => onMarkErrorReviewed(err)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--gray)] hover:bg-[#d6ff4d] hover:text-[#0b0d12] mono-label text-[10px] transition"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Reviewed ({err.reviewed_count})
                      </button>
                    </div>
                  </div>
                  <p>
                    <b>What:</b> {err.what_happened}
                  </p>
                  {err.why && (
                    <p className="text-[var(--mut)]">
                      <b>Why:</b> {err.why}
                    </p>
                  )}
                  {err.fix && (
                    <p className="text-emerald-700 dark:text-emerald-300">
                      <b>Fix:</b> {err.fix}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Weekly Teach It Out Loud */}
        <div className="lg:col-span-5 rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)] flex flex-col justify-between">
          <div>
            <span className="mono-label text-[#0a63e8]">Feynman Technique</span>
            <h3 className="font-medium text-lg mt-0.5">Weekly “Teach it out loud”</h3>
            <p className="text-xs text-[var(--mut)] mt-1">
              Explain a concept in plain English without looking at notes. Stored privately in
              Supabase Storage.
            </p>

            <form onSubmit={handleSaveTeach} className="mt-4 space-y-2.5">
              <input
                type="text"
                value={teachTopic}
                onChange={(e) => setTeachTopic(e.target.value)}
                placeholder="Concept to teach (e.g. How DNS + ALB route traffic)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
              />
              <textarea
                rows={3}
                value={teachNotes}
                onChange={(e) => setTeachNotes(e.target.value)}
                placeholder="Key points or gaps you noticed while speaking…"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
              />

              <div className="flex flex-wrap items-center gap-2">
                {!recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="px-4 py-2 rounded-full bg-[#0b0d12] text-white dark:bg-white dark:text-[#0b0d12] mono-label text-xs inline-flex items-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#d6ff4d] dark:text-[#0a63e8]" />
                    Record audio
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="px-4 py-2 rounded-full bg-red-600 text-white mono-label text-xs inline-flex items-center gap-1.5 animate-pulse"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop recording
                  </button>
                )}

                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold"
                >
                  Save session
                </button>
              </div>

              {audioPreviewUrl && (
                <audio controls src={audioPreviewUrl} className="w-full h-9 mt-2" />
              )}
            </form>
          </div>

          {teachSessions.length > 0 && (
            <div className="mt-4 pt-3 border-t border-[var(--line)] space-y-2 max-h-40 overflow-y-auto">
              {teachSessions.slice(0, 4).map((ts) => (
                <div
                  key={ts.id}
                  className="rounded-xl bg-[var(--bg)] border border-[var(--line)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{ts.topic}</span>
                    {ts.audio_path && (
                      <button
                        type="button"
                        onClick={() => handlePlaySavedAudio(ts)}
                        className="inline-flex items-center gap-1 text-[#0a63e8] dark:text-[#7cc6ff] mono-label text-[10px]"
                      >
                        <Play className="w-3 h-3" />
                        Play
                      </button>
                    )}
                  </div>
                  {playingSessionId === ts.id && playbackUrl && (
                    <audio controls autoPlay src={playbackUrl} className="w-full h-8 mt-1.5" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Skill Mastery Matrix */}
      <div className="rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <span className="mono-label text-[var(--mut)]">Competency Matrix</span>
            <h3 className="font-medium text-lg">Skill Mastery Levels</h3>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newSkill.trim()) return;
              onSetSkillLevel(newSkill.trim(), 'seen');
              setNewSkill('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              placeholder="Add skill (e.g. IAM, Helm)…"
              className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-xs"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-full bg-[#0b0d12] text-white dark:bg-[#d6ff4d] dark:text-[#0b0d12] mono-label text-xs"
            >
              Add
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {skills.map((s) => (
            <div
              key={s.skill}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg)] border border-[var(--line)] px-4 py-2.5"
            >
              <span className="font-medium text-sm">{s.skill}</span>
              <div className="flex flex-wrap gap-1">
                {SKILL_LEVELS.map((lvl) => (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => onSetSkillLevel(s.skill, lvl.value)}
                    className={`mono-label text-[10px] px-2.5 py-1 rounded-full border transition ${
                      s.level === lvl.value
                        ? 'bg-[#d6ff4d] text-[#0b0d12] border-[#d6ff4d] font-semibold'
                        : 'border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
