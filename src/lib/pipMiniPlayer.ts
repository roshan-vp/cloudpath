interface DocumentPictureInPictureApi {
  window: Window | null;
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPictureApi;
  }
}

export interface PipSnapshot {
  timeText: string;
  phaseLabel: string;
  taskTitle: string;
  fraction: number;
  accentHex: string;
  running: boolean;
  canPause: boolean;
  hardLocked: boolean;
  isStopwatch: boolean;
  quoteText?: string;
}

export interface PipCallbacks {
  onTogglePause: () => void;
  onStop: () => void;
  onFocusApp: () => void;
  onClose?: () => void;
}

const DEFAULT_TITLE = 'Cloudpath · Personal Cloud Career System';
const RING_R = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_R;

let originalFaviconHref: string | null = null;
let lastFaviconKey = '';

export function supportsDocumentPip(): boolean {
  return typeof window !== 'undefined' && Boolean(window.documentPictureInPicture?.requestWindow);
}

export function supportsAnyPip(): boolean {
  if (typeof document === 'undefined') return false;
  return supportsDocumentPip() || Boolean(document.pictureInPictureEnabled);
}

/**
 * Updates Chrome/browser tab title + draws a dynamic circular progress ring into the tab favicon.
 */
export function syncBrowserTabIndicators(snapshot: PipSnapshot | null): void {
  if (typeof document === 'undefined') return;
  if (!snapshot) {
    if (document.title !== DEFAULT_TITLE) {
      document.title = DEFAULT_TITLE;
    }
    restoreFavicon();
    clearMediaSession();
    return;
  }

  const nextTitle = `${snapshot.timeText} · ${snapshot.phaseLabel} — Cloudpath`;
  if (document.title !== nextTitle) {
    document.title = nextTitle;
  }

  const pctBucket = Math.round(snapshot.fraction * 40); // smooth 2.5% favicon updates
  const key = `${pctBucket}|${snapshot.accentHex}`;
  if (key !== lastFaviconKey) {
    lastFaviconKey = key;
    applyFaviconRing(snapshot.fraction, snapshot.accentHex);
  }
}

function getOrCreateFaviconLink(): HTMLLinkElement | null {
  if (typeof document === 'undefined') return null;
  let link = document.querySelector<HTMLLinkElement>('link[rel*="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  if (originalFaviconHref === null) {
    originalFaviconHref = link.getAttribute('href') || '';
  }
  return link;
}

function applyFaviconRing(fraction: number, accentHex: string): void {
  const link = getOrCreateFaviconLink();
  if (!link) return;
  const r = 12;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0.02, Math.min(1, fraction));
  const dashOffset = (c * (1 - clamped)).toFixed(2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0b0d12"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="4"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="${accentHex}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 16 16)"/></svg>`;
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function restoreFavicon(): void {
  if (!lastFaviconKey) return;
  lastFaviconKey = '';
  if (typeof document === 'undefined') return;
  const link = document.querySelector<HTMLLinkElement>('link[rel*="icon"]');
  if (link && originalFaviconHref !== null) {
    if (originalFaviconHref) {
      link.href = originalFaviconHref;
    } else {
      link.removeAttribute('href');
    }
  }
}

export function syncMediaSessionControls(
  snapshot: PipSnapshot | null,
  callbacks: Pick<PipCallbacks, 'onTogglePause' | 'onStop'>,
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  if (!snapshot) {
    clearMediaSession();
    return;
  }

  try {
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: `${snapshot.timeText} · ${snapshot.phaseLabel}`,
        artist: snapshot.taskTitle || 'Cloudpath Focus',
        album: snapshot.hardLocked ? 'Hard Mode Locked' : 'Cloudpath Study Session',
      });
    }
    ms.playbackState = snapshot.running ? 'playing' : 'paused';
    ms.setActionHandler('play', () => {
      if (snapshot.canPause && !snapshot.running) callbacks.onTogglePause();
    });
    ms.setActionHandler('pause', () => {
      if (snapshot.canPause && snapshot.running) callbacks.onTogglePause();
    });
    ms.setActionHandler('stop', () => {
      if (!snapshot.hardLocked) callbacks.onStop();
    });
  } catch {
    // ignore mediaSession restrictions in unsupported browsers
  }
}

function clearMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
    navigator.mediaSession.setActionHandler('play', null);
    navigator.mediaSession.setActionHandler('pause', null);
    navigator.mediaSession.setActionHandler('stop', null);
  } catch {
    // ignore
  }
}

/**
 * Controller for floating Picture-in-Picture mini player (Document PiP on Chrome/Edge, Canvas-Video PiP fallback).
 */
