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

export interface UserSettings {
  user_id?: string;
  identity_statement: string;
  include_private_in_exports: boolean;
  streak_shields_used: string[];
  whatsapp_alerts_enabled: boolean;
  whatsapp_phone: string;
  whatsapp_apikey: string;
  updated_at?: string;
}

export interface DailyReflection {
  id: string;
  user_id?: string;
  date: string;
  morning_grounding: string;
  morning_priority: string;
  morning_guardrail: string;
  evening_learned: string;
  evening_disagreed: string;
  evening_life_link: string;
  evening_differently: string;
  updated_at: string;
  created_at?: string;
}
