import { describe, expect, it } from 'vitest';
import roadmapJson from '../data/roadmap.json';
import type { JobApplicationRow, RoadmapData, RoadmapProgressRow } from '../types';
import {
  TWO_WEEKS_MS,
  buildStuckTutorPrompt,
  computePathState,
  countThisWeekApplications,
  pickDueRetestNode,
  validateProofSubmission,
} from './roadmapEngine';

const ROADMAP = roadmapJson as RoadmapData;

function makePassedRow(node: string, overrides: Partial<RoadmapProgressRow> = {}): RoadmapProgressRow {
  return {
    node,
    status: 'passed',
    proof_link: 'https://github.com/example/proof',
    note: 'Line 1 what broke\nLine 2 how I debugged\nLine 3 fixed and tested',
    date: '2026-12-01T10:00:00Z',
    solo_verified: true,
    cost_confirmed: true,
    retest_passed_at: null,
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('roadmap.json structure & roadmapEngine', () => {
  it('contains phases 0-9 with 3-6 skill nodes + 1 exit test and <=5 points per node', () => {
    expect(ROADMAP.phases).toHaveLength(10);
    for (let i = 0; i < 10; i++) {
      const phase = ROADMAP.phases[i];
      expect(phase.index).toBe(i);
      const skillNodes = phase.nodes.filter((n) => !n.isExitTest);
      const exitNodes = phase.nodes.filter((n) => n.isExitTest);
      expect(skillNodes.length).toBeGreaterThanOrEqual(3);
      expect(skillNodes.length).toBeLessThanOrEqual(6);
      expect(exitNodes).toHaveLength(1);
      for (const n of phase.nodes) {
        expect(n.whatToLearn.length).toBeGreaterThanOrEqual(1);
        expect(n.whatToLearn.length).toBeLessThanOrEqual(5);
        expect(n.resource.url).toMatch(/^https:\/\//);
      }
    }
  });

  it('requires proof URL, 3 non-empty lines, solo tick, and AWS cost confirmation when needed', () => {
    expect(
      validateProofSubmission({
        proofLink: 'not-a-url',
        note: 'a\nb\nc',
        soloVerified: true,
        costConfirmed: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProofSubmission({
        proofLink: 'https://github.com/user/repo',
        note: 'only line 1\nonly line 2',
        soloVerified: true,
        costConfirmed: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProofSubmission({
        proofLink: 'https://github.com/user/repo',
        note: 'line 1 broke\nline 2 tested\nline 3 fixed',
        soloVerified: false,
        costConfirmed: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProofSubmission({
        proofLink: 'https://github.com/user/repo',
        note: 'line 1 broke\nline 2 tested\nline 3 fixed',
        soloVerified: true,
        costConfirmed: false,
        requiresCostConfirm: true,
      }).valid,
    ).toBe(false);

    expect(
      validateProofSubmission({
        proofLink: 'https://github.com/user/repo',
        note: 'line 1 broke\nline 2 tested\nline 3 fixed',
        soloVerified: true,
        costConfirmed: true,
        requiresCostConfirm: true,
      }).valid,
    ).toBe(true);
  });

  it('keeps future phases locked, unlocks next node on pass, and unlocks Job Track after Project 2', () => {
    const initial = computePathState(ROADMAP, []);
    expect(initial.currentPhaseIndex).toBe(0);
    expect(initial.nextTask?.node.id).toBe('p0-n1');
    expect(initial.phases[1].locked).toBe(true);
    expect(initial.showAwsPrePhase4Reminder).toBe(true);
    expect(initial.jobTrackUnlocked).toBe(false);

    // Passing p0-n1 unlocks p0-n2 cleanly
    const afterOne = computePathState(ROADMAP, [makePassedRow('p0-n1')]);
    expect(afterOne.nextTask?.node.id).toBe('p0-n2');
    expect(afterOne.phases[0].nodes[1].visualState).toBe('unlocked');
    expect(afterOne.phases[0].nodes[2].visualState).toBe('locked');

    // Completing all of Phase 0 opens Phase 1
    const afterPhase0 = computePathState(
      ROADMAP,
      ROADMAP.phases[0].nodes.map((n) => makePassedRow(n.id)),
    );
    expect(afterPhase0.currentPhaseIndex).toBe(1);
    expect(afterPhase0.phases[1].locked).toBe(false);
    expect(afterPhase0.nextTask?.node.id).toBe('p1-n1');

    // Completing through Phase 7 exit test (Project 2) unlocks Job Track
    const throughProject2: RoadmapProgressRow[] = [];
    for (let i = 0; i <= 7; i++) {
      for (const n of ROADMAP.phases[i].nodes) {
        throughProject2.push(makePassedRow(n.id));
      }
    }
    const afterP2 = computePathState(ROADMAP, throughProject2);
    expect(afterP2.jobTrackUnlocked).toBe(true);
    expect(afterP2.currentPhaseIndex).toBe(8);
    expect(afterP2.showAwsPrePhase4Reminder).toBe(false);
  });

  it('triggers a 2-week retest on passed nodes and prioritizes reopened failed nodes', () => {
    const passDate = new Date('2026-12-01T10:00:00Z').getTime();
    const row = makePassedRow('p0-n1', { date: '2026-12-01T10:00:00Z' });

    expect(pickDueRetestNode(ROADMAP, [row], passDate + 10 * 24 * 60 * 60 * 1000)).toBeNull();
    const due = pickDueRetestNode(ROADMAP, [row], passDate + TWO_WEEKS_MS + 1000);
    expect(due?.node.id).toBe('p0-n1');

    // Failing retest marks node 'reopened', making it the top next task
    const reopenedState = computePathState(ROADMAP, [
      makePassedRow('p0-n1', { status: 'reopened' }),
      makePassedRow('p0-n2'),
    ]);
    expect(reopenedState.nextTask?.node.id).toBe('p0-n1');
    expect(reopenedState.nextTask?.status).toBe('reopened');
  });

  it('builds a hints-only tutor prompt and counts current-week job applications', () => {
    const phase = ROADMAP.phases[1];
    const node = phase.nodes[2];
    const prompt = buildStuckTutorPrompt(phase, node, 'Checked systemctl status, got exit code 203');
    expect(prompt).toContain(node.title);
    expect(prompt).toContain('Checked systemctl status');
    expect(prompt).toMatch(/Do NOT give me the complete answer/i);

    const now = new Date('2027-01-02T12:00:00');
    const apps: JobApplicationRow[] = [
      { id: '1', company: 'Acme', role: 'Cloud Eng', applied_date: '2026-12-29', reply: 'Waiting' },
      { id: '2', company: 'Beta', role: 'SRE', applied_date: '2027-01-01', reply: 'Screen / OA' },
      { id: '3', company: 'Old', role: 'DevOps', applied_date: '2026-12-10', reply: 'Rejected' },
    ];
    expect(countThisWeekApplications(apps, now)).toBe(2);
  });
});
