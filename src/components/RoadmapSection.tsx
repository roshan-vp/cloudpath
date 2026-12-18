import { useState } from 'react';
import { CheckCircle2, Compass, Flag, Lock, Rocket, ShieldAlert } from 'lucide-react';
import {
  FIRST_7_DAYS_STEPS,
  FIVE_RESTRICTIONS,
  THREE_PRINCIPLES,
  type ExecutionPlanState,
} from '../lib/executionPlan';
import type { Milestone } from '../types';

interface Props {
  milestones: Milestone[];
  onToggleMilestone: (id: string) => void;
  executionState: ExecutionPlanState;
  onUpdateExecutionState: (updater: (prev: ExecutionPlanState) => ExecutionPlanState) => void;
}

const PHASES: Array<{
  id: Milestone['quarter'];
  range: string;
  subtitle: string;
  focus: string;
  cardClass: string;
  cbColor: string;
}> = [
  {
    id: 'Q1',
    range: 'Days 1–30',
    subtitle: 'Build the foundation',
    focus: 'Strengthen Linux, Networking & Cloud basics; build 1 working setup; use Git properly.',
    cardClass: 'bg-[#d6ff4d] text-[#0b0d12]',
    cbColor: '#d6ff4d',
  },
  {
    id: 'Q2',
    range: 'Days 31–60',
    subtitle: 'Become independent',
    focus: 'Build cloud infra/scripts from scratch, write tests/checks, attempt before tutorials.',
    cardClass: 'bg-[var(--gray)] text-[var(--ink)] border border-[var(--line)]',
    cbColor: 'var(--gray)',
  },
  {
    id: 'Q3',
    range: 'Days 61–90',
    subtitle: 'Work like an engineer',
    focus: 'Dockerize, deploy to cloud, configure basic CI/CD, write docs and publish.',
    cardClass: 'bg-[var(--blk)] text-white',
    cbColor: '#0b0d12',
  },
];

