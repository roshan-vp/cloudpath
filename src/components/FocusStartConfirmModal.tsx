import { useEffect, useState } from 'react';
import { Clock, Lock, Play, Shield, ShieldAlert, X } from 'lucide-react';
import { DAILY_EMERGENCY_LIMIT, type TimerLockMode } from '../lib/focusTimerState';
import { getPhaseLabel, type PendingStartRequest } from '../hooks/useFocusEngine';

interface FocusStartConfirmModalProps {
  pending: PendingStartRequest | null;
  emergenciesRemaining: number;
  onConfirm: (lockMode?: TimerLockMode) => void;
  onCancel: () => void;
}

export function FocusStartConfirmModal({
  pending,
  emergenciesRemaining,
  onConfirm,
  onCancel,
}: FocusStartConfirmModalProps) {
  const [lockMode, setLockMode] = useState<TimerLockMode>('standard');

  useEffect(() => {
    if (pending) {
      setLockMode(pending.lockMode);
    }
  }, [pending]);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm(pending.mode === 'timer' ? lockMode : undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, lockMode, onConfirm, onCancel]);

  if (!pending) return null;

  const isStopwatch = pending.mode === 'stopwatch';
  const endsAtStr = !isStopwatch
    ? new Date(Date.now() + pending.seconds * 1000).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
  const phaseLabel = isStopwatch ? 'Stopwatch Flow' : getPhaseLabel('timer', pending.phase);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm focus session start"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[92] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-[28px] bg-[#0b0d12] text-white border border-white/15 shadow-2xl p-6 space-y-5 cp-menu-in">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="mono-label text-[11px] text-[#d6ff4d]">Ready Check</span>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">
              Start {phaseLabel}?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel start"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/80 transition"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Summary Card */}
        <div className="rounded-2xl bg-white/[0.04] border border-white/12 p-4 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="mono-label text-[11px] text-white/60 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#7cc6ff]" aria-hidden="true" />
              {isStopwatch ? 'Elapsed timer' : 'Duration'}
            </span>
            <b className="font-mono text-base text-white tabular-nums">
              {isStopwatch ? 'Count up' : `${pending.minutes} min (ends ${endsAtStr})`}
            </b>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <span className="mono-label text-[11px] text-white/60">Task</span>
            <span className="text-xs sm:text-sm font-medium text-white/95 truncate max-w-[230px]">
              {pending.taskTitle}
            </span>
          </div>
        </div>

        {/* Mode Selector (for Timer) + 2/day Emergency Quota Info */}
        {!isStopwatch && (
          <div className="space-y-2.5">
            <span className="mono-label text-[10px] text-white/60 block">Session Lock Mode</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLockMode('standard')}
                className={`rounded-2xl border p-3 text-left transition ${
                  lockMode === 'standard'
                    ? 'border-[#d6ff4d] bg-[#d6ff4d]/12 text-white'
                    : 'border-white/15 bg-white/[0.03] text-white/75 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Shield className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
                  Standard
                </div>
                <p className="mt-1 text-[11px] text-white/65 leading-snug">
                  Pause, mini player, or stop anytime.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setLockMode('hard')}
                className={`rounded-2xl border p-3 text-left transition ${
                  lockMode === 'hard'
                    ? 'border-[#d6ff4d] bg-[#d6ff4d]/12 text-white'
                    : 'border-white/15 bg-white/[0.03] text-white/75 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Lock className="w-3.5 h-3.5 text-[#d6ff4d]" aria-hidden="true" />
                  Hard Mode
                </div>
                <p className="mt-1 text-[11px] text-white/65 leading-snug">
                  Full screen locked until Break.
                </p>
              </button>
            </div>

            <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-white/80">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                Daily Emergency exits
              </span>
              <span
                className={`mono-label text-[11px] font-semibold ${
                  emergenciesRemaining > 0 ? 'text-[#d6ff4d]' : 'text-amber-300'
                }`}
              >
                {emergenciesRemaining} / {DAILY_EMERGENCY_LIMIT} left today
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-3 px-4 rounded-full border border-white/25 bg-white/5 hover:bg-white/10 mono-label text-xs font-medium text-white transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(isStopwatch ? undefined : lockMode)}
            className="flex-1 py-3 px-4 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            Confirm & Start
          </button>
        </div>
      </div>
    </div>
  );
}
