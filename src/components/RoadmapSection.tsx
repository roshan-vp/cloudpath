import type { Milestone } from '../types';

interface Props {
  milestones: Milestone[];
  onToggleMilestone: (id: string) => void;
}

const QUARTERS: Array<{
  id: Milestone['quarter'];
  range: string;
  subtitle: string;
  cardClass: string;
  cbColor: string;
}> = [
  {
    id: 'Q1',
    range: 'Months 1–3',
    subtitle: 'Foundations',
    cardClass: 'bg-[#d6ff4d] text-[#0b0d12]',
    cbColor: '#d6ff4d',
  },
  {
    id: 'Q2',
    range: 'Months 4–6',
    subtitle: 'AWS core',
    cardClass: 'bg-[var(--gray)] text-[var(--ink)] border border-[var(--line)]',
    cbColor: 'var(--gray)',
  },
  {
    id: 'Q3',
    range: 'Months 7–9',
    subtitle: 'DevOps',
    cardClass: 'bg-[var(--gray)] text-[var(--ink)] border border-[var(--line)]',
    cbColor: 'var(--gray)',
  },
  {
    id: 'Q4',
    range: 'Months 10–12',
    subtitle: 'Get hired',
    cardClass: 'bg-[var(--blk)] text-white',
    cbColor: '#0b0d12',
  },
];

export function RoadmapSection({ milestones, onToggleMilestone }: Props) {
  return (
    <section className="space-y-6">
      <div className="text-center">
        <p className="mono-label text-[var(--mut)] mb-2">• Roadmap</p>
        <h2 className="font-medium text-3xl sm:text-5xl tracking-[-0.04em] leading-tight">
          12 months, <span className="text-[var(--mut)]">four proofs of work.</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {QUARTERS.map((q) => {
          const items = milestones.filter((m) => m.quarter === q.id);
          const doneCount = items.filter((m) => m.done).length;
          const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

          return (
            <div
              key={q.id}
              className={`rounded-[24px] p-6 ${q.cardClass}`}
              style={{ ['--cb' as string]: q.cbColor }}
            >
              <span className="mono-label opacity-80">{q.range}</span>
              <h3 className="font-medium text-lg mt-1.5">
                {q.subtitle} · {doneCount}/{items.length}
              </h3>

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
    </section>
  );
}
