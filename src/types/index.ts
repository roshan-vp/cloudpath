export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'done';
export type TaskSort = 'position' | 'priority' | 'due_date';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  user_id?: string;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  due_date: string | null;
  position: number;
  is_must_do: boolean;
  recurrence?: string | null;
  labels?: string[];
  subtasks?: Subtask[];
  completed_at: string | null;
  created_at: string;
}

export interface Checkin {
  id: string;
  date: string;
  done: boolean;
  bad_day: boolean;
  learned: string;
  tomorrow_action: string;
}

export interface DailyChecklistItem {
  date: string;
  item_index: number;
  done: boolean;
}

export interface FocusSession {
  id: string;
  started_at: string;
  minutes: number;
  duration_seconds: number;
  source: 'pomodoro' | 'stopwatch';
  task_id: string | null;
}

export interface WeeklyReview {
  id: string;
  week_start: string;
  content: string;
}

export interface Milestone {
  id: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  title: string;
  done: boolean;
  position: number;
}

export interface Deadline {
  id: string;
  title: string;
  target_at: string;
  category: string;
  whatsapp_notified_stages?: string[];
}

export type CoachMode = 'coach' | 'mentor' | 'interview';

export type ProposedAction =
  | {
      id: string;
      type: 'create_task';
      title: string;
      priority: TaskPriority;
      category: string;
      due_date: string | null;
    }
  | {
      id: string;
      type: 'create_card';
      front: string;
      back: string;
      tags: string[];
    }
  | {
      id: string;
      type: 'create_error_log';
      topic: string;
      what_happened: string;
      why: string;
      fix: string;
    }
  | {
      id: string;
      type: 'set_tomorrow_action';
      action: string;
    };

export interface CoachMessage {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  mode: CoachMode;
  content: string;
  proposed_actions: ProposedAction[];
  provider?: string | null;
  used_backup?: boolean;
  created_at: string;
}

export interface DailyBriefing {
  id: string;
  date: string;
  content: string;
  provider?: string | null;
  created_at: string;
}

export interface Deck {
  id: string;
  title: string;
  description: string;
  created_at: string;
}

export interface Flashcard {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  tags: string[];
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_due: string;
  created_at: string;
}

export interface CardReview {
  id: string;
  card_id: string;
  rating: 1 | 2 | 3 | 4;
  confidence: 1 | 2 | 3;
  reviewed_at: string;
  next_due: string;
}

export interface LearningLogEntry {
  id: string;
  date: string;
  topic: string;
  recall_text: string;
  focus_session_id: string | null;
  created_at: string;
}

export interface ErrorLogEntry {
  id: string;
  date: string;
  topic: string;
  what_happened: string;
  why: string;
  fix: string;
  reviewed_count: number;
  last_reviewed_at: string | null;
  created_at: string;
}

export interface TeachSession {
  id: string;
  week_start: string;
  topic: string;
  notes: string;
  audio_path: string | null;
  created_at: string;
}

export type SkillLevel = 'seen' | 'practiced' | 'can_do_alone' | 'can_teach';

export interface SkillMastery {
  id: string;
  skill: string;
  level: SkillLevel;
  updated_at: string;
}

export interface ToastItem {
  id: string;
  message: string;
  variant?: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export type XpSource =
  | 'focus'
  | 'task'
  | 'checklist'
  | 'habit'
  | 'avoid_clean'
  | 'slip'
  | 'review'
  | 'flashcard'
  | 'proof'
  | 'bonus';

export interface XpEvent {
  id: string;
  user_id?: string;
  created_at: string;
  source: XpSource;
  ref_id: string | null;
  points: number;
  counts_toward_level: boolean;
  note: string;
}

export type HabitType = 'build' | 'avoid';
export type HabitLogStatus = 'done' | 'clean' | 'slip';

export interface Habit {
  id: string;
  user_id?: string;
  name: string;
  type: HabitType;
  icon: string;
  penalty: number;
  is_private: boolean;
  neutral_label: string;
  active: boolean;
  position: number;
  created_at: string;
}

export interface HabitLog {
  id: string;
  user_id?: string;
  habit_id: string;
  date: string;
  status: HabitLogStatus;
  created_at: string;
}

export interface XpTitleTier {
  minLevel: number;
  title: string;
}

export interface XpConfig {
  focus25: number;
  focus50: number;
  checklistItem: number;
  checklistAllBonus: number;
  dailyDone: number;
  streakBonusPerDay: number;
  streakBonusCap: number;
  taskLow: number;
  taskMedium: number;
  taskHigh: number;
  flashcardEach: number;
  flashcardQueueClear: number;
  errorLogFix: number;
  weeklyReview: number;
  roadmapProof: number;
  positiveHabit: number;
  avoidClean: number;
  weeklyFiveDaysBonus: number;
  defaultAvoidPenalty: number;
  dailyPenaltyCap: number;
  bounceBackBonus: number;
  dailyFocusCap: number;
  dailyFlashcardXpCap: number;
  dailyTaskCap: number;
  taskMinAgeSeconds: number;
  titles: XpTitleTier[];
}

export interface BotProfile {
  currentStage: string;
  learningSources: string;
  learningMethod: string;
  coreWhy: string;
  activeProjects: string;
  goals: string;
  flaws: string;
  motivation: string;
  whatToDo: string;
  philosophy: string;
  identityStatement: string;
}

export interface UserSettings {
  user_id?: string;
  xp_config: XpConfig;
  bot_profile: BotProfile;
  daily_checklist_items: string[];
  include_private_in_exports: boolean;
  streak_shields_used: string[];
  whatsapp_alerts_enabled: boolean;
  whatsapp_phone: string;
  whatsapp_apikey: string;
  updated_at?: string;
}

export interface UserStats {
  user_id?: string;
  total_skill_xp: number;
  level: number;
  weekly_balance: number;
  last_week_balance: number;
  current_streak: number;
  best_streak: number;
}

export type RecoveryCheckinStatus = 'clean' | 'slip';

export interface RecoveryCheckin {
  id: string;
  user_id?: string;
  date: string;
  status: RecoveryCheckinStatus;
  note: string;
  created_at: string;
}

export interface RecoverySlip {
  id: string;
  user_id?: string;
  occurred_at: string;
  local_date: string;
  time_of_day: string;
  place: string;
  feeling: string;
  trigger: string;
  next_step: string;
  created_at: string;
}

export interface RecoveryUrge {
  id: string;
  user_id?: string;
  occurred_at: string;
  local_date: string;
  intensity_before: number;
  intensity_after: number | null;
  action_taken: string;
  resisted: boolean;
  created_at: string;
}

export interface RecoveryArticleProgress {
  id: string;
  user_id?: string;
  day_number: number;
  read_date: string;
  reflection: string;
  created_at: string;
}
