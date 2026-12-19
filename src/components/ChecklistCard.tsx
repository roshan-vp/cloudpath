import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { DEFAULT_CHECKLIST_ITEMS } from '../lib/profileDefaults';
import type { Checkin, DailyChecklistItem } from '../types';

interface ChecklistCardProps {
  items?: string[];
  checklist: DailyChecklistItem[];
  todayCheckin: Checkin | null;
  yesterdayTomorrowAction: string;
  badDayActive: boolean;
  onToggleItem: (index: number) => void;
  onUpdateCheckinText: (patch: { learned?: string; tomorrow_action?: string }) => void;
  onOpenRecallModal: () => void;
  onOpenSettings?: () => void;
}

export function ChecklistCard({
  items = DEFAULT_CHECKLIST_ITEMS,
  checklist,
  todayCheckin,
  yesterdayTomorrowAction,
  badDayActive,
  onToggleItem,
  onUpdateCheckinText,
  onOpenRecallModal,
  onOpenSettings,
}: ChecklistCardProps) {
  const [learned, setLearned] = useState(todayCheckin?.learned ?? '');
  const [tomorrowAction, setTomorrowAction] = useState(todayCheckin?.tomorrow_action ?? '');

  useEffect(() => {
    setLearned(todayCheckin?.learned ?? '');
  }, [todayCheckin?.learned]);

  useEffect(() => {
    setTomorrowAction(todayCheckin?.tomorrow_action ?? '');
  }, [todayCheckin?.tomorrow_action]);

  const isDone = (idx: number) => Boolean(checklist.find((c) => c.item_index === idx)?.done);

  return (
    <div
      className="w-full rounded-[24px] p-6 bg-[var(--gray)] text-[var(--ink)] flex flex-col justify-between"
      style={{ ['--cb' as string]: 'var(--gray)' }}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-medium text-lg tracking-tight">Daily checklist</h3>
          <div className="flex items-center gap-1.5">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2.5 py-1 rounded-full border border-[var(--line)] hover:bg-black/5 dark:hover:bg-white/10 mono-label text-[0.65rem] text-[var(--mut)] transition"
              >
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={onOpenRecallModal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 mono-label text-[0.68rem] transition"
            >
              <Sparkles className="w-3 h-3" />
              Active recall
            </button>
          </div>
        </div>

        {yesterdayTomorrowAction && (
          <div className="mb-3 rounded-2xl bg-[#d6ff4d]/30 dark:bg-[#d6ff4d]/15 border border-[#d6ff4d]/60 px-3.5 py-2.5 text-xs">
            <span className="mono-label block text-[0.65rem] opacity-75">
              Yesterday’s first action for today
            </span>
            <span className="font-medium flex items-center gap-1.5 mt-0.5">
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              {yesterdayTomorrowAction}
            </span>
          </div>
        )}

        <div>
          {(badDayActive ? items.slice(0, 1) : items).map((text, idx) => {
            const checked = isDone(idx);
            const id = `daily-chk-${idx}`;
            return (
              <div
                key={idx}
                className="flex items-start gap-3 py-2.5 border-b border-[var(--line)] last:border-b-0"
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleItem(idx)}
                  className="cp-check mt-0.5"
                />
                <label
                  htmlFor={id}
                  className={`text-sm cursor-pointer flex-1 ${
                    checked ? 'line-through opacity-50' : ''
                  }`}
                >
                  {text}
                </label>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <input
          type="text"
          aria-label="Today I learned or built"
          value={learned}
          onChange={(e) => setLearned(e.target.value)}
          onBlur={() => onUpdateCheckinText({ learned })}
          placeholder="Today I learned or built…"
          className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-transparent text-sm"
        />
        <input
          type="text"
          aria-label="Tomorrow's first action"
          value={tomorrowAction}
          onChange={(e) => setTomorrowAction(e.target.value)}
          onBlur={() => onUpdateCheckinText({ tomorrow_action: tomorrowAction })}
          placeholder="Session wrap-up: tomorrow’s first 10-min action…"
          className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-transparent text-sm"
        />
        <p className="text-xs text-[var(--mut)]">
          {badDayActive
            ? '10-minute mode active: complete just item #1 and log one line.'
            : 'Low-energy day? The first item alone is a win.'}
        </p>
      </div>
    </div>
  );
}
