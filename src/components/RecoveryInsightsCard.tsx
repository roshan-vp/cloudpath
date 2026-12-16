import { BarChart3, Clock, Compass, ShieldCheck } from 'lucide-react';
import type { RecoveryInsights, RecoveryPatternCount } from '../lib/recovery';

interface RecoveryInsightsCardProps {
  insights: RecoveryInsights;
}

function PatternList({
  title,
  icon,
  items,
  barColor,
}: {
  title: string;
  icon: React.ReactNode;
  items: RecoveryPatternCount[];
  barColor: string;
}) {
  return (
    <div className="bg-[var(--bg)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[var(--mut)]">
        {icon}
        <span>{title}</span>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-[var(--mut)]">No tagged entries yet.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-[var(--ink)] font-medium truncate">{item.label}</span>
                <span className="text-xs font-mono text-[var(--mut)] shrink-0 tabular-nums">
                  {item.count} ({item.percent}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--gray)] overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${Math.max(8, item.percent)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RecoveryInsightsCard({ insights }: RecoveryInsightsCardProps) {
  if (!insights.ready) {
    const remaining = Math.max(0, insights.minRequired - insights.entryCount);
    const pct = Math.min(100, Math.round((insights.entryCount / insights.minRequired) * 100));

    return (
      <div className="bg-[var(--gray)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono tracking-wider uppercase text-[var(--mut)]">
              Recovery Insights
            </p>
            <h3 className="text-xl font-normal text-[var(--ink)] mt-1 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#2a93fb]" />
              <span>Patterns unlock after {insights.minRequired} entries</span>
            </h3>
          </div>
          <span className="px-3 py-1.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-xs font-mono text-[var(--ink)] tabular-nums">
            {insights.entryCount} / {insights.minRequired} logged
          </span>
        </div>

        <p className="text-sm text-[var(--mut)]">
          Once you have {insights.minRequired} logged entries ({remaining} more), this panel highlights
          your most common times and triggers so you can prepare your environment ahead of them.
        </p>

        <div className="h-2.5 rounded-full bg-[var(--bg)] border border-[var(--line)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#2a93fb] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  const topTime = insights.topTimes[0];
  const topTrigger = insights.topTriggers[0];

  return (
    <div className="bg-[var(--gray)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-mono tracking-wider uppercase text-[var(--mut)]">
            Recovery Insights • {insights.entryCount} Entries Analyzed
          </p>
          <h3 className="text-xl font-normal text-[var(--ink)] mt-1 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#2a93fb]" />
            <span>Most Common Times &amp; Triggers</span>
          </h3>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-xs font-mono text-[var(--mut)]">
          Private • Asia/Kolkata
        </span>
      </div>

      {/* Actionable summary */}
      {(topTime || topTrigger) && (
        <div className="bg-[#0a63e8]/10 border border-[#0a63e8]/30 rounded-2xl p-4 text-sm text-[var(--ink)]">
          {topTime && topTrigger
            ? `Most common pattern: ${topTime.label} (${topTime.percent}%) paired with "${topTrigger.label}". Set your prevention cue before ${topTime.label.toLowerCase()}.`
            : topTime
              ? `Most common time window: ${topTime.label} (${topTime.percent}%).`
              : `Most common trigger: "${topTrigger?.label}" (${topTrigger?.percent}%).`}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <PatternList
          title="Most Common Times"
          icon={<Clock className="w-3.5 h-3.5 text-[#2a93fb]" />}
          items={insights.topTimes}
          barColor="bg-[#2a93fb]"
        />
        <PatternList
          title="Most Common Triggers"
          icon={<Compass className="w-3.5 h-3.5 text-[#d6ff4d]" />}
          items={insights.topTriggers}
          barColor="bg-[#d6ff4d]"
        />
      </div>

      {/* Supporting context: places, feelings & what works when resisting urges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-[var(--bg)] border border-[var(--line)] rounded-2xl p-4 space-y-2">
          <p className="text-xs font-mono tracking-wider uppercase text-[var(--mut)]">Common Places</p>
          {insights.topPlaces.length === 0 ? (
            <p className="text-xs text-[var(--mut)]">No place tags yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {insights.topPlaces.map((p) => (
                <span
                  key={p.label}
                  className="px-2.5 py-1 rounded-full bg-[var(--gray)] border border-[var(--line)] text-xs text-[var(--ink)]"
                >
                  {p.label} • {p.count}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--bg)] border border-[var(--line)] rounded-2xl p-4 space-y-2">
          <p className="text-xs font-mono tracking-wider uppercase text-[var(--mut)]">Common Feelings</p>
          {insights.topFeelings.length === 0 ? (
            <p className="text-xs text-[var(--mut)]">No feeling tags yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {insights.topFeelings.map((f) => (
                <span
                  key={f.label}
                  className="px-2.5 py-1 rounded-full bg-[var(--gray)] border border-[var(--line)] text-xs text-[var(--ink)]"
                >
                  {f.label} • {f.count}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--bg)] border border-[var(--line)] rounded-2xl p-4 space-y-2">
          <p className="text-xs font-mono tracking-wider uppercase text-[var(--mut)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#d6ff4d]" />
            <span>What Helps Most</span>
          </p>
          {insights.bestUrgeAction ? (
            <p className="text-sm text-[var(--ink)]">
              <span className="font-medium">{insights.bestUrgeAction.label}</span> helped resist{' '}
              {insights.bestUrgeAction.resistedCount} of {insights.bestUrgeAction.totalCount} urges.
            </p>
          ) : (
            <p className="text-xs text-[var(--mut)]">
              Use the Urge timer to track which redirect action works best for you.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
