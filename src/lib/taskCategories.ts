export const DEFAULT_TASK_CATEGORIES = [
  'AWS',
  'Networking',
  'Core Concepts',
  'Coding',
  'AI',
  'General',
] as const;

const TASK_CATEGORIES_STORAGE_KEY = 'cloudpath:task-categories';

export function normalizeCategoryName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

export function loadTaskCategories(): string[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(TASK_CATEGORIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const clean = Array.from(
            new Set(
              parsed
                .filter((item): item is string => typeof item === 'string')
                .map(normalizeCategoryName)
                .filter(Boolean),
            ),
          );
          if (clean.length > 0) return clean;
        }
      }
    }
  } catch {
    // Ignore storage read errors and fall back to defaults
  }
  return [...DEFAULT_TASK_CATEGORIES];
}

export function saveTaskCategories(categories: string[]): string[] {
  const clean = Array.from(
    new Set(categories.map(normalizeCategoryName).filter(Boolean)),
  );
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TASK_CATEGORIES_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // Ignore storage write errors
  }
  return clean;
}

export function mergeTaskCategories(saved: string[], existingTaskCategories: string[]): string[] {
  const seenLower = new Set<string>();
  const result: string[] = [];

  for (const raw of [...saved, ...existingTaskCategories]) {
    const clean = normalizeCategoryName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    result.push(clean);
  }

  return result;
}

export interface CategoryTaskGroup<T extends { category: string }> {
  category: string;
  tasks: T[];
}

/**
 * Groups tasks into separate buckets per category without colliding across topics.
 */
export function groupTasksByCategory<T extends { category: string }>(
  tasks: T[],
  orderedCategories: string[],
): CategoryTaskGroup<T>[] {
  const buckets = new Map<string, { label: string; tasks: T[] }>();

  for (const raw of orderedCategories) {
    const clean = normalizeCategoryName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!buckets.has(key)) {
      buckets.set(key, { label: clean, tasks: [] });
    }
  }

  for (const task of tasks) {
    const clean = normalizeCategoryName(task.category || '') || 'General';
    const key = clean.toLowerCase();
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { label: clean, tasks: [] };
      buckets.set(key, bucket);
    }
    bucket.tasks.push(task);
  }

  return Array.from(buckets.values()).map((b) => ({
    category: b.label,
    tasks: b.tasks,
  }));
}
