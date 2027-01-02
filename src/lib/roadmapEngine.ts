import type {
  JobApplicationRow,
  NodeVisualState,
  RoadmapData,
  RoadmapNode,
  RoadmapPhase,
  RoadmapProgressRow,
} from '../types';

export const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
export const PROJECT_2_NODE_ID = 'p7-exit';
export const JOB_WEEKLY_TARGET = 5;

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getTodayLocalDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getWeekBoundsStr(d: Date = new Date()): { start: string; end: string } {
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  const startDate = new Date(d);
  startDate.setDate(startDate.getDate() - diffToMon);
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 6);
  return {
    start: getTodayLocalDateStr(startDate),
    end: getTodayLocalDateStr(endDate),
  };
}

export interface ProofValidationInput {
  proofLink: string;
  note: string;
  soloVerified: boolean;
  costConfirmed: boolean;
  requiresCostConfirm?: boolean;
}

export interface ProofValidationResult {
  valid: boolean;
  error: string | null;
  lineCount: number;
}

export function countNonEmptyLines(text: string): number {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0).length;
}

export function isValidProofUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateProofSubmission(input: ProofValidationInput): ProofValidationResult {
  const lineCount = countNonEmptyLines(input.note);

  if (!isValidProofUrl(input.proofLink)) {
    return {
      valid: false,
      error: 'Enter a valid https:// GitHub repo, PR, or screenshot link.',
      lineCount,
    };
  }

  if (lineCount < 3) {
    return {
      valid: false,
      error: 'Write at least 3 lines in your own words on what broke and how you fixed it.',
      lineCount,
    };
  }

  if (!input.soloVerified) {
    return {
      valid: false,
      error: 'Confirm this was done without AI or a tutorial open.',
      lineCount,
    };
  }

  if (input.requiresCostConfirm && !input.costConfirmed) {
    return {
      valid: false,
      error: 'Cost safety: confirm all temporary AWS resources from this task are deleted.',
      lineCount,
    };
  }

  return { valid: true, error: null, lineCount };
}

export interface PathNodeComputed {
  node: RoadmapNode;
  visualState: NodeVisualState;
  progress: RoadmapProgressRow | null;
}

export interface PathPhaseComputed {
  phase: RoadmapPhase;
  locked: boolean;
  completed: boolean;
  isCurrent: boolean;
  nodes: PathNodeComputed[];
}

export interface ComputedPathState {
  phases: PathPhaseComputed[];
  currentPhaseIndex: number;
  highestUnlockedPhaseIndex: number;
  nextTask: {
    phase: RoadmapPhase;
    node: RoadmapNode;
    status: NodeVisualState;
    progress: RoadmapProgressRow | null;
  } | null;
  allCompleted: boolean;
  jobTrackUnlocked: boolean;
  showAwsPrePhase4Reminder: boolean;
}

export function computePathState(
  data: RoadmapData,
  progressRows: RoadmapProgressRow[],
): ComputedPathState {
  const progressMap = new Map<string, RoadmapProgressRow>();
  for (const row of progressRows) {
    progressMap.set(row.node, row);
  }

  // Sequential phase lock: find the first phase where not all nodes are 'passed',
  // OR where a node is 'reopened'. Only phases <= highestSequentialPhase are open.
  let highestSequentialPhase = 0;
  for (const phase of data.phases) {
    const allPassed = phase.nodes.every((n) => progressMap.get(n.id)?.status === 'passed');
    highestSequentialPhase = phase.index;
    if (!allPassed) break;
  }

  // Check if all phases including the last one are completely passed
  const lastPhase = data.phases[data.phases.length - 1];
  const allCompleted = Boolean(
    lastPhase &&
      data.phases.every((p) => p.nodes.every((n) => progressMap.get(n.id)?.status === 'passed')),
  );

  let reopenedCandidate: ComputedPathState['nextTask'] = null;
  let currentPhaseNextTask: ComputedPathState['nextTask'] = null;

  const computedPhases: PathPhaseComputed[] = data.phases.map((phase) => {
    const phaseLocked = phase.index > highestSequentialPhase;
    const phaseCompleted = phase.nodes.every((n) => progressMap.get(n.id)?.status === 'passed');
    const isCurrent = !allCompleted && phase.index === highestSequentialPhase;

    let foundFirstOpenInPhase = false;

    const nodes: PathNodeComputed[] = phase.nodes.map((node) => {
      const progress = progressMap.get(node.id) ?? null;

      if (phaseLocked) {
        return { node, visualState: 'locked', progress };
      }

      if (progress?.status === 'passed') {
        return { node, visualState: 'passed', progress };
      }

      if (progress?.status === 'reopened') {
        if (!reopenedCandidate) {
          reopenedCandidate = { phase, node, status: 'reopened', progress };
        }
        if (!foundFirstOpenInPhase) foundFirstOpenInPhase = true;
        return { node, visualState: 'reopened', progress };
      }

      if (!foundFirstOpenInPhase) {
        foundFirstOpenInPhase = true;
        const visualState: NodeVisualState =
          progress?.status === 'stuck' ? 'stuck' : 'unlocked';
        if (isCurrent && !currentPhaseNextTask) {
          currentPhaseNextTask = { phase, node, status: visualState, progress };
        }
        return { node, visualState, progress };
      }

      return { node, visualState: 'locked', progress };
    });

    return {
      phase,
      locked: phaseLocked,
      completed: phaseCompleted,
      isCurrent,
      nodes,
    };
  });

  const project2Passed = progressMap.get(PROJECT_2_NODE_ID)?.status === 'passed';

  return {
    phases: computedPhases,
    currentPhaseIndex: highestSequentialPhase,
    highestUnlockedPhaseIndex: highestSequentialPhase,
    nextTask: reopenedCandidate ?? currentPhaseNextTask,
    allCompleted,
    jobTrackUnlocked: project2Passed,
    showAwsPrePhase4Reminder: highestSequentialPhase < 4,
  };
}

