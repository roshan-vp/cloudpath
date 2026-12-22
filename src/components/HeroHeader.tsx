import { useEffect, useState } from 'react';
import { LogOut, Moon, Quote, Settings, Sparkles, Sun } from 'lucide-react';
import type { CreateTaskInput } from '../hooks/useTasks';
import type { DeadlineTaskLinks } from '../lib/deadlineLinks';
import type { DirectionTrack } from '../lib/executionPlan';
import {
  fetchMultiTopicOnlineQuotes,
  OFFLINE_FALLBACK_QUOTES,
  type HeroQuote,
} from '../lib/heroQuotes';
import type { BotProfile, Deadline, SkillMastery, Task } from '../types';
import { LiveClockDeadlines } from './LiveClockDeadlines';
import { GlidingTabs, useMagnetic } from './MotionPrimitives';

export type ActiveTab = 'today' | 'learning' | 'review' | 'recovery';
export type AppTab = ActiveTab;

interface HeroHeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  botProfile: BotProfile;
  skills: SkillMastery[];
  deadlines: Deadline[];
  tasks?: Task[];
  todayStr?: string;
  deadlineTaskLinks?: DeadlineTaskLinks;
  direction?: DirectionTrack;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenCoach: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  onAddDeadline: (title: string, targetAtIso: string, category?: string) => Promise<Deadline | null>;
  onDeleteDeadline: (id: string) => Promise<void>;
  onLinkDeadlineToTask?: (deadlineId: string, taskId: string) => void;
  onUnlinkDeadline?: (deadlineId: string) => void;
  onSyncTaskDueDate?: (taskId: string, dueDate: string) => Promise<unknown>;
  onCreateTaskFromDeadline?: (input: CreateTaskInput) => Promise<Task | null>;
}

const TABS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'today', label: 'Today & Tasks' },
  { id: 'learning', label: 'Learning Lab' },
  { id: 'review', label: 'Review & Stats' },
  { id: 'recovery', label: 'Recovery' },
];

