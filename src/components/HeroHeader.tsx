import { LogOut, Moon, Settings, Sparkles, Sun, Trophy } from 'lucide-react';
import { formatStudyDuration } from '../lib/dates';
import type { LevelProgress } from '../lib/xp';
import type { BotProfile, Deadline, SkillMastery } from '../types';
import { LiveClockDeadlines } from './LiveClockDeadlines';

export type ActiveTab = 'today' | 'learning' | 'review' | 'roadmap' | 'xp' | 'notion';
export type AppTab = ActiveTab;

interface HeroHeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  streakCurrent: number;
  streakTotal: number;
  todayPomos?: number;
  todayStudySeconds: number;
  roadmapPct: number;
  levelProgress: LevelProgress;
  weeklyBalance: number;
  botProfile: BotProfile;
  levelUpBanner: { level: number; title: string } | null;
  onDismissLevelUp: () => void;
  skills: SkillMastery[];
  deadlines: Deadline[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenCoach: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  onAddDeadline: (title: string, targetAtIso: string, category?: string) => Promise<boolean>;
  onDeleteDeadline: (id: string) => Promise<void>;
}

const TABS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'today', label: 'Today & Tasks' },
  { id: 'learning', label: 'Learning Lab' },
  { id: 'review', label: 'Review & Stats' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'xp', label: 'XP & History' },
  { id: 'notion', label: 'Notion' },
];

