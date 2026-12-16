import { useEffect } from 'react';
import { ExternalLink, Import, RefreshCw } from 'lucide-react';
import type { NotionTask } from '../types';

interface Props {
  items: NotionTask[];
  loading: boolean;
  error: string | null;
  hasLoaded: boolean;
  onRefresh: () => void;
  onImport: (item: NotionTask) => void;
}

export function NotionTab({
  items,
  loading,
  error,
  hasLoaded,
  onRefresh,
  onImport,
}: Props) {
  useEffect(() => {
    if (!hasLoaded && !loading && !error) {
      onRefresh();
    }
  }, [hasLoaded, loading, error, onRefresh]);

  return (
    <section className="space-y-6">
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• Notion Read-Only Sync</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          Pull tasks from Notion.{' '}
          <span className="text-[var(--mut)]">Import what matters today.</span>
        </h2>
      </div>

      <div className="rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <span className="mono-label text-[var(--mut)]">Supabase Edge Function · notion-tasks</span>
            <h3 className="font-medium text-lg">Notion Database Items ({items.length})</h3>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 disabled:opacity-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-700 dark:text-red-300 mb-4"
          >
            {error}
          </div>
        )}

        {loading && items.length === 0 ? (
          <p className="text-sm text-[var(--mut)] py-8 text-center">Querying Notion via Edge Function…</p>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--mut)]">
            No items returned yet. Configure <code className="font-mono">NOTION_TOKEN</code> and{' '}
            <code className="font-mono">NOTION_DATABASE_ID</code> in Supabase secrets, then click
            Refresh.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--bg)] border border-[var(--line)] px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate">{item.title}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    {item.status && (
                      <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--gray)] text-[var(--mut)]">
                        {item.status}
                      </span>
                    )}
                    {item.dueDate && (
                      <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300">
                        Due {item.dueDate}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--line)] mono-label text-xs hover:bg-[var(--gray)] transition"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onImport(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] dark:bg-[#d6ff4d] dark:text-[#0b0d12] mono-label text-xs font-semibold hover:opacity-90 transition"
                  >
                    <Import className="w-3 h-3" />
                    Import to my tasks
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