export function HeroHeader({
  activeTab,
  onSelectTab,
  botProfile,
  skills,
  deadlines,
  tasks,
  todayStr,
  deadlineTaskLinks,
  direction,
  theme,
  onToggleTheme,
  onOpenCoach,
  onOpenSettings,
  onSignOut,
  onAddDeadline,
  onDeleteDeadline,
  onLinkDeadlineToTask,
  onUnlinkDeadline,
  onSyncTaskDueDate,
  onCreateTaskFromDeadline,
}: HeroHeaderProps) {
  const coachMagnet = useMagnetic<HTMLButtonElement>(0.26);
  const [quotes, setQuotes] = useState<HeroQuote[]>(OFFLINE_FALLBACK_QUOTES);
  const [quoteIdx, setQuoteIdx] = useState<number>(0);

  // Fetch fresh multi-topic online quotes on mount and refresh pool when cycling near end
  useEffect(() => {
    let active = true;
    void fetchMultiTopicOnlineQuotes().then((onlineQuotes) => {
      if (!active || onlineQuotes.length === 0) return;
      setQuotes(onlineQuotes);
      setQuoteIdx(0);
    });
    return () => {
      active = false;
    };
  }, []);

  // Rotate hero quote quietly every 30s without displaying countdown metadata
  useEffect(() => {
    if (quotes.length <= 1) return;
    const id = window.setInterval(() => {
      setQuoteIdx((prev) => {
        const next = (prev + 1) % quotes.length;
        if (next === 0) {
          void fetchMultiTopicOnlineQuotes().then((fresh) => {
            if (fresh.length > 0 && fresh.some((q) => q.source === 'online')) {
              setQuotes(fresh);
            }
          });
        }
        return next;
      });
    }, 30_000);
    return () => window.clearInterval(id);
  }, [quotes.length]);

  const activeQuote = quotes[quoteIdx % quotes.length] ?? OFFLINE_FALLBACK_QUOTES[0];
  const activeDirection = direction ?? {
    primary: 'Cloud & DevOps',
    secondary: 'Linux & Networking',
    supporting: 'Python & Scripting',
    activeProject: '',
  };
  const tickerItems =
    skills.length > 0
      ? skills.map((s) => s.skill)
      : [
          activeDirection.primary,
          activeDirection.secondary,
          activeDirection.supporting,
        ];

  return (
    <>
      <header className="hero-sky relative overflow-visible rounded-[24px] text-white px-4 py-4 sm:px-6 sm:py-5">
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 font-semibold text-lg sm:text-xl tracking-tight shrink-0">
              <svg width="24" height="20" viewBox="0 0 26 22" aria-hidden="true">
                <path d="M2 20 11 3l4 7-5 10zM13 20l5-9 6 9z" fill="#fff" />
              </svg>
              Cloudpath
            </div>
            <span className="hidden md:inline-block text-xs text-white/90 truncate max-w-xs border-l border-white/25 pl-3">
              {botProfile.identityStatement}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <LiveClockDeadlines
              deadlines={deadlines}
              tasks={tasks}
              todayStr={todayStr}
              deadlineTaskLinks={deadlineTaskLinks}
              onAddDeadline={onAddDeadline}
              onDeleteDeadline={onDeleteDeadline}
              onLinkDeadlineToTask={onLinkDeadlineToTask}
              onUnlinkDeadline={onUnlinkDeadline}
              onSyncTaskDueDate={onSyncTaskDueDate}
              onCreateTaskFromDeadline={onCreateTaskFromDeadline}
              onOpenTasksTab={() => onSelectTab('today')}
              onOpenSettings={onOpenSettings}
            />

            <button
              ref={coachMagnet.ref}
              style={coachMagnet.style}
              {...coachMagnet.handlers}
              type="button"
              onClick={onOpenCoach}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] px-3.5 py-1.5 mono-label font-semibold hover:brightness-95 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Coach
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings and export backup"
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Log out"
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </nav>

        {/* Rotating Multi-Topic Hero Quote */}
        <button
          type="button"
          onClick={() => setQuoteIdx((prev) => (prev + 1) % quotes.length)}
          title="Next quote"
          className="mt-3.5 w-full text-left rounded-2xl bg-[#04286e]/35 hover:bg-[#04286e]/45 border border-white/15 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition cursor-pointer group"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Quote
              className="w-3.5 h-3.5 text-[#d6ff4d] shrink-0 mt-0.5 sm:mt-0 opacity-90"
              aria-hidden="true"
            />
            <p
              key={quoteIdx}
              className="text-xs sm:text-[13px] text-white/95 leading-snug italic cp-wheel-enter"
            >
              “{activeQuote.text}”{' '}
              <span className="not-italic font-medium text-white/75">— {activeQuote.author}</span>
            </p>
          </div>
          <span className="self-end sm:self-center shrink-0 rounded-full bg-white/12 border border-white/15 px-2.5 py-0.5 mono-label text-[10px] text-[#d6ff4d] tracking-wider">
            {activeQuote.topic}
          </span>
        </button>
      </header>

      {/* Sticky Section Navbar with gliding indicator pill */}
      <div className="sticky top-3 z-40 mt-3 flex justify-center pointer-events-none">
        <GlidingTabs
          items={TABS.map((t) => ({ id: t.id, label: t.label }))}
          activeId={activeTab}
          onChange={onSelectTab}
          ariaLabel="Cloudpath sections"
          containerClassName="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1.5 p-1 rounded-2xl sm:rounded-full bg-[var(--gray)]/95 backdrop-blur-md border border-[var(--line)] shadow-lg"
          pillClassName="rounded-full bg-[#0b0d12] dark:bg-[#d6ff4d] shadow-sm"
          getTabClassName={(active) =>
            `mono-label px-3.5 py-1.5 rounded-full transition-colors duration-200 ${
              active
                ? 'text-[#d6ff4d] dark:text-[#0b0d12] font-semibold'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`
          }
        />
      </div>

      {/* Scrolling Skill Ticker */}
      <div className="overflow-hidden my-3 text-[var(--mut)] mono-label" aria-hidden="true">
        <div className="marquee-track">
          {[...tickerItems, ...tickerItems].map((label, idx) => (
            <span key={`${label}-${idx}`}>{label}</span>
          ))}
        </div>
      </div>
    </>
  );
}
