export type AmbientMode = 'off' | 'brown' | 'pink' | 'rain' | 'focus40';

export interface AmbientPresetMeta {
  id: AmbientMode;
  label: string;
  desc: string;
}

export const AMBIENT_PRESETS: AmbientPresetMeta[] = [
  { id: 'off', label: 'Off', desc: 'Silent' },
  { id: 'brown', label: 'Brown', desc: 'Warm deep rumble' },
  { id: 'pink', label: 'Pink', desc: 'Balanced soft noise' },
  { id: 'rain', label: 'Rain', desc: 'Gentle steady rainfall' },
  { id: 'focus40', label: '40Hz', desc: 'Warm drone + focus pulse' },
];

export interface AmbientPrefs {
  mode: AmbientMode;
  volume: number;
  followTimer: boolean;
}

const STORAGE_KEY = 'cloudpath:ambient-audio-v1';

export function clampVolume(vol: unknown): number {
  if (typeof vol !== 'number' || !Number.isFinite(vol)) return 0.35;
  return Math.min(1, Math.max(0.05, Math.round(vol * 100) / 100));
}

export function isValidAmbientMode(val: unknown): val is AmbientMode {
  return val === 'off' || val === 'brown' || val === 'pink' || val === 'rain' || val === 'focus40';
}

export function loadAmbientPrefs(): AmbientPrefs {
  const defaults: AmbientPrefs = { mode: 'off', volume: 0.35, followTimer: true };
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AmbientPrefs>;
    return {
      mode: isValidAmbientMode(parsed.mode) ? parsed.mode : 'off',
      volume: clampVolume(parsed.volume),
      followTimer: typeof parsed.followTimer === 'boolean' ? parsed.followTimer : true,
    };
  } catch {
    return defaults;
  }
}

export function saveAmbientPrefs(prefs: AmbientPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage failures.
  }
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function createNoiseBuffer(
  ctx: AudioContext,
  kind: 'brown' | 'pink',
  seconds = 4,
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(sampleRate, Math.floor(sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'brown') {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, lastOut * 3.1));
    }
    return buffer;
  }

  // Paul Kellet's economical pink noise filter
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, pink * 0.11));
  }
  return buffer;
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
  private currentMode: AmbientMode = 'off';

  private ensureContext(): AudioContext | null {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    if (!this.ctx) {
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private teardownGraph() {
    for (const node of this.activeNodes) {
      try {
        node.stop?.();
      } catch {
        // Ignore already-stopped nodes.
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
    }
    this.activeNodes = [];
  }

  private buildGraph(ctx: AudioContext, mode: Exclude<AmbientMode, 'off'>) {
    if (!this.masterGain) return;
    this.teardownGraph();

    if (mode === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'brown');
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 460;

      const trim = ctx.createGain();
      trim.gain.value = 0.72;

      src.connect(filter);
      filter.connect(trim);
      trim.connect(this.masterGain);
      src.start();
      this.activeNodes = [src, filter, trim];
      return;
    }

    if (mode === 'pink') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink');
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2800;

      const trim = ctx.createGain();
      trim.gain.value = 0.45;

      src.connect(filter);
      filter.connect(trim);
      trim.connect(this.masterGain);
      src.start();
      this.activeNodes = [src, filter, trim];
      return;
    }

    if (mode === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink');
      src.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 950;
      bandpass.Q.value = 0.55;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2400;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.85;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.16;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.14;
      lfo.connect(lfoDepth);
      lfoDepth.connect(swellGain.gain);

      src.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(swellGain);
      swellGain.connect(this.masterGain);

      src.start();
      lfo.start();
      this.activeNodes = [src, lfo, lfoDepth, bandpass, lowpass, swellGain];
      return;
    }

    // focus40: subtle warm brown noise bed + soft 180Hz drone with gentle 40Hz amplitude pulse
    const bed = ctx.createBufferSource();
    bed.buffer = createNoiseBuffer(ctx, 'brown');
    bed.loop = true;

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 340;

    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.42;

    bed.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(this.masterGain);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = 180;

    const modGain = ctx.createGain();
    modGain.gain.value = 0.14;

    const pulseOsc = ctx.createOscillator();
    pulseOsc.type = 'sine';
    pulseOsc.frequency.value = 40;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.06;

    pulseOsc.connect(pulseDepth);
    pulseDepth.connect(modGain.gain);
    carrier.connect(modGain);
    modGain.connect(this.masterGain);

    bed.start();
    carrier.start();
    pulseOsc.start();
    this.activeNodes = [bed, bedFilter, bedGain, carrier, modGain, pulseOsc, pulseDepth];
  }

  public sync(mode: AmbientMode, volume: number) {
    const safeVol = clampVolume(volume) * 0.55;
    if (mode === 'off') {
      this.currentMode = 'off';
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      this.teardownGraph();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (this.currentMode !== mode || this.activeNodes.length === 0) {
      this.buildGraph(ctx, mode);
      this.currentMode = mode;
    }

    this.masterGain.gain.setTargetAtTime(safeVol, ctx.currentTime, 0.14);
  }

  public stopAll() {
    this.sync('off', 0);
  }
}

export const ambientAudio = new AmbientAudioEngine();
