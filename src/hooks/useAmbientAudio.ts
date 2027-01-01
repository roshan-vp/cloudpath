import { useCallback, useEffect, useState } from 'react';
import {
  ambientAudio,
  clampVolume,
  loadAmbientPrefs,
  saveAmbientPrefs,
  type AmbientMode,
  type AmbientPrefs,
} from '../lib/ambientAudio';

export function useAmbientAudio(timerActive: boolean) {
  const [prefs, setPrefs] = useState<AmbientPrefs>(() => loadAmbientPrefs());
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(false);

  const shouldPlay =
    prefs.mode !== 'off' && (!prefs.followTimer || timerActive || previewPlaying);

  useEffect(() => {
    ambientAudio.sync(shouldPlay ? prefs.mode : 'off', prefs.volume);
  }, [shouldPlay, prefs.mode, prefs.volume]);

  useEffect(() => {
    return () => {
      ambientAudio.stopAll();
    };
  }, []);

  const updatePrefs = useCallback((updater: (prev: AmbientPrefs) => AmbientPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveAmbientPrefs(next);
      return next;
    });
  }, []);

  const setMode = useCallback(
    (mode: AmbientMode) => {
      if (mode === 'off') {
        setPreviewPlaying(false);
      } else if (!timerActive) {
        setPreviewPlaying(true);
      }
      updatePrefs((prev) => ({ ...prev, mode }));
    },
    [timerActive, updatePrefs],
  );

  const setVolume = useCallback(
    (volume: number) => {
      updatePrefs((prev) => ({ ...prev, volume: clampVolume(volume) }));
    },
    [updatePrefs],
  );

  const setFollowTimer = useCallback(
    (followTimer: boolean) => {
      if (followTimer && !timerActive) {
        setPreviewPlaying(false);
      }
      updatePrefs((prev) => ({ ...prev, followTimer }));
    },
    [timerActive, updatePrefs],
  );

  return {
    mode: prefs.mode,
    volume: prefs.volume,
    followTimer: prefs.followTimer,
    isPlaying: shouldPlay,
    setMode,
    setVolume,
    setFollowTimer,
  };
}
