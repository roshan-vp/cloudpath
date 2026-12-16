import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, CheckCircle2, Lock, Sparkles } from 'lucide-react';
import type { RecoveryArticle } from '../lib/recoveryArticles';
import type { RecoveryArticleProgress } from '../types';
import { ProgressActionButton, type ButtonProgressState } from './MotionPrimitives';

interface RecoveryArticleCardProps {
  articles: RecoveryArticle[];
  unlockedDay: number;
  progress: RecoveryArticleProgress[];
  todayStr: string;
  onSaveArticle: (dayNumber: number, reflection: string) => Promise<RecoveryArticleProgress | null>;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-[var(--ink)]/95">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function renderLocalBody(body: string) {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return paragraphs.map((block, idx) => {
    if (block.startsWith('## ')) {
      return (
        <h4 key={idx} className="text-base font-medium text-[var(--ink)] pt-2">
          {block.slice(3).trim()}
        </h4>
      );
    }
    if (block.startsWith('### ')) {
      return (
        <h5 key={idx} className="text-sm font-medium text-[var(--ink)] pt-1">
          {block.slice(4).trim()}
        </h5>
      );
    }

    const lines = block.split('\n');
    if (lines.every((line) => line.trim().startsWith('> '))) {
      return (
        <blockquote
          key={idx}
          className="border-l-2 border-[#2a93fb] pl-4 py-1 text-sm italic leading-relaxed text-[var(--ink)]/90 bg-[#0a63e8]/5 rounded-r-xl"
        >
          {renderInlineFormatting(
            lines.map((l) => l.trim().replace(/^>\s?/, '')).join(' '),
          )}
        </blockquote>
      );
    }

    const isBulletList = lines.every((line) => /^[-*]\s+/.test(line.trim()));
    if (isBulletList) {
      return (
        <ul key={idx} className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-[var(--ink)]/90">
          {lines.map((line, lineIdx) => (
            <li key={lineIdx}>
              {renderInlineFormatting(line.trim().replace(/^[-*]\s+/, ''))}
            </li>
          ))}
        </ul>
      );
    }

    const isNumberList = lines.every((line) => /^\d+\.\s+/.test(line.trim()));
    if (isNumberList) {
      return (
        <ol key={idx} className="list-decimal pl-5 space-y-1.5 text-sm leading-relaxed text-[var(--ink)]/90">
          {lines.map((line, lineIdx) => (
            <li key={lineIdx}>
              {renderInlineFormatting(line.trim().replace(/^\d+\.\s+/, ''))}
            </li>
          ))}
        </ol>
      );
    }

    return (
      <p key={idx} className="text-sm leading-relaxed text-[var(--ink)]/90 whitespace-pre-line">
        {renderInlineFormatting(block)}
      </p>
    );
  });
}

