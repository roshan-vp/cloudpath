const MUTE_KEY = 'cloudpath:streak-sound-muted';

export function isStreakSoundMuted(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStreakSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/**
 * Plays a 3-stage Web Audio celebration matching the flame ignition,
 * rising triad digit morph, and completion/ice-freeze chime.
 */
export function playStreakCelebrationSound(variant: 'ignite' | 'freeze' = 'ignite'): void {
  if (isStreakSoundMuted()) return;
  if (typeof window === 'undefined') return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // 1. Ignition whoosh / warm swell (0.00s -> 0.50s)
    const bufferLen = Math.floor(ctx.sampleRate * 0.48);
    const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(variant === 'freeze' ? 1600 : 720, now + 0.45);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.1, now + 0.16);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.48);

    // 2. Warm ascending ignition chord / crystal arpeggio (0.45s -> 1.25s)
    const notes =
      variant === 'freeze'
        ? [523.25, 659.25, 783.99, 1046.5, 1567.98] // C5 E5 G5 C6 G6 crystalline
        : [369.99, 493.88, 739.99, 1108.73, 1479.98]; // F#4 B4 F#5 C#6 F#6 warm ignition triad

    notes.forEach((freq, idx) => {
      const start = now + 0.44 + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx >= 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.16 : 0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });

    // 3. Final day-check / freeze settle chime (1.28s)
    const popStart = now + 1.28;
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(variant === 'freeze' ? 2093.0 : 1479.98, popStart);
    popGain.gain.setValueAtTime(0.001, popStart);
    popGain.gain.linearRampToValueAtTime(0.14, popStart + 0.015);
    popGain.gain.exponentialRampToValueAtTime(0.001, popStart + 0.42);
    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(popStart);
    popOsc.stop(popStart + 0.45);
  } catch {
    // Ignore Web Audio blocks when autoplay policy rejects without gesture
  }
}