export interface DueRetestTarget {
  phase: RoadmapPhase;
  node: RoadmapNode;
  row: RoadmapProgressRow;
}

/**
 * Checks if a 2-week recall retest is due across passed nodes.
 * Uses deterministic hashing anchored to the latest retest/pass timestamp
 * so the selected node stays stable until the user resolves it.
 */
export function pickDueRetestNode(
  data: RoadmapData,
  progressRows: RoadmapProgressRow[],
  nowMs: number = Date.now(),
): DueRetestTarget | null {
  const passedRows = progressRows.filter((r) => r.status === 'passed');
  if (passedRows.length === 0) return null;

  const nodeLookup = new Map<string, { phase: RoadmapPhase; node: RoadmapNode }>();
  for (const phase of data.phases) {
    for (const node of phase.nodes) {
      nodeLookup.set(node.id, { phase, node });
    }
  }

  const validPassed = passedRows
    .map((row) => {
      const meta = nodeLookup.get(row.node);
      return meta ? { row, ...meta } : null;
    })
    .filter((item): item is DueRetestTarget => item !== null);

  if (validPassed.length === 0) return null;

  let latestRetestMs = 0;
  let earliestPassMs = Number.POSITIVE_INFINITY;

  for (const item of validPassed) {
    if (item.row.retest_passed_at) {
      const t = Date.parse(item.row.retest_passed_at);
      if (!Number.isNaN(t) && t > latestRetestMs) latestRetestMs = t;
    }
    const passStamp = item.row.date || item.row.updated_at;
    if (passStamp) {
      const p = Date.parse(passStamp);
      if (!Number.isNaN(p) && p < earliestPassMs) earliestPassMs = p;
    }
  }

  const anchorMs =
    latestRetestMs > 0
      ? latestRetestMs
      : Number.isFinite(earliestPassMs)
        ? earliestPassMs
        : nowMs;

  if (nowMs - anchorMs < TWO_WEEKS_MS) {
    return null;
  }

  // Deterministic pseudo-random pick based on anchor epoch & passed count
  const epochBucket = Math.floor(anchorMs / 1000) + validPassed.length * 31;
  const idx = Math.abs(epochBucket) % validPassed.length;
  return validPassed[idx] ?? validPassed[0];
}

export function buildStuckTutorPrompt(
  phase: RoadmapPhase,
  node: RoadmapNode,
  whatITried: string,
): string {
  const tried = whatITried.trim() || '(Describe what commands or steps you ran)';
  return [
    `I am working on Phase ${phase.index} (${phase.title}) — "${node.title}".`,
    `Task: ${node.handsOnTask}`,
    ``,
    `What I already tried:`,
    tried,
    ``,
    `Strict rule: Please act as a Socratic tutor. Give me ONLY 1 small hint or 2 diagnostic questions to run next. Do NOT give me the complete answer, config file, or final solution.`,
  ].join('\n');
}

export function countThisWeekApplications(
  apps: JobApplicationRow[],
  now: Date = new Date(),
): number {
  const { start, end } = getWeekBoundsStr(now);
  return apps.filter((a) => a.applied_date >= start && a.applied_date <= end).length;
}
