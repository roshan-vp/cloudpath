import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Lock,
  RotateCcw,
} from 'lucide-react';
import type { PathPhaseComputed } from '../lib/roadmapEngine';
import type { RoadmapNode, RoadmapPhase, RoadmapProgressRow } from '../types';

interface VerticalRoadmapProps {
  phases: PathPhaseComputed[];
  onOpenProof: (phase: RoadmapPhase, node: RoadmapNode, progress: RoadmapProgressRow | null) => void;
  onOpenStuck: (phase: RoadmapPhase, node: RoadmapNode, progress: RoadmapProgressRow | null) => void;
}

export function VerticalRoadmap({
  phases,
  onOpenProof,
  onOpenStuck,
}: VerticalRoadmapProps) {
  // Completed past phases are collapsed by default; user can expand to inspect proofs.
  const [expandedPast, setExpandedPast] = useState<Record<number, boolean>>({});
  const [inspectingNodeId, setInspectingNodeId] = useState<string | null>(null);

  return (
    <section aria-label="Vertical roadmap" className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <span className="mono-label text-[var(--mut)]">Vertical Path · Phases 0–9</span>
      </div>

      <ol className="relative space-y-3">
        {phases.map(({ phase, locked, completed, isCurrent, nodes }) => {
          const isOpen = isCurrent || (!locked && Boolean(expandedPast[phase.index]));

          return (
            <li
              key={phase.index}
              className={`rounded-[24px] border transition ${
                isCurrent
                  ? 'bg-[var(--gray)] border-[#2a93fb]'
                  : locked
                    ? 'bg-[var(--gray)]/60 border-[var(--line)] opacity-70'
                    : 'bg-[var(--gray)] border-[var(--line)]'
              }`}
            >
              {/* Phase Header */}
              <div className="p-4 sm:p-5">
                {locked ? (
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mono-label text-[11px] text-[var(--mut)]">
                          Phase {phase.index}
                        </span>
                        {phase.projectTag && (
                          <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--mut)]">
                            {phase.projectTag}
                          </span>
                        )}
                      </div>
                      <h2 className="font-medium text-base sm:text-lg text-[var(--ink)]">
                        {phase.title}
                      </h2>
                      <p className="text-xs text-[var(--mut)]">
                        Exit test: {phase.exitTestSummary}
                      </p>
                    </div>
                    <span
                      aria-label={`Phase ${phase.index} locked`}
                      className="shrink-0 p-2 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--mut)]"
                    >
                      <Lock className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() =>
                      setExpandedPast((prev) => ({
                        ...prev,
                        [phase.index]: !prev[phase.index],
                      }))
                    }
                    className={`w-full text-left flex items-start justify-between gap-3 ${
                      isCurrent ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`mono-label text-[10px] px-2.5 py-0.5 rounded-full font-semibold ${
                            completed
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[#d6ff4d] text-[#0b0d12]'
                          }`}
                        >
                          {completed ? `Phase ${phase.index} · Passed` : `Phase ${phase.index} · Open`}
                        </span>
                        {phase.projectTag && (
                          <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[#0b0d12] text-[#d6ff4d]">
                            {phase.projectTag}
                          </span>
                        )}
                      </div>
                      <h2 className="font-semibold text-base sm:text-lg text-[var(--ink)]">
                        {phase.title}
                      </h2>
                      <p className="text-xs text-[var(--mut)]">
                        Exit test: {phase.exitTestSummary}
                      </p>
                    </div>

                    {!isCurrent && (
                      <span className="shrink-0 p-2 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--mut)]">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                    )}
                  </button>
                )}

                {/* Vertical Nodes inside Open Phase */}
                {isOpen && (
                  <ol className="mt-4 pt-4 border-t border-[var(--line)] space-y-2.5">
                    {nodes.map(({ node, visualState, progress }) => {
                      const isNodeActive =
                        visualState === 'unlocked' ||
                        visualState === 'stuck' ||
                        visualState === 'reopened';
                      const isPassed = visualState === 'passed';
                      const isNodeLocked = visualState === 'locked';
                      const inspecting = inspectingNodeId === node.id;

                      return (
                        <li
                          key={node.id}
                          className={`rounded-2xl border p-3.5 sm:p-4 transition ${
                            isNodeActive
                              ? 'bg-[var(--bg)] border-[#2a93fb]'
                              : isPassed
                                ? 'bg-[var(--bg)] border-[var(--line)]'
                                : 'bg-[var(--bg)]/50 border-[var(--line)] opacity-60'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-start gap-3 min-w-0">
                              {/* Status Marker */}
                              <span
                                className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                                  isPassed
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : visualState === 'reopened'
                                      ? 'bg-amber-400 border-amber-400 text-[#0b0d12]'
                                      : isNodeActive
                                        ? 'bg-[#d6ff4d] border-[#0b0d12] text-[#0b0d12]'
                                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--mut)]'
                                }`}
                                aria-hidden="true"
                              >
                                {isPassed ? (
                                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                ) : visualState === 'reopened' ? (
                                  <RotateCcw className="w-3 h-3" />
                                ) : isNodeLocked ? (
                                  <Lock className="w-3 h-3" />
                                ) : (
                                  <span className="w-2 h-2 rounded-full bg-[#0b0d12]" />
                                )}
                              </span>

                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {node.isExitTest && (
                                    <span className="mono-label text-[10px] text-[#0a63e8] dark:text-[#7cc6ff] font-semibold">
                                      Exit Test
                                    </span>
                                  )}
                                  {node.projectTag && (
                                    <span className="mono-label text-[10px] px-2 py-0.5 rounded-full bg-[#0b0d12] text-[#d6ff4d]">
                                      {node.projectTag}
                                    </span>
                                  )}
                                  {visualState === 'reopened' && (
                                    <span className="mono-label text-[10px] text-amber-600 dark:text-amber-300 font-semibold">
                                      Reopened
                                    </span>
                                  )}
                                  {visualState === 'stuck' && (
                                    <span className="mono-label text-[10px] text-sky-600 dark:text-sky-300 font-semibold">
                                      Stuck Note Saved
                                    </span>
                                  )}
                                </div>
                                <h3 className="font-medium text-sm sm:text-[15px] text-[var(--ink)]">
                                  {node.title}
                                </h3>
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 pl-9 sm:pl-0">
                              {isNodeActive && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onOpenProof(phase, node, progress)}
                                    className="px-3.5 py-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-[11px] font-semibold hover:brightness-95"
                                  >
                                    Submit Proof
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenStuck(phase, node, progress)}
                                    className="px-3 py-1.5 rounded-full border border-[var(--line)] mono-label text-[11px] text-[var(--ink)] hover:bg-[var(--gray)]"
                                  >
                                    Stuck
                                  </button>
                                </>
                              )}

                              {isPassed && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspectingNodeId((cur) => (cur === node.id ? null : node.id))
                                  }
                                  className="px-3 py-1 rounded-full border border-[var(--line)] mono-label text-[10px] text-[var(--mut)] hover:text-[var(--ink)]"
                                >
                                  {inspecting ? 'Hide Proof' : 'View Proof'}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Stored Proof Inspector for Passed Nodes */}
                          {isPassed && inspecting && progress && (
                            <div className="mt-3 pt-3 border-t border-[var(--line)] pl-9 space-y-2 text-xs">
                              {progress.proof_link && (
                                <a
                                  href={progress.proof_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#0a63e8] dark:text-[#7cc6ff] font-medium hover:underline break-all"
                                >
                                  {progress.proof_link}
                                  <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </a>
                              )}
                              {progress.note && (
                                <p className="whitespace-pre-line text-[var(--mut)] leading-relaxed bg-[var(--gray)] rounded-xl p-2.5 border border-[var(--line)]">
                                  {progress.note}
                                </p>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
