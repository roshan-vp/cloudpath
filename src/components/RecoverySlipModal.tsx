import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import { getKolkataTimeStr } from '../lib/recovery';

interface RecoverySlipModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSlip: (input: {
    timeOfDay: string;
    place: string;
    feeling: string;
    trigger: string;
    nextStep: string;
  }) => Promise<unknown>;
}

const PLACE_OPTIONS = ['Bedroom / in bed', 'Desk', 'Living room', 'Other'];
const FEELING_OPTIONS = ['Tired', 'Stressed', 'Bored', 'Stuck', 'Lonely'];
const TRIGGER_OPTIONS = [
  'Phone in bed',
  'Late night',
  'After shift',
  'Boredom',
  'Stress',
  'Tutorial frustration',
];
const NEXT_STEP_OPTIONS = [
  'Put phone outside bedroom',
  'Drink water & rest',
  '10-min small task',
  'Short walk',
];

function getDefaultTimeBucket(hhmm: string): string {
  const hour = Number(hhmm.slice(0, 2));
  if (Number.isNaN(hour)) return 'Late night';
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 18) return 'Afternoon';
  if (hour >= 18 && hour < 23) return 'Evening (6–11 pm)';
  return 'Late night (11 pm–5 am)';
}

export function RecoverySlipModal({ open, onClose, onSaveSlip }: RecoverySlipModalProps) {
  const [timeOfDay, setTimeOfDay] = useState('Late night (11 pm–5 am)');
  const [place, setPlace] = useState('Bedroom / in bed');
  const [feeling, setFeeling] = useState('Tired');
  const [trigger, setTrigger] = useState('Phone in bed');
  const [nextStep, setNextStep] = useState('Put phone outside bedroom');
  const [saving, setSaving] = useState(false);
  const [submittedNextStep, setSubmittedNextStep] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTimeOfDay(getDefaultTimeBucket(getKolkataTimeStr()));
    setPlace('Bedroom / in bed');
    setFeeling('Tired');
    setTrigger('Phone in bed');
    setNextStep('Put phone outside bedroom');
    setSubmittedNextStep(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const chosenNext = nextStep.trim() || 'Put phone outside bedroom';
    const saved = await onSaveSlip({
      timeOfDay,
      place,
      feeling,
      trigger,
      nextStep: chosenNext,
    });
    setSaving(false);
    if (saved) {
      setSubmittedNextStep(chosenNext);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-label="Quick slip log"
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="mono-label text-[var(--mut)] block">Quick Log (&lt; 30s)</span>
            <h3 className="font-semibold text-xl mt-0.5">
              {submittedNextStep ? 'Restart now' : 'Log & reset'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close slip form"
            className="p-2 rounded-full hover:bg-[var(--gray)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedNextStep ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#0b0d12] text-white p-5 space-y-2.5">
              <span className="mono-label text-[#d6ff4d] flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Fresh start
              </span>
              <p className="text-sm text-white/90 leading-relaxed">
                A slip only resets today’s count. Your best streak, total clean days, and Cloudpath
                progress stay yours.
              </p>
              <div className="rounded-xl bg-white/10 p-3 mt-2">
                <span className="mono-label text-[10px] text-[#7cc6ff] block">Your next step</span>
                <p className="font-medium text-base mt-0.5 flex items-center gap-2">
                  <ArrowRight className="w-4 h-4 text-[#d6ff4d] shrink-0" aria-hidden="true" />
                  {submittedNextStep}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3.5 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95"
            >
              Restart now
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="mono-label text-[var(--mut)] block mb-1.5">Time</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Morning',
                  'Afternoon',
                  'Evening (6–11 pm)',
                  'Late night (11 pm–5 am)',
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setTimeOfDay(opt)}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      timeOfDay === opt
                        ? 'bg-[#0a63e8] border-[#0a63e8] text-white font-medium'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mono-label text-[var(--mut)] block mb-1.5">Place</label>
              <div className="flex flex-wrap gap-1.5">
                {PLACE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPlace(opt)}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      place === opt
                        ? 'bg-[#0a63e8] border-[#0a63e8] text-white font-medium'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mono-label text-[var(--mut)] block mb-1.5">Feeling</label>
              <div className="flex flex-wrap gap-1.5">
                {FEELING_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFeeling(opt)}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      feeling === opt
                        ? 'bg-[#0a63e8] border-[#0a63e8] text-white font-medium'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mono-label text-[var(--mut)] block mb-1.5">Trigger</label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {TRIGGER_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setTrigger(opt)}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      trigger === opt
                        ? 'bg-[#0a63e8] border-[#0a63e8] text-white font-medium'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="Or type custom trigger…"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
              />
            </div>

            <div>
              <label className="mono-label text-[var(--mut)] block mb-1.5">Next small step</label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {NEXT_STEP_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setNextStep(opt)}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      nextStep === opt
                        ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12] font-semibold'
                        : 'bg-[var(--gray)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={nextStep}
                onChange={(e) => setNextStep(e.target.value)}
                placeholder="What is one simple action right now?"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3.5 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold hover:brightness-95 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save & see next step'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
