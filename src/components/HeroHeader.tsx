import { LogOut, Moon, Settings, Sparkles, Sun, Trophy } from 'lucide-react';
import type { CreateTaskInput } from '../hooks/useTasks';
import type { DeadlineTaskLinks } from '../lib/deadlineLinks';
import type { DirectionTrack } from '../lib/executionPlan';
import type { LevelProgress } from '../lib/xp';
import type { BotProfile, Deadline, SkillMastery, Task } from '../types';
import { LiveClockDeadlines } from './LiveClockDeadlines';
import { GlidingTabs, useMagnetic } from './MotionPrimitives';

export type ActiveTab = 'today' | 'learning' | 'review' | 'roadmap' | 'xp' | 'recovery';
export type AppTab = ActiveTab;

interface HeroHeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  levelProgress: LevelProgress;
  weeklyBalance: number;
  botProfile: BotProfile;
  levelUpBanner: { level: number; title: string } | null;
  onDismissLevelUp: () => void;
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
  { id: 'roadmap', label: '90-Day Plan' },
  { id: 'xp', label: 'XP & History' },
  { id: 'recovery', label: 'Recovery' },
];

export function HeroHeader({
  activeTab,
  onSelectTab,
  levelProgress,
  weeklyBalance,
  botProfile,
  levelUpBanner,
  onDismissLevelUp,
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
  const activeDirection = direction ?? {
    primary: 'Cloud & DevOps',
    secondary: 'Linux & Networking',
    supporting: 'Python & Scripting',
    activeProject: '',
  };
  const tickerItems =
    skills.length > 0
      ? skills.map((s) => `${s.skill} (${s.level.replace(/_/g, ' ')})`)
      : [
          `Primary: ${activeDirection.primary}`,
          `Secondary: ${activeDirection.secondary}`,
          `Supporting: ${activeDirection.supporting}`,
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

        {/* Compact Level, Skill XP & Weekly Balance Bar */}
        <div className="mt-3.5 rounded-2xl bg-[#04286e]/45 border border-white/20 px-3.5 py-2.5 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold">
                <Trophy className="w-3 h-3" />
                Lv.{levelProgress.level} · {levelProgress.title}
              </span>
              <span className="font-mono text-white/95 font-medium">
                {levelProgress.skillXp} Skill XP
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="mono-label text-[#e6f2ff]">
                Week balance: {weeklyBalance >= 0 ? '+' : ''}
                {weeklyBalance}
              </span>
              <span className="hidden sm:inline font-mono text-white/85">
                {levelProgress.xpIntoLevel}/{levelProgress.xpNeededForNext} XP ({levelProgress.progressPct}%)
              </span>
            </div>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#d6ff4d] transition-all duration-300 motion-reduce:transition-none"
              style={{ width: `${levelProgress.progressPct}%` }}
            />
          </div>
        </div>

        {levelUpBanner && (
          <div
            role="status"
            className="max-w-md mx-auto mt-3 rounded-2xl bg-[#d6ff4d] text-[#0b0d12] px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 shadow-xl animate-bounce motion-reduce:animate-none"
          >
            <span>
              Level Up! You reached Level {levelUpBanner.level} — {levelUpBanner.title}
            </span>
            <button
              type="button"
              onClick={onDismissLevelUp}
              className="px-2 py-0.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] mono-label text-[10px]"
            >
              Nice
            </button>
          </div>
        )}
      </header>

      {/* Primary Section Tabs with gliding indicator pill */}
      <div className="mt-3 flex justify-center">
        <GlidingTabs
          items={TABS.map((t) => ({ id: t.id, label: t.label }))}
          activeId={activeTab}
          onChange={onSelectTab}
          ariaLabel="Cloudpath sections"
          containerClassName="inline-flex flex-wrap items-center justify-center gap-1.5 p-1 rounded-2xl sm:rounded-full bg-[var(--gray)] border border-[var(--line)]"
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

      {/* Focused Option B Direction Strip + Ticker */}
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-mono">
        <span className="px-2.5 py-0.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold">
          Primary: {activeDirection.primary}
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-[var(--gray)] border border-[var(--line)] text-[var(--ink)]">
          Secondary: {activeDirection.secondary}
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-[var(--gray)] border border-[var(--line)] text-[var(--mut)]">
          Supporting: {activeDirection.supporting}
        </span>
        {activeDirection.activeProject.trim() && (
          <span className="px-2.5 py-0.5 rounded-full bg-[#0a63e8]/15 border border-[#2a93fb]/35 text-[#0a63e8] dark:text-[#7cc6ff]">
            Project: {activeDirection.activeProject}
          </span>
        )}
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
