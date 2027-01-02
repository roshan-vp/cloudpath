import { ArrowUpRight, CheckCircle2, RotateCcw } from 'lucide-react';
import type { DueRetestTarget } from '../lib/roadmapEngine';

interface RetestBannerProps {
  target: DueRetestTarget;
  saving: boolean;
  onPass: (nodeId: string) => void;
  onFail: (nodeId: string) => void;
}

export function RetestBanner({ target, saving, onPass, onFail }: RetestBannerProps) {
  const { phase, node } = target;

  return (
    <section
      aria-label="Two-week recall re-test"
      className="rounded-[24px] p-5 bg-[var(--gray)] border-2 border-[#2a93fb] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="mono-label px-2.5 py-0.5 rounded-full bg-[#2a93fb] text-white font-semibold">
          Bi-Weekly Re-Test
        </span>
        <span className="mono-label text-[11px] text-[var(--mut)]">
          Phase {phase.index} · {phase.title}
        </span>
      </div>

      <div>
        <h2 className="font-semibold text-base sm:text-lg">{node.title}</h2>
        <p className="text-xs sm:text-sm text-[var(--mut)] mt-1">
          Re-run this task from memory without notes or AI:{' '}
          <span className="text-[var(--ink)]">{node.handsOnTask}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <a
          href={node.resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mono-label text-[11px] text-[#0a63e8] dark:text-[#7cc6ff] inline-flex items-center gap-1 hover:underline"
        >
          Reference: {node.resource.title}
          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        </a>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => onFail(node.id)}
            className="px-4 py-2 rounded-full border border-[var(--line)] bg-[var(--bg)] mono-label text-xs inline-flex items-center gap-1.5 hover:border-amber-500 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Failed — Reopen Node
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onPass(node.id)}
            className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Passed From Memory
          </button>
        </div>
      </div>
    </section>
  );
}