export class FloatingPipController {
  private docPipWin: Window | null = null;
  private docRefs: {
    timeEl: HTMLElement;
    phaseEl: HTMLElement;
    taskEl: HTMLElement;
    arcEl: SVGCircleElement;
    pauseBtn: HTMLButtonElement;
    stopBtn: HTMLButtonElement;
    lockNoteEl: HTMLElement;
    quoteEl: HTMLElement;
  } | null = null;

  private canvas: HTMLCanvasElement | null = null;
  private video: HTMLVideoElement | null = null;
  private callbacks: PipCallbacks | null = null;

  public isOpen(): boolean {
    const docOpen = Boolean(this.docPipWin && !this.docPipWin.closed);
    const vidOpen = Boolean(
      typeof document !== 'undefined' && this.video && document.pictureInPictureElement === this.video,
    );
    return docOpen || vidOpen;
  }

  public async open(snapshot: PipSnapshot, callbacks: PipCallbacks): Promise<boolean> {
    this.callbacks = callbacks;

    // 1. Prefer Chrome/Edge Document Picture-in-Picture for crisp real interactive mini player
    if (supportsDocumentPip() && window.documentPictureInPicture) {
      try {
        if (this.docPipWin && !this.docPipWin.closed) {
          this.update(snapshot);
          this.docPipWin.focus();
          return true;
        }
        const pipWin = await window.documentPictureInPicture.requestWindow({
          width: 340,
          height: 196,
        });
        this.docPipWin = pipWin;
        this.mountDocumentPipDom(pipWin, snapshot);
        pipWin.addEventListener('pagehide', () => {
          this.docPipWin = null;
          this.docRefs = null;
          this.callbacks?.onClose?.();
        });
        return true;
      } catch {
        // Fall through to Video PiP fallback if blocked or errored
      }
    }

    // 2. Fallback: Canvas stream + standard HTML5 Video Picture-in-Picture
    if (typeof document !== 'undefined' && document.pictureInPictureEnabled) {
      try {
        if (!this.canvas) {
          this.canvas = document.createElement('canvas');
          this.canvas.width = 360;
          this.canvas.height = 200;
        }
        if (!this.video) {
          this.video = document.createElement('video');
          this.video.muted = true;
          this.video.playsInline = true;
          this.video.style.position = 'fixed';
          this.video.style.opacity = '0';
          this.video.style.pointerEvents = 'none';
          this.video.style.width = '1px';
          this.video.style.height = '1px';
          document.body.appendChild(this.video);
          this.video.addEventListener('leavepictureinpicture', () => {
            this.callbacks?.onClose?.();
          });
        }

        this.drawCanvasFrame(snapshot);
        if (!this.video.srcObject) {
          const stream = this.canvas.captureStream(2);
          this.video.srcObject = stream;
        }
        await this.video.play();
        if (document.pictureInPictureElement !== this.video) {
          await this.video.requestPictureInPicture();
        }
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  public update(snapshot: PipSnapshot): void {
    if (this.docPipWin && !this.docPipWin.closed && this.docRefs) {
      const { timeEl, phaseEl, taskEl, arcEl, pauseBtn, stopBtn, lockNoteEl, quoteEl } =
        this.docRefs;
      timeEl.textContent = snapshot.timeText;
      phaseEl.textContent = snapshot.phaseLabel;
      phaseEl.style.color = snapshot.accentHex;
      taskEl.textContent = snapshot.taskTitle || 'Deep Work Session';

      const dashOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, snapshot.fraction)));
      arcEl.style.strokeDashoffset = dashOffset.toFixed(2);
      arcEl.style.stroke = snapshot.accentHex;

      pauseBtn.textContent = snapshot.running ? 'Pause' : 'Resume';
      pauseBtn.style.background = snapshot.accentHex;
      pauseBtn.style.display = snapshot.canPause ? 'inline-flex' : 'none';
      stopBtn.style.display = snapshot.hardLocked ? 'none' : 'inline-flex';
      lockNoteEl.style.display = snapshot.hardLocked ? 'inline-flex' : 'none';
      quoteEl.textContent = snapshot.quoteText ? `“${snapshot.quoteText}”` : '';
      return;
    }

    if (
      typeof document !== 'undefined' &&
      this.video &&
      document.pictureInPictureElement === this.video
    ) {
      this.drawCanvasFrame(snapshot);
    }
  }

