import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FileCheck2,
  HelpCircle,
  Terminal,
} from 'lucide-react';
import type { NodeVisualState, RoadmapNode, RoadmapPhase, RoadmapProgressRow } from '../types';

interface NextTaskCardProps {
  phase: RoadmapPhase;
  node: RoadmapNode;
  status: NodeVisualState;
  progress: RoadmapProgressRow | null;
  onOpenProof: () => void;
  onOpenStuck: () => void;
}

export function NextTaskCard({
  phase,
  node,
  status,
  progress,
  onOpenProof,
  onOpenStuck,
}: NextTaskCardProps) {
  return (
    <section
      aria-label="Next task"
      className="rounded-[24px] p-5 sm:p-7 bg-[#0b0d12] text-white border border-white/15 shadow-xl space-y-5"
    >
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mono-label px-3 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold">
            Next Task · ~2h
          </span>
          <span className="mono-label text-xs text-white/80">
            Phase {phase.index} · {phase.title}
          </span>
          {node.isExitTest && (
            <span className="mono-label px-2.5 py-0.5 rounded-full bg-[#2a93fb]/25 text-[#7cc6ff] border border-[#2a93fb]/40">
              Exit Test
            </span>
          )}
          {node.projectTag && (
            <span className="mono-label px-2.5 py-0.5 rounded-full bg-white/15 text-[#d6ff4d]">
              {node.projectTag}
            </span>
          )}
          {status === 'reopened' && (
            <span className="mono-label px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40">
              Reopened from recall check
            </span>
          )}
          {status === 'stuck' && (
            <span className="mono-label px-2.5 py-0.5 rounded-full bg-sky-400/20 text-sky-200 border border-sky-400/40">
              Stuck note saved
            </span>
          )}
        </div>
      </div>

      {/* Node Title */}
      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug">
        {node.title}
      </h1>

      {/* Cost Safety Banner for AWS / Cloud Cost Nodes */}
      {node.requiresCostConfirm && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong className="font-semibold block">AWS Cost Safety Required</strong>
            <span>
              {phase.awsCostWarning ??
                'Keep Free Tier only, monitor AWS Budget alerts, and delete all temporary resources immediately before submitting proof.'}
            </span>
          </div>
        </div>
      )}

      {/* Main Content Bento Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* What to learn (max 5 points) + Free Resource */}
        <div className="lg:col-span-5 rounded-2xl bg-white/[0.06] border border-white/10 p-4 space-y-3">
          <span className="mono-label text-[11px] text-[#7cc6ff] block">What to learn</span>
          <ul className="space-y-2 text-xs sm:text-sm text-white/90">
            {node.whatToLearn.slice(0, 5).map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mono-label text-[10px] text-[#d6ff4d] mt-1 shrink-0">
                  {idx + 1}.
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2 border-t border-white/10">
            <span className="mono-label text-[10px] text-white/60 block mb-1">
              1 Free Resource
            </span>
            <a
              href={node.resource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#d6ff4d] hover:underline break-words"
            >
              <span>{node.resource.title}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Hands-on Task + Proof Required */}
        <div className="lg:col-span-7 rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <span className="mono-label text-[11px] text-[#d6ff4d] inline-flex items-center gap-1.5 mb-1">
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                Hands-on Task
              </span>
              <p className="text-sm sm:text-[15px] text-white/95 leading-relaxed">
                {node.handsOnTask}
              </p>
            </div>

            <div className="pt-2 border-t border-white/10">
              <span className="mono-label text-[11px] text-white/70 inline-flex items-center gap-1.5 mb-1">
                <FileCheck2 className="w-3.5 h-3.5 text-[#7cc6ff]" aria-hidden="true" />
                Proof Required
              </span>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                {node.proofRequired}
              </p>
            </div>

            {status === 'stuck' && progress?.note && (
              <div className="rounded-xl bg-black/40 border border-white/10 p-3 text-xs text-white/80">
                <span className="mono-label text-[10px] text-sky-300 block mb-1">
                  Saved What I Tried
                </span>
                <p className="whitespace-pre-line">{progress.note}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenProof}
              className="flex-1 py-3 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-95 transition"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Submit Proof
            </button>

            <button
              type="button"
              onClick={onOpenStuck}
              className="py-3 px-5 rounded-full border border-white/25 bg-white/[0.06] hover:bg-white/15 text-white mono-label text-xs font-medium inline-flex items-center justify-center gap-2 transition"
            >
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
              Stuck
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