export function RoadmapSection({
  milestones,
  onToggleMilestone,
  executionState,
  onUpdateExecutionState,
}: Props) {
  const [editingDirection, setEditingDirection] = useState(false);

  const { direction, first7Days, yearEvidenceNote } = executionState;
  const q4Legacy = milestones.filter((m) => m.quarter === 'Q4');
  const first7Done = first7Days.checkedSteps.filter(Boolean).length;

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• The 90-Day Execution Plan</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          Stop preparing.{' '}
          <span className="text-[var(--mut)]">Build, deploy, and prove it.</span>
        </h2>
        <p className="text-xs sm:text-sm text-[var(--mut)] max-w-2xl mx-auto mt-2">
          Core rule: do not spend months preparing to become an engineer—spend the next 90 days
          shipping real deployed cloud systems you can explain, debug, and defend technically.
        </p>
      </div>

      {/* 1. Primary Direction Lock (Option B) */}
      <div className="rounded-[24px] p-5 sm:p-6 bg-[#0b0d12] text-white border border-white/15 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#d6ff4d]" aria-hidden="true" />
            <span className="mono-label text-[#d6ff4d]">
              Primary Direction Lock (1 Outcome)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEditingDirection((v) => !v)}
            className="mono-label text-xs px-3 py-1 rounded-full border border-white/25 text-white/90 hover:bg-white/10 transition"
          >
            {editingDirection ? 'Done' : 'Edit direction'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              key: 'primary' as const,
              badge: 'Primary',
              purpose: 'Build & deploy real cloud/infra setups',
              accent: 'border-[#d6ff4d]/50 bg-[#d6ff4d]/10',
            },
            {
              key: 'secondary' as const,
              badge: 'Secondary',
              purpose: 'System debugging, networking & OS fluency',
              accent: 'border-white/15 bg-white/5',
            },
            {
              key: 'supporting' as const,
              badge: 'Supporting',
              purpose: 'Automation, scripts & API tooling',
              accent: 'border-white/15 bg-white/5',
            },
          ].map((lane) => (
            <div key={lane.key} className={`rounded-2xl border p-3.5 space-y-1 ${lane.accent}`}>
              <span className="mono-label text-[10px] text-[#d6ff4d] block">{lane.badge}</span>
              {editingDirection ? (
                <input
                  type="text"
                  value={direction[lane.key]}
                  onChange={(e) =>
                    onUpdateExecutionState((prev) => ({
                      ...prev,
                      direction: { ...prev.direction, [lane.key]: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-1 rounded-lg bg-black/50 border border-white/25 text-sm font-medium text-white"
                />
              ) : (
                <p className="font-semibold text-base">{direction[lane.key]}</p>
              )}
              <p className="text-xs text-white/75">{lane.purpose}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
          <label
            htmlFor="active-single-project"
            className="mono-label text-[11px] text-white/80 shrink-0 inline-flex items-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5 text-[#7cc6ff]" aria-hidden="true" />
            Active project lock:
          </label>
          <input
            id="active-single-project"
            type="text"
            value={direction.activeProject}
            onChange={(e) =>
              onUpdateExecutionState((prev) => ({
                ...prev,
                direction: { ...prev.direction, activeProject: e.target.value },
              }))
            }
            placeholder="Name the ONE unfinished project you are completing before starting anything new…"
            className="flex-1 px-3.5 py-2 rounded-full bg-white/10 border border-white/20 text-xs sm:text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-[#d6ff4d]"
          />
        </div>
      </div>

      {/* 2. The First Seven Days Sprint */}
      <div className="rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff] flex items-center gap-1.5">
              <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
              The First Seven Days
            </span>
            <h3 className="font-medium text-lg mt-0.5">
              Ship 1 unfinished feature without a tutorial ({first7Done}/{FIRST_7_DAYS_STEPS.length})
            </h3>
          </div>
          {first7Done === FIRST_7_DAYS_STEPS.length && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              First 7 Days Complete
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-2">
            {FIRST_7_DAYS_STEPS.map((stepText, idx) => {
              const checked = Boolean(first7Days.checkedSteps[idx]);
              const cid = `first7-${idx}`;
              return (
                <div
                  key={stepText}
                  className="flex items-start gap-3 py-2 border-b border-[var(--line)] last:border-b-0"
                >
                  <input
                    id={cid}
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onUpdateExecutionState((prev) => {
                        const nextSteps = [...prev.first7Days.checkedSteps];
                        nextSteps[idx] = !nextSteps[idx];
                        return {
                          ...prev,
                          first7Days: { ...prev.first7Days, checkedSteps: nextSteps },
                        };
                      })
                    }
                    className="cp-check mt-0.5 text-[var(--ink)]"
                  />
                  <label
                    htmlFor={cid}
                    className={`text-sm cursor-pointer flex-1 ${
                      checked ? 'line-through opacity-55' : ''
                    }`}
                  >
                    {idx + 1}. {stepText}
                  </label>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-6 rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4 space-y-2.5">
            <label className="block space-y-1">
              <span className="mono-label text-[10px] text-[var(--mut)]">Selected project</span>
              <input
                type="text"
                value={first7Days.projectName}
                onChange={(e) =>
                  onUpdateExecutionState((prev) => ({
                    ...prev,
                    first7Days: { ...prev.first7Days, projectName: e.target.value },
                  }))
                }
                placeholder="e.g. Cloudpath / AWS static site / Dockerized API…"
                className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-xs sm:text-sm"
              />
            </label>
            <div className="space-y-1.5">
              <span className="mono-label text-[10px] text-[var(--mut)] block">
                Three unfinished features to close
              </span>
              {[0, 1, 2].map((i) => (
                <input
                  key={i}
                  type="text"
                  value={first7Days.unfinishedFeatures[i] ?? ''}
                  onChange={(e) =>
                    onUpdateExecutionState((prev) => {
                      const next: [string, string, string] = [...prev.first7Days.unfinishedFeatures];
                      next[i] = e.target.value;
                      return {
                        ...prev,
                        first7Days: { ...prev.first7Days, unfinishedFeatures: next },
                      };
                    })
                  }
                  placeholder={`Feature ${i + 1}…`}
                  className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-xs"
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Three 30-Day Execution Phases */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {PHASES.map((p) => {
          const items = milestones.filter((m) => m.quarter === p.id);
          const doneCount = items.filter((m) => m.done).length;
          const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

          return (
            <div
              key={p.id}
              className={`rounded-[24px] p-6 ${p.cardClass}`}
              style={{ ['--cb' as string]: p.cbColor }}
            >
              <span className="mono-label opacity-80">{p.range}</span>
              <h3 className="font-medium text-lg mt-1">
                {p.subtitle} · {doneCount}/{items.length}
              </h3>
              <p className="text-xs opacity-80 mt-1">{p.focus}</p>

              <div className="h-1.5 rounded-full bg-black/20 dark:bg-white/20 overflow-hidden my-3">
                <div
                  className="h-full bg-current transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div>
                {items.map((item) => {
                  const cid = `ms-${item.id}`;
                  return (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 py-2.5 border-b border-current/15 last:border-b-0"
                    >
                      <input
                        id={cid}
                        type="checkbox"
                        checked={item.done}
                        onChange={() => onToggleMilestone(item.id)}
                        className="cp-check mt-0.5"
                      />
                      <label
                        htmlFor={cid}
                        className={`text-sm cursor-pointer flex-1 ${
                          item.done ? 'line-through opacity-50' : ''
                        }`}
                      >
                        {item.title}
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Preserve any existing Q4 career/get-hired proofs without losing data */}
      {q4Legacy.length > 0 && (
        <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="mono-label text-[var(--mut)]">Day-90 Outcome & Job Readiness</span>
              <p className="text-xs text-[var(--mut)] mt-0.5">
                At least one deployed, usable system you can explain, debug, and defend technically.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {q4Legacy.map((item) => {
              const cid = `ms-${item.id}`;
              return (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] p-3"
                >
                  <input
                    id={cid}
                    type="checkbox"
                    checked={item.done}
                    onChange={() => onToggleMilestone(item.id)}
                    className="cp-check mt-0.5 text-[var(--ink)]"
                  />
                  <label
                    htmlFor={cid}
                    className={`text-xs sm:text-sm cursor-pointer flex-1 ${
                      item.done ? 'line-through opacity-50' : ''
                    }`}
                  >
                    {item.title}
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Five Restrictions + Three Principles + 1-Year Evidence */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-3">
          <span className="mono-label text-[var(--mut)] flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-[#2a93fb]" aria-hidden="true" />
            Five Restrictions That Prevent Stagnation
          </span>
          <div className="divide-y divide-[var(--line)]">
            {FIVE_RESTRICTIONS.map((r) => (
              <div key={r.title} className="py-2 text-xs sm:text-sm">
                <strong className="text-[var(--ink)]">{r.title}.</strong>{' '}
                <span className="text-[var(--mut)]">{r.detail}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-[24px] p-5 sm:p-6 bg-[#0b0d12] text-white border border-white/15 space-y-4">
          <div>
            <span className="mono-label text-[#d6ff4d] flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              Three Principles to Keep
            </span>
            <div className="space-y-2.5 mt-3">
              {THREE_PRINCIPLES.map((pr) => (
                <div key={pr.title} className="text-xs border-b border-white/10 pb-2 last:border-b-0">
                  <strong className="text-white block">{pr.title}</strong>
                  <span className="text-white/75">{pr.detail}</span>
                </div>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5 pt-2 border-t border-white/15">
            <span className="mono-label text-[10px] text-[#7cc6ff] block">
              1-Year Evidence Question
            </span>
            <span className="text-xs text-white/80 block">
              What can I do now that I genuinely could not do one year ago, and what evidence proves it?
            </span>
            <textarea
              rows={2}
              value={yearEvidenceNote}
              onChange={(e) =>
                onUpdateExecutionState((prev) => ({
                  ...prev,
                  yearEvidenceNote: e.target.value,
                }))
              }
              placeholder="Write live links, deployed repos, or debugging wins…"
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-white/45"
            />
          </label>
        </div>
      </div>
    </section>
  );
}