  public close(): void {
    try {
      if (this.docPipWin && !this.docPipWin.closed) {
        this.docPipWin.close();
      }
    } catch {
      // ignore
    }
    this.docPipWin = null;
    this.docRefs = null;

    try {
      if (typeof document !== 'undefined' && document.pictureInPictureElement === this.video) {
        void document.exitPictureInPicture().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  private mountDocumentPipDom(pipWin: Window, snapshot: PipSnapshot): void {
    const doc = pipWin.document;
    doc.title = 'Cloudpath Mini Player';
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
      body { background: #07090d; color: #fff; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; height: 100vh; overflow: hidden; }
      .row { display: flex; align-items: center; gap: 14px; }
      .ring-wrap { position: relative; width: 68px; height: 68px; shrink: 0; flex: 0 0 68px; }
      .ring-wrap svg { width: 68px; height: 68px; transform: rotate(-90deg); }
      .ring-center { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; opacity: 0.7; letter-spacing: 0.04em; }
      .meta { min-width: 0; flex: 1; }
      .phase { font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; font-weight: 700; margin-bottom: 2px; }
      .time { font-size: 32px; font-weight: 700; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums; }
      .task { font-size: 12px; color: rgba(255,255,255,0.72); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 4px; }
      .quote { font-size: 11px; color: rgba(255,255,255,0.52); font-style: italic; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 4px 0; }
      .actions { display: flex; align-items: center; gap: 8px; }
      button { border: 0; border-radius: 999px; font-size: 11px; font-weight: 700; padding: 7px 14px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: opacity .15s; }
      button:hover { opacity: 0.9; }
      .primary { color: #07090d; }
      .ghost { background: rgba(255,255,255,0.12); color: #fff; }
      .lock-pill { font-size: 10px; color: #d6ff4d; background: rgba(214,255,77,0.12); border: 1px solid rgba(214,255,77,0.3); padding: 5px 10px; border-radius: 999px; display: inline-flex; align-items: center; }
    `;
    doc.head.appendChild(style);

    const root = doc.createElement('div');
    root.style.display = 'flex';
    root.style.flexDirection = 'column';
    root.style.justifyContent = 'space-between';
    root.style.height = '100%';

    root.innerHTML = `
      <div class="row">
        <div class="ring-wrap">
          <svg viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="${RING_R}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="5"></circle>
            <circle id="cp-pip-arc" cx="32" cy="32" r="${RING_R}" fill="none" stroke="${snapshot.accentHex}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="0"></circle>
          </svg>
          <div class="ring-center">CP</div>
        </div>
        <div class="meta">
          <div id="cp-pip-phase" class="phase"></div>
          <div id="cp-pip-time" class="time"></div>
          <div id="cp-pip-task" class="task"></div>
        </div>
      </div>
      <div id="cp-pip-quote" class="quote"></div>
      <div class="actions">
        <button id="cp-pip-pause" class="primary" type="button">Pause</button>
        <button id="cp-pip-stop" class="ghost" type="button">Stop</button>
        <span id="cp-pip-lock" class="lock-pill">Hard Mode Locked</span>
        <button id="cp-pip-focus" class="ghost" style="margin-left:auto" type="button">Open Tab</button>
      </div>
    `;
    doc.body.innerHTML = '';
    doc.body.appendChild(root);

    const timeEl = doc.getElementById('cp-pip-time')!;
    const phaseEl = doc.getElementById('cp-pip-phase')!;
    const taskEl = doc.getElementById('cp-pip-task')!;
    const arcEl = doc.getElementById('cp-pip-arc') as unknown as SVGCircleElement;
    const pauseBtn = doc.getElementById('cp-pip-pause') as HTMLButtonElement;
    const stopBtn = doc.getElementById('cp-pip-stop') as HTMLButtonElement;
    const lockNoteEl = doc.getElementById('cp-pip-lock')!;
    const quoteEl = doc.getElementById('cp-pip-quote')!;
    const focusBtn = doc.getElementById('cp-pip-focus') as HTMLButtonElement;

    pauseBtn.onclick = () => this.callbacks?.onTogglePause();
    stopBtn.onclick = () => this.callbacks?.onStop();
    focusBtn.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      this.callbacks?.onFocusApp();
    };

    this.docRefs = { timeEl, phaseEl, taskEl, arcEl, pauseBtn, stopBtn, lockNoteEl, quoteEl };
    this.update(snapshot);
  }

  private drawCanvasFrame(snapshot: PipSnapshot): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, w, h);

    // Circular wheel on left
    const cx = 78;
    const cy = h / 2;
    const radius = 46;
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = snapshot.accentHex;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const start = -Math.PI / 2;
    const end = start + Math.max(0.02, snapshot.fraction) * Math.PI * 2;
    ctx.arc(cx, cy, radius, start, end);
    ctx.stroke();

    // Text on right
    ctx.fillStyle = snapshot.accentHex;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(snapshot.phaseLabel.toUpperCase(), 148, 66);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(snapshot.timeText, 148, 112);

    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '14px sans-serif';
    const label = (snapshot.taskTitle || 'Deep Work Session').slice(0, 26);
    ctx.fillText(label, 148, 144);
  }
}
