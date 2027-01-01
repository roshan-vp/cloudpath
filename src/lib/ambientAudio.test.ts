import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AMBIENT_PRESETS,
  clampVolume,
  isValidAmbientMode,
  loadAmbientPrefs,
  saveAmbientPrefs,
} from './ambientAudio';
import {
  clampDailyTargetMinutes,
  DEFAULT_DAILY_TARGET_MINUTES,
  loadDailyFocusTargetMinutes,
  saveDailyFocusTargetMinutes,
} from './focusTarget';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('ambientAudio & focusTarget helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('validates and clamps ambient audio settings cleanly', () => {
    expect(AMBIENT_PRESETS.map((p) => p.id)).toEqual(['off', 'brown', 'pink', 'rain', 'focus40']);
    expect(isValidAmbientMode('rain')).toBe(true);
    expect(isValidAmbientMode('unknown')).toBe(false);
    expect(clampVolume(0)).toBe(0.05);
    expect(clampVolume(2.5)).toBe(1);

    saveAmbientPrefs({ mode: 'brown', volume: 0.5, followTimer: false });
    expect(loadAmbientPrefs()).toEqual({ mode: 'brown', volume: 0.5, followTimer: false });
  });

  it('persists and clamps daily focus target minutes', () => {
    expect(clampDailyTargetMinutes(Number.NaN)).toBe(DEFAULT_DAILY_TARGET_MINUTES);
    expect(clampDailyTargetMinutes(5)).toBe(15);
    expect(clampDailyTargetMinutes(900)).toBe(720);

    saveDailyFocusTargetMinutes(90);
    expect(loadDailyFocusTargetMinutes()).toBe(90);
  });
});
