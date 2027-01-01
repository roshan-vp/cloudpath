const STORAGE_KEY = 'cloudpath:daily-focus-target-v1';

export const DEFAULT_DAILY_TARGET_MINUTES = 120;
export const DAILY_TARGET_PRESETS = [60, 90, 120, 180] as const;

export function clampDailyTargetMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_DAILY_TARGET_MINUTES;
  }
  return Math.min(720, Math.max(15, Math.round(value)));
}

export function loadDailyFocusTargetMinutes(): number {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_DAILY_TARGET_MINUTES;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DAILY_TARGET_MINUTES;
    return clampDailyTargetMinutes(Number(raw));
  } catch {
    return DEFAULT_DAILY_TARGET_MINUTES;
  }
}

export function saveDailyFocusTargetMinutes(minutes: number): number {
  const safe = clampDailyTargetMinutes(minutes);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(safe));
    } catch {
      // Ignore storage failures.
    }
  }
  return safe;
}
