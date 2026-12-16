import { RefreshCw, Sparkles } from 'lucide-react';
import type { DailyBriefing } from '../types';
import { MarkdownText } from './MarkdownText';

interface DailyBriefingCardProps {
  briefing: DailyBriefing | null;
  loading: boolean;
  error: string | null;
  fallbackReason?: string | null;
  onGenerate: (forceRefresh?: boolean) => void;
}

export function DailyBriefingCard({
  briefing,
  loading,
  error,
  fallbackReason,
  onGenerate,
}: DailyBriefingCardProps) {
  return (
    <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)] mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#d6ff4d] text-[#0b0d12]">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div>
            <span className="mono-label text-[var(--mut)] block">Daily AI Briefing</span>
            {briefing?.provider && (
              <span className="text-[0.7rem] text-[var(--mut)] block">
                via {briefing.provider} · 1 cached call/day
              </span>
            )}
            {fallbackReason && (
              <span className="text-[10px] text-amber-600 dark:text-amber-300 block">
                Gemini note: {fallbackReason}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onGenerate(Boolean(briefing))}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0b0d12] text-white dark:bg-white dark:text-[#0b0d12] mono-label text-xs hover:opacity-90 disabled:opacity-50 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Generating…' : briefing ? 'Refresh briefing' : 'Get today’s briefing'}
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 mt-1" role="alert">
          {error}
        </p>
      )}

      {loading && !briefing ? (
        <div className="space-y-2 mt-3" aria-busy="true">
          <div className="h-3 w-4/5 rounded-full cp-skeleton" />
          <div className="h-3 w-3/5 rounded-full cp-skeleton" />
          <div className="h-3 w-2/3 rounded-full cp-skeleton" />
        </div>
      ) : briefing ? (
        <MarkdownText text={briefing.content} className="text-sm text-[var(--ink)] mt-3 cp-handoff" />
      ) : (
        <p className="text-xs text-[var(--mut)] mt-1">
          Click “Get today’s briefing” for your top 3 tasks, due flashcards, a 10-minute fallback,
          and one grounded pattern insight.
        </p>
      )}
    </div>
  );
}
