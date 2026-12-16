import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, Shield, X } from 'lucide-react';
import { pad2 } from '../lib/dates';

interface RecoveryUrgeModalProps {
  open: boolean;
  onClose: () => void;
  onSaveUrge: (input: {
    intensityBefore: number;
    intensityAfter: number;
    actionTaken: string;
    resisted: boolean;
  }) => Promise<unknown>;
}

const URGE_ACTIONS = [
  'Stand up right now',
  'Leave the phone outside the room',
  'Drink a full glass of water',
  'Walk for a few minutes',
  'Message a friend',
];

export function RecoveryUrgeModal({ open, onClose, onSaveUrge }: RecoveryUrgeModalProps) {
  const [step, setStep] = useState<'timer' | 'outcome'>('timer');
  const [secondsLeft, setSecondsLeft] = useState(10 * 60);
  const [running, setRunning] = useState(true);
  const [intensityBefore, setIntensityBefore] = useState(3);
  const [intensityAfter, setIntensityAfter] = useState(1);
  const [checkedActions, setCheckedActions] = useState<string[]>([]);
  const [resisted, setResisted] = useState(true);
  const [saving, setSaving] = useState(false);

  const endAtRef = useRef<number>(Date.now() + 10 * 60 * 1000);

  useEffect(() => {
    if (!open) return;
    setStep('timer');
    setSecondsLeft(10 * 60);
    setRunning(true);
    setIntensityBefore(3);
    setIntensityAfter(1);
    setCheckedActions([]);
    setResisted(true);
    endAtRef.current = Date.now() + 10 * 60 * 1000;
  }, [open]);

  useEffect(() => {
    if (!open || !running || step !== 'timer') return;
    const id = window.setInterval(() => {
      const rem = (endAtRef.current - Date.now()) / 1000;
      if (rem <= 0) {
        window.clearInterval(id);
        setSecondsLeft(0);
        setRunning(false);
        setStep('outcome');
      } else {
        setSecondsLeft(rem);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [open, running, step]);

  if (!open) return null;

  const displaySecs = Math.max(0, Math.ceil(secondsLeft));
  const clock = `${pad2(Math.floor(displaySecs / 60))}:${pad2(displaySecs % 60)}`;

  const toggleAction = (action: string) => {
    setCheckedActions((prev) =>
      prev.includes(action) ? prev.filter((a) => a !== action) : [...prev, action],
    );
  };

  const handleToggleTimer = () => {
    if (running) {
      setSecondsLeft(Math.max(0, (endAtRef.current - Date.now()) / 1000));
      setRunning(false);
    } else {
      endAtRef.current = Date.now() + secondsLeft * 1000;
      setRunning(true);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    await onSaveUrge({
      intensityBefore,
      intensityAfter,
      actionTaken: checkedActions.join(', ') || '10-minute pause',
      resisted,
    });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-label="10-minute urge reset"
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              10-Minute Pause
            </span>
            <h3 className="font-semibold text-xl mt-0.5">Ride the wave</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close urge timer"
            className="p-2 rounded-full hover:bg-[var(--gray)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'timer' ? (
          <>
            <div className="rounded-2xl bg-[#0b0d12] text-white p-5 text-center space-y-3">
              <div className="font-medium text-5xl tracking-[-0.05em] tabular-nums">{clock}</div>
              <p className="text-xs text-white/80">
                Most urges peak and fade within 10 minutes if you change your state.
              </p>
              <div className="flex gap-2 justify-center">
                <button
                  type="button"
                  onClick={handleToggleTimer}
                  className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {running ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setStep('outcome');
                  }}
                  className="px-4 py-2 rounded-full border border-white/30 text-white mono-label text-xs hover:bg-white/10"
                >
                  Check in now
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="mono-label text-[var(--mut)] block">
                Starting intensity (1–5)
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setIntensityBefore(lvl)}
                    className={`py-2.5 rounded-xl border mono-label text-xs font-semibold transition ${
                      intensityBefore === lvl
                        ? 'bg-[#0a63e8] border-[#0a63e8] text-white'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="mono-label text-[var(--mut)] block">
                Pick one or two actions right now
              </span>
              <div className="space-y-2">
                {URGE_ACTIONS.map((action) => {
                  const active = checkedActions.includes(action);
                  return (
                    <button
                      key={action}
                      type="button"
                      onClick={() => toggleAction(action)}
                      className={`w-full text-left px-4 py-3 rounded-2xl border text-sm flex items-center justify-between gap-2 transition ${
                        active
                          ? 'bg-[#d6ff4d]/25 border-[#d6ff4d] font-medium'
                          : 'bg-[var(--gray)] border-[var(--line)] hover:border-[var(--mut)]'
                      }`}
                    >
                      <span>{action}</span>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12]'
                            : 'border-[var(--mut)]'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="mono-label text-[var(--mut)] block">
                How strong is the urge now? (1 = calm, 5 = intense)
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setIntensityAfter(lvl)}
                    className={`py-3 rounded-xl border mono-label text-xs font-semibold transition ${
                      intensityAfter === lvl
                        ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12]'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="mono-label text-[var(--mut)] block">Did you resist?</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setResisted(true)}
                  className={`py-3 rounded-2xl border mono-label text-xs font-semibold transition ${
                    resisted
                      ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12]'
                      : 'bg-[var(--gray)] border-[var(--line)]'
                  }`}
                >
                  Yes, resisted
                </button>
                <button
                  type="button"
                  onClick={() => setResisted(false)}
                  className={`py-3 rounded-2xl border mono-label text-xs font-semibold transition ${
                    !resisted
                      ? 'bg-[#0a63e8] border-[#0a63e8] text-white'
                      : 'bg-[var(--gray)] border-[var(--line)]'
                  }`}
                >
                  No, had a slip
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="w-full py-3.5 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save & continue'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
