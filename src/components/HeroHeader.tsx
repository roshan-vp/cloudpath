import { AlertTriangle, Briefcase, Lock, LogOut, Moon, Route, Sun } from 'lucide-react';
import { GlidingTabs } from './MotionPrimitives';

export type ActiveView = 'path' | 'jobs';

interface HeroHeaderProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  currentPhaseIndex: number;
  currentPhaseTitle: string;
  jobTrackUnlocked: boolean;
  showAwsPrePhase4Reminder: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignOut: () => void;
}

export function HeroHeader({
  activeView,
  onSelectView,
  currentPhaseIndex,
  currentPhaseTitle,
  jobTrackUnlocked,
  showAwsPrePhase4Reminder,
  theme,
  onToggleTheme,
  onSignOut,
}: HeroHeaderProps) {
  return (
    <>
      <header className="hero-sky relative overflow-hidden rounded-[24px] text-white px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 font-semibold text-lg sm:text-xl tracking-tight shrink-0">
              <svg width="24" height="20" viewBox="0 0 26 22" aria-hidden="true">
                <path d="M2 20 11 3l4 7-5 10zM13 20l5-9 6 9z" fill="#fff" />
              </svg>
              Cloudpath
            </div>
            <span className="hidden sm:inline-block mono-label text-[11px] text-white/90 truncate border-l border-white/25 pl-3">
              Phase {currentPhaseIndex} · {currentPhaseTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Log out"
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="sm:hidden mt-2 mono-label text-[11px] text-white/90">
          Phase {currentPhaseIndex} · {currentPhaseTitle}
        </p>

        {showAwsPrePhase4Reminder && (
          <div className="mt-3 rounded-2xl bg-[#04286e]/40 border border-white/20 px-3.5 py-2 flex items-center gap-2 text-xs text-white/95">
            <AlertTriangle className="w-3.5 h-3.5 text-[#d6ff4d] shrink-0" aria-hidden="true" />
            <span>
              Cost safety: do not open a new AWS account before Phase 4. Stay local until then.
            </span>
          </div>
        )}
      </header>

      <div className="sticky top-3 z-40 mt-3 flex justify-center pointer-events-none">
        <GlidingTabs
          items={[
            {
              id: 'path' as const,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <Route className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Path</span>
                </span>
              ),
            },
            {
              id: 'jobs' as const,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {jobTrackUnlocked ? (
                    <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{jobTrackUnlocked ? 'Job Track' : 'Job Track (Project 2)'}</span>
                </span>
              ),
            },
          ]}
          activeId={activeView}
          onChange={onSelectView}
          ariaLabel="Workspace sections"
          containerClassName="pointer-events-auto inline-flex items-center gap-1.5 p-1 rounded-full bg-[var(--gray)]/95 backdrop-blur-md border border-[var(--line)] shadow-lg"
          pillClassName="rounded-full bg-[#0b0d12] dark:bg-[#d6ff4d] shadow-sm"
          getTabClassName={(active) =>
            `mono-label px-4 py-1.5 rounded-full transition-colors duration-200 ${
              active
                ? 'text-[#d6ff4d] dark:text-[#0b0d12] font-semibold'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`
          }
        />
      </div>
    </>
  );
}
