import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, HelpCircle, X } from 'lucide-react';
import { buildStuckTutorPrompt } from '../lib/roadmapEngine';
import type { RoadmapNode, RoadmapPhase, RoadmapProgressRow } from '../types';

interface StuckModalProps {
  open: boolean;
  phase: RoadmapPhase | null;
  node: RoadmapNode | null;
  existingProgress: RoadmapProgressRow | null;
  saving: boolean;
  onClose: () => void;
  onSaveStuck: (nodeId: string, whatITried: string) => Promise<boolean>;
}

export function StuckModal({
  open,
  phase,
  node,
  existingProgress,
  saving,
  onClose,
  onSaveStuck,
}: StuckModalProps) {
  const [whatITried, setWhatITried] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  useEffect(() => {
    if (!open || !node) return;
    setWhatITried(existingProgress?.note ?? '');
    setCopiedPrompt(null);
    setCopiedFeedback(false);
  }, [open, node, existingProgress]);

  if (!open || !phase || !node) return null;

  const copyPromptToClipboard = async (prompt: string) => {
    try {
      await navigator.clipboard?.writeText(prompt);
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 2000);
    } catch {
      // Clipboard may fail in non-HTTPS or test env; textarea fallback stays visible.
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!whatITried.trim()) return;
    await onSaveStuck(node.id, whatITried);
    const prompt = buildStuckTutorPrompt(phase, node, whatITried);
    setCopiedPrompt(prompt);
    await copyPromptToClipboard(prompt);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Stuck helper for ${node.title}`}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff] inline-flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Stuck · Hints Only
            </span>
            <h2 className="font-semibold text-lg mt-0.5">{node.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stuck helper"
            className="p-2 rounded-full hover:bg-[var(--gray)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="stuck-tried" className="mono-label text-[11px] text-[var(--mut)] block mb-1.5">
              What have you already tried and what exact error appeared?
            </label>
            <textarea
              id="stuck-tried"
              rows={4}
              required
              value={whatITried}
              onChange={(e) => setWhatITried(e.target.value)}
              placeholder="Command run, log output seen, and what your hypothesis was..."
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !whatITried.trim()}
            className="w-full py-3 px-5 rounded-full bg-[#0b0d12] text-[#d6ff4d] dark:bg-[#d6ff4d] dark:text-[#0b0d12] mono-label text-xs font-semibold hover:opacity-95 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save & Copy Hint-Only Tutor Question'}
          </button>
        </form>

        {copiedPrompt && (
          <div className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="mono-label text-[10px] text-emerald-600 dark:text-emerald-400">
                {copiedFeedback ? 'Copied to clipboard' : 'Tutor Prompt Ready'}
              </span>
              <button
                type="button"
                onClick={() => void copyPromptToClipboard(copiedPrompt)}
                className="mono-label text-[10px] px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--bg)] inline-flex items-center gap-1"
              >
                {copiedFeedback ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedFeedback ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="text-xs whitespace-pre-wrap font-mono text-[var(--ink)] bg-[var(--bg)] rounded-xl p-3 border border-[var(--line)] max-h-48 overflow-y-auto">
              {copiedPrompt}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
