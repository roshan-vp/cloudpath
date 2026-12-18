import type { Deadline, Task } from '../types';

const STORAGE_KEY = 'cloudpath:deadline-task-links-v1';

export type DeadlineTaskLinks = Record<string, string>;

export function loadDeadlineTaskLinks(): DeadlineTaskLinks {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: DeadlineTaskLinks = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string' && k && v) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveDeadlineTaskLinks(links: DeadlineTaskLinks): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(links));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Links one deadline to one task cleanly (each task keeps one primary deadline link).
 */
export function linkDeadlineToTask(
  links: DeadlineTaskLinks,
  deadlineId: string,
  taskId: string,
): DeadlineTaskLinks {
  const next: DeadlineTaskLinks = {};
  for (const [dId, tId] of Object.entries(links)) {
    if (dId !== deadlineId && tId !== taskId) {
      next[dId] = tId;
    }
  }
  next[deadlineId] = taskId;
  return next;
}

export function unlinkDeadline(
  links: DeadlineTaskLinks,
  deadlineId: string,
): DeadlineTaskLinks {
  if (!(deadlineId in links)) return links;
  const next = { ...links };
  delete next[deadlineId];
  return next;
}

export function pruneDeadlineTaskLinks(
  links: DeadlineTaskLinks,
  validDeadlineIds: Set<string>,
  validTaskIds: Set<string>,
): DeadlineTaskLinks {
  let changed = false;
  const next: DeadlineTaskLinks = {};
  for (const [dId, tId] of Object.entries(links)) {
    if (validDeadlineIds.has(dId) && validTaskIds.has(tId)) {
      next[dId] = tId;
    } else {
      changed = true;
    }
  }
  return changed ? next : links;
}

export function findDeadlineForTask(
  deadlines: Deadline[],
  links: DeadlineTaskLinks,
  taskId: string,
): Deadline | null {
  for (const dl of deadlines) {
    if (links[dl.id] === taskId) return dl;
  }
  return null;
}

export function findTaskForDeadline(
  tasks: Task[],
  links: DeadlineTaskLinks,
  deadlineId: string,
): Task | null {
  const taskId = links[deadlineId];
  if (!taskId) return null;
  return tasks.find((t) => t.id === taskId) ?? null;
}

export function toLocalDateStr(targetIso: string): string {
  const d = new Date(targetIso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildTaskDeadlineDefault(
  task: Pick<Task, 'title' | 'category' | 'due_date'>,
  todayStr: string,
): {
  title: string;
  category: string;
  dueDate: string;
  targetLocal: string;
  targetIso: string;
} {
  const dueDate = task.due_date || todayStr;
  const targetLocal = `${dueDate}T23:59`;
  const parsed = new Date(targetLocal);
  const targetIso = Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
  return {
    title: task.title.slice(0, 80),
    category: task.category || 'Cloud / DevOps',
    dueDate,
    targetLocal,
    targetIso,
  };
}
