export type NodeStatus = 'passed' | 'stuck' | 'reopened';

export type NodeVisualState = 'locked' | 'unlocked' | 'passed' | 'stuck' | 'reopened';

export type ProjectTag = 'PROJECT 1' | 'PROJECT 2' | 'PROJECT 3';

export interface RoadmapResource {
  title: string;
  url: string;
}

export interface RoadmapNode {
  id: string;
  phaseIndex: number;
  title: string;
  isExitTest: boolean;
  projectTag?: ProjectTag;
  whatToLearn: string[];
  resource: RoadmapResource;
  handsOnTask: string;
  proofRequired: string;
  requiresCostConfirm?: boolean;
}

export interface RoadmapPhase {
  index: number;
  title: string;
  exitTestSummary: string;
  projectTag?: ProjectTag;
  awsCostWarning?: string;
  nodes: RoadmapNode[];
}

export interface RoadmapData {
  phases: RoadmapPhase[];
}

export interface RoadmapProgressRow {
  id?: string;
  user_id?: string;
  node: string;
  status: NodeStatus;
  proof_link: string;
  note: string;
  date: string | null;
  solo_verified: boolean;
  cost_confirmed: boolean;
  retest_passed_at?: string | null;
  updated_at: string;
}

export type ApplicationReply =
  | 'Waiting'
  | 'Screen / OA'
  | 'Interview'
  | 'Offer'
  | 'Rejected';

export interface JobApplicationRow {
  id: string;
  user_id?: string;
  company: string;
  role: string;
  applied_date: string;
  reply: string;
  created_at?: string;
}

export interface ToastItem {
  id: string;
  message: string;
  variant?: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}