export function RecoveryArticleCard({
  articles,
  unlockedDay,
  progress,
  todayStr,
  onSaveArticle,
}: RecoveryArticleCardProps) {
  const [selectedDay, setSelectedDay] = useState<number>(unlockedDay);
  const [reflection, setReflection] = useState('');
  const [saveStatus, setSaveStatus] = useState<ButtonProgressState>('idle');

  const progressByDay = useMemo(() => {
    const map = new Map<number, RecoveryArticleProgress>();
    for (const item of progress) {
      map.set(item.day_number, item);
    }
    return map;
  }, [progress]);

  useEffect(() => {
    setSelectedDay((prev) => (prev < 1 || prev > unlockedDay ? unlockedDay : prev));
  }, [unlockedDay]);

  const activeArticle = useMemo(
    () => articles.find((a) => a.dayNumber === selectedDay) ?? articles[0],
    [articles, selectedDay],
  );

  const activeProgress = activeArticle ? progressByDay.get(activeArticle.dayNumber) : undefined;

  useEffect(() => {
    setReflection(activeProgress?.reflection ?? '');
  }, [activeArticle?.dayNumber, activeProgress?.reflection]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeArticle || activeArticle.dayNumber > unlockedDay || saveStatus === 'loading') return;
    setSaveStatus('loading');
    try {
      const saved = await onSaveArticle(activeArticle.dayNumber, reflection.trim());
      if (saved) {
        setSaveStatus('success');
        window.setTimeout(() => setSaveStatus('idle'), 1400);
      } else {
        setSaveStatus('idle');
      }
    } catch {
      setSaveStatus('idle');
    }
  };

  if (!activeArticle) {
    return null;
  }

  const readCount = progress.length;

  return (
    <div className="bg-[var(--gray)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-mono tracking-wider uppercase text-[var(--mut)]">
            Today&apos;s Article • {unlockedDay}/30 Unlocked • {readCount} Read
          </p>
          <h3 className="text-xl font-normal text-[var(--ink)] mt-1 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#2a93fb]" />
            <span>{activeArticle.title}</span>
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-3 py-1.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--ink)]">
            {activeArticle.readTime}
          </span>
          {activeProgress && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Read {activeProgress.read_date === todayStr ? 'today' : activeProgress.read_date}
            </span>
          )}
        </div>
      </div>

      {/* 30-day unlocked shelf: older days stay readable; future days locked */}
      <div>
        <p className="text-xs text-[var(--mut)] mb-2">
          One new reading unlocks each day (IST). Previously unlocked days stay open.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {articles.map((article) => {
            const isUnlocked = article.dayNumber <= unlockedDay;
            const isRead = progressByDay.has(article.dayNumber);
            const isCurrent = article.dayNumber === activeArticle.dayNumber;

            return (
              <button
                key={article.dayNumber}
                type="button"
                disabled={!isUnlocked}
                onClick={() => setSelectedDay(article.dayNumber)}
                title={
                  isUnlocked
                    ? `Day ${article.dayNumber}${isRead ? ' (Read)' : ''}`
                    : `Day ${article.dayNumber} unlocks on day ${article.dayNumber}`
                }
                className={`min-w-[40px] min-h-[36px] px-2 rounded-xl text-xs font-mono border transition inline-flex items-center justify-center gap-1 ${
                  isCurrent
                    ? 'bg-[#0a63e8] text-white border-[#0a63e8] font-semibold'
                    : isRead
                      ? 'bg-[#d6ff4d]/15 text-[#d6ff4d] border-[#d6ff4d]/40 hover:bg-[#d6ff4d]/25'
                      : isUnlocked
                        ? 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--mut)]'
                        : 'bg-[var(--bg)]/50 text-[var(--mut)]/60 border-[var(--line)]/60 cursor-not-allowed'
                }`}
              >
                {!isUnlocked && <Lock className="w-3 h-3" />}
                <span>{String(article.dayNumber).padStart(2, '0')}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reading pane */}
      <div className="bg-[var(--bg)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-3">
        {renderLocalBody(activeArticle.body)}
      </div>

      {/* One action */}
      <div className="bg-[#0a63e8]/10 border border-[#0a63e8]/30 rounded-2xl p-4 flex items-start gap-3">
        <Sparkles className="w-4 h-4 text-[#2a93fb] shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-mono tracking-wider uppercase text-[#2a93fb]">Today&apos;s Action</p>
          <p className="text-sm text-[var(--ink)] mt-1">{activeArticle.action}</p>
        </div>
      </div>

      {/* One reflection box */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-mono tracking-wider uppercase text-[var(--mut)]">
            Reflection (Day {activeArticle.dayNumber})
          </span>
          <textarea
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            rows={3}
            placeholder="Write one honest sentence about how you'll apply today's step..."
            className="w-full rounded-2xl bg-[var(--bg)] border border-[var(--line)] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[#0a63e8]"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--mut)]">
            Stored privately in your Recovery account only.
          </span>
          <ProgressActionButton
            status={saveStatus}
            idleLabel={activeProgress ? 'Update reflection' : 'Save reflection & mark read'}
            loadingLabel="Saving…"
            successLabel="Saved"
            className="min-h-[44px] px-5 rounded-2xl bg-[#d6ff4d] text-[#0b0d12] font-semibold text-sm hover:opacity-90 disabled:opacity-50"
          />
        </div>
      </form>
    </div>
  );
}