export function HeroHeader({
  activeTab,
  onSelectTab,
  streakCurrent,
  streakTotal,
  todayPomos = 0,
  todayStudySeconds,
  roadmapPct,
  levelProgress,
  weeklyBalance,
  botProfile,
  levelUpBanner,
  onDismissLevelUp,
  skills,
  deadlines,
  theme,
  onToggleTheme,
  onOpenCoach,
  onOpenSettings,
  onSignOut,
  onAddDeadline,
  onDeleteDeadline,
}: HeroHeaderProps) {
  const tickerItems =
    skills.length > 0
      ? skills.map((s) => `${s.skill} (${s.level.replace(/_/g, ' ')})`)
      : ['Linux', 'Networking', 'Git', 'Python', 'AWS', 'Terraform', 'Docker', 'CI/CD', 'Kubernetes', 'Monitoring'];

  return (
    <>
      <header className="hero-sky relative overflow-visible rounded-[28px] text-white px-4 py-5 sm:px-6 sm:py-6">
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 font-semibold text-xl tracking-tight">
            <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true">
              <path d="M2 20 11 3l4 7-5 10zM13 20l5-9 6 9z" fill="#fff" />
            </svg>
            Cloudpath
          </div>

          {/* Right corner: Live current time, live deadlines, Coach, theme, settings, logout */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <LiveClockDeadlines
              deadlines={deadlines}
              onAddDeadline={onAddDeadline}
              onDeleteDeadline={onDeleteDeadline}
            />

            <button
              type="button"
              onClick={onOpenCoach}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] px-3.5 py-1.5 mono-label font-semibold hover:brightness-95 transition"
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

        {/* Primary Section Tabs */}
        <div
          role="tablist"
          aria-label="Cloudpath sections"
          className="mt-4 flex flex-wrap items-center justify-center gap-1.5"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={activeTab === t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              className={`mono-label px-4 py-2 rounded-full transition ${
                activeTab === t.id
                  ? 'bg-[#d6ff4d] text-[#0b0d12] font-semibold'
                  : 'bg-[#04286e]/45 text-white hover:bg-[#04286e]/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-center pt-8 sm:pt-10">
          <h1 className="font-medium text-4xl sm:text-6xl leading-[1.02] tracking-[-0.045em]">
            Building a cloud career
            <br />
            <span className="text-[#cfe6ff]">one day at a time.</span>
          </h1>
          <p className="max-w-lg mx-auto mt-4 text-sm sm:text-base text-[#e6f2ff]">
            A personal system for learning Linux, AWS and DevOps. Daily habits, focus timers,
            spaced repetition, and proof of work in one place.
          </p>

          {/* Level, XP Bar & Weekly Balance Strip */}
          <div className="max-w-xl mx-auto mt-5 rounded-2xl bg-[#04286e]/45 border border-white/20 px-4 py-3 text-left backdrop-blur-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold">
                  <Trophy className="w-3 h-3" />
                  Lv.{levelProgress.level} · {levelProgress.title}
                </span>
                <span className="font-mono text-white/90">{levelProgress.skillXp} Skill XP</span>
              </div>
              <span className="mono-label text-[#cfe6ff]">
                Week balance: {weeklyBalance >= 0 ? '+' : ''}
                {weeklyBalance}
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#d6ff4d] transition-all duration-300 motion-reduce:transition-none"
                style={{ width: `${levelProgress.progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[#e6f2ff]/80 mt-1">
              <span>
                {levelProgress.xpIntoLevel} / {levelProgress.xpNeededForNext} XP to Lv.
                {levelProgress.level + 1}
              </span>
              <span>{levelProgress.progressPct}%</span>
            </div>
          </div>

          {levelUpBanner && (
            <div
              role="status"
              className="max-w-md mx-auto mt-3 rounded-2xl bg-[#d6ff4d] text-[#0b0d12] px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 shadow-xl animate-bounce motion-reduce:animate-none"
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
        </div>

        {/* 5 Floating Metric Bento Cards */}
        <div className="mt-8 pb-4 flex md:justify-center gap-3 overflow-x-auto [perspective:1400px]">
          <div className="flex-none w-40 min-h-[156px] rounded-[18px] p-4 bg-white/95 text-[#0b0d12] shadow-2xl flex flex-col justify-between md:[transform:rotateY(24deg)_scale(.9)]">
            <span className="mono-label text-[#475467]">Streak</span>
            <b className="font-medium text-4xl tracking-tight leading-none">{streakCurrent}</b>
            <small className="text-xs text-[#475467]">days in a row</small>
          </div>

          <div className="flex-none w-40 min-h-[156px] rounded-[18px] p-4 bg-white/95 text-[#0b0d12] shadow-2xl flex flex-col justify-between md:[transform:rotateY(12deg)_scale(.95)]">
            <span className="mono-label text-[#475467]">Study today</span>
            <b className="font-medium text-3xl tracking-tight leading-none">
              {formatStudyDuration(todayStudySeconds)}
            </b>
            <small className="text-xs text-[#475467]">{todayPomos} focus blocks</small>
          </div>

          <div className="flex-none w-44 min-h-[156px] rounded-[18px] p-4 bg-[#0b0d12] text-white shadow-2xl flex flex-col justify-between md:scale-105">
            <span className="mono-label text-[#d6ff4d]">Identity</span>
            <p className="text-sm leading-snug tracking-tight font-medium line-clamp-3">
              “{botProfile.identityStatement}”
            </p>
            <small className="text-[11px] text-[#98a2b3] truncate">
              {botProfile.philosophy}
            </small>
          </div>

          <div className="flex-none w-40 min-h-[156px] rounded-[18px] p-4 bg-white/95 text-[#0b0d12] shadow-2xl flex flex-col justify-between md:[transform:rotateY(-12deg)_scale(.95)]">
            <span className="mono-label text-[#475467]">Roadmap</span>
            <b className="font-medium text-4xl tracking-tight leading-none">{roadmapPct}%</b>
            <small className="text-xs text-[#475467]">proofs completed</small>
          </div>

          <div className="flex-none w-40 min-h-[156px] rounded-[18px] p-4 bg-[#d6ff4d] text-[#0b0d12] shadow-2xl flex flex-col justify-between md:[transform:rotateY(-24deg)_scale(.9)]">
            <span className="mono-label text-[#0b0d12]/75">Total</span>
            <b className="font-medium text-4xl tracking-tight leading-none">{streakTotal}</b>
            <small className="text-xs text-[#0b0d12]/75">days studied</small>
          </div>
        </div>
      </header>

      {/* Scrolling Skill Ticker */}
      <div className="overflow-hidden my-5 text-[var(--mut)] mono-label" aria-hidden="true">
        <div className="marquee-track">
          {[...tickerItems, ...tickerItems].map((label, idx) => (
            <span key={`${label}-${idx}`}>{label}</span>
          ))}
        </div>
      </div>
    </>
  );
}
