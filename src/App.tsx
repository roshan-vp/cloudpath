import { useMemo, useState } from 'react';
import roadmapJson from './data/roadmap.json';
import { HeroHeader, type ActiveView } from './components/HeroHeader';
import { JobTrackSection } from './components/JobTrackSection';
import { LoginPage } from './components/LoginPage';
import { AppBootSkeleton } from './components/MotionPrimitives';
import { NextTaskCard } from './components/NextTaskCard';
import { ProofModal } from './components/ProofModal';
import { RetestBanner } from './components/RetestBanner';
import { StuckModal } from './components/StuckModal';
import { ToastContainer } from './components/ToastContainer';
import { VerticalRoadmap } from './components/VerticalRoadmap';
import { useAuth } from './hooks/useAuth';
import { useJobApplications } from './hooks/useJobApplications';
import { useRoadmapProgress } from './hooks/useRoadmapProgress';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { computePathState, pickDueRetestNode } from './lib/roadmapEngine';
import type { RoadmapData, RoadmapNode, RoadmapPhase, RoadmapProgressRow } from './types';

const ROADMAP = roadmapJson as RoadmapData;

export default function App() {
  const { user, loading: authLoading, submitting, authError, signIn, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [activeView, setActiveView] = useState<ActiveView>('path');
  const [proofTarget, setProofTarget] = useState<{
    node: RoadmapNode;
    progress: RoadmapProgressRow | null;
  } | null>(null);
  const [stuckTarget, setStuckTarget] = useState<{
    phase: RoadmapPhase;
    node: RoadmapNode;
    progress: RoadmapProgressRow | null;
  } | null>(null);

  const userId = user?.id;
  const progressApi = useRoadmapProgress(userId, showToast);

  const pathState = useMemo(
    () => computePathState(ROADMAP, progressApi.rows),
    [progressApi.rows],
  );

  const dueRetest = useMemo(
    () => pickDueRetestNode(ROADMAP, progressApi.rows),
    [progressApi.rows],
  );

  const jobsApi = useJobApplications(userId, pathState.jobTrackUnlocked, showToast);

  if (authLoading) {
    return <AppBootSkeleton />;
  }

  if (!user) {
    return <LoginPage onSignIn={signIn} submitting={submitting} error={authError} />;
  }

  const currentPhase = ROADMAP.phases[pathState.currentPhaseIndex] ?? ROADMAP.phases[0];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <div className="max-w-[960px] mx-auto px-3 sm:px-4 py-3">
        <HeroHeader
          activeView={activeView}
          onSelectView={setActiveView}
          currentPhaseIndex={currentPhase.index}
          currentPhaseTitle={currentPhase.title}
          jobTrackUnlocked={pathState.jobTrackUnlocked}
          showAwsPrePhase4Reminder={pathState.showAwsPrePhase4Reminder}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSignOut={signOut}
        />

        <main className="mt-5 space-y-6 pb-12">
          {progressApi.needsMigration && (
            <div className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] px-4 py-3 text-xs text-[var(--mut)]">
              Saved locally on this browser. Run{' '}
              <code className="font-mono text-[var(--ink)]">
                supabase/migrations/20270102_roadmap_proof.sql
              </code>{' '}
              in Supabase SQL Editor to persist progress across devices with RLS.
            </div>
          )}

          {dueRetest && (
            <RetestBanner
              target={dueRetest}
              saving={progressApi.saving}
              onPass={(nodeId) => void progressApi.resolveRetest(nodeId, true)}
              onFail={(nodeId) => void progressApi.resolveRetest(nodeId, false)}
            />
          )}

          {activeView === 'path' ? (
            <>
              {pathState.nextTask ? (
                <NextTaskCard
                  phase={pathState.nextTask.phase}
                  node={pathState.nextTask.node}
                  status={pathState.nextTask.status}
                  progress={pathState.nextTask.progress}
                  onOpenProof={() =>
                    setProofTarget({
                      node: pathState.nextTask!.node,
                      progress: pathState.nextTask!.progress,
                    })
                  }
                  onOpenStuck={() =>
                    setStuckTarget({
                      phase: pathState.nextTask!.phase,
                      node: pathState.nextTask!.node,
                      progress: pathState.nextTask!.progress,
                    })
                  }
                />
              ) : (
                <section className="rounded-[24px] p-6 bg-[#0b0d12] text-white border border-white/15 text-center space-y-2">
                  <span className="mono-label px-3 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold inline-block">
                    All Phases Passed
                  </span>
                  <h1 className="text-2xl font-semibold">Cloudpath Complete</h1>
                  <p className="text-sm text-white/80">
                    All skill nodes, projects, and exit tests have verified proof submitted.
                  </p>
                </section>
              )}

              <VerticalRoadmap
                phases={pathState.phases}
                onOpenProof={(_phase, node, progress) => setProofTarget({ node, progress })}
                onOpenStuck={(phase, node, progress) => setStuckTarget({ phase, node, progress })}
              />
            </>
          ) : (
            <JobTrackSection
              unlocked={pathState.jobTrackUnlocked}
              applications={jobsApi.applications}
              loading={jobsApi.loading}
              needsMigration={jobsApi.needsMigration}
              onAddApplication={jobsApi.addApplication}
              onUpdateReply={jobsApi.updateReply}
            />
          )}
        </main>
      </div>

      <ProofModal
        open={proofTarget !== null}
        node={proofTarget?.node ?? null}
        existingProgress={proofTarget?.progress ?? null}
        saving={progressApi.saving}
        onClose={() => setProofTarget(null)}
        onSubmit={progressApi.submitProof}
      />

      <StuckModal
        open={stuckTarget !== null}
        phase={stuckTarget?.phase ?? null}
        node={stuckTarget?.node ?? null}
        existingProgress={stuckTarget?.progress ?? null}
        saving={progressApi.saving}
        onClose={() => setStuckTarget(null)}
        onSaveStuck={progressApi.markStuck}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
