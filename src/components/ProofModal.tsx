import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { countNonEmptyLines, validateProofSubmission } from '../lib/roadmapEngine';
import type { RoadmapNode, RoadmapProgressRow } from '../types';

interface ProofModalProps {
  open: boolean;
  node: RoadmapNode | null;
  existingProgress: RoadmapProgressRow | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    nodeId: string;
    proofLink: string;
    note: string;
    soloVerified: boolean;
    costConfirmed: boolean;
  }) => Promise<boolean>;
}

export function ProofModal({
  open,
  node,
  existingProgress,
  saving,
  onClose,
  onSubmit,
}: ProofModalProps) {
  const [proofLink, setProofLink] = useState('');
  const [note, setNote] = useState('');
  const [soloVerified, setSoloVerified] = useState(false);
  const [costConfirmed, setCostConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !node) return;
    setProofLink(existingProgress?.proof_link ?? '');
    setNote(existingProgress?.status === 'passed' ? existingProgress.note : '');
    setSoloVerified(false);
    setCostConfirmed(false);
    setError(null);
  }, [open, node, existingProgress]);

  if (!open || !node) return null;

  const lineCount = countNonEmptyLines(note);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateProofSubmission({
      proofLink,
      note,
      soloVerified,
      costConfirmed,
      requiresCostConfirm: node.requiresCostConfirm,
    });
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setError(null);
    const ok = await onSubmit({
      nodeId: node.id,
      proofLink,
      note,
      soloVerified,
      costConfirmed: Boolean(node.requiresCostConfirm ? costConfirmed : false),
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Submit proof for ${node.title}`}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff]">
              Proof Gate · Pass Requirement
            </span>
            <h2 className="font-semibold text-lg sm:text-xl mt-0.5">{node.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof dialog"
            className="p-2 rounded-full hover:bg-[var(--gray)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-3.5 text-xs space-y-1">
          <span className="mono-label text-[10px] text-[var(--mut)] block">Proof Required</span>
          <p>{node.proofRequired}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="proof-link" className="mono-label text-[11px] text-[var(--mut)] block mb-1.5">
              GitHub or Screenshot Link
            </label>
            <input
              id="proof-link"
              type="url"
              required
              value={proofLink}
              onChange={(e) => setProofLink(e.target.value)}
              placeholder="https://github.com/username/repo/..."
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="proof-note" className="mono-label text-[11px] text-[var(--mut)]">
                3 lines in my own words: what broke &amp; how I fixed it
              </label>
              <span
                className={`mono-label text-[10px] ${
                  lineCount >= 3 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[var(--mut)]'
                }`}
              >
                {lineCount}/3 lines
              </span>
            </div>
            <textarea
              id="proof-note"
              rows={4}
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                'Line 1: What broke or blocked me...\nLine 2: How I inspected and diagnosed it...\nLine 3: What exact fix made it pass...'
              }
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm leading-relaxed"
            />
          </div>

          <label className="flex items-start gap-3 rounded-2xl border border-[var(--line)] p-3.5 cursor-pointer select-none text-xs sm:text-sm">
            <input
              type="checkbox"
              checked={soloVerified}
              onChange={(e) => setSoloVerified(e.target.checked)}
              className="cp-check mt-0.5 text-[var(--ink)] shrink-0"
            />
            <span className="font-medium">
              Done without AI or a tutorial open.
            </span>
          </label>

          {node.requiresCostConfirm && (
            <label className="flex items-start gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 p-3.5 cursor-pointer select-none text-xs sm:text-sm">
              <input
                type="checkbox"
                checked={costConfirmed}
                onChange={(e) => setCostConfirmed(e.target.checked)}
                className="cp-check mt-0.5 text-amber-600 dark:text-amber-300 shrink-0"
              />
              <span className="flex items-start gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  I confirm all temporary AWS resources from this task are deleted and Billing /
                  Budgets checked.
                </span>
              </span>
            </label>
          )}

          {error && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-[var(--line)] mono-label text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {saving ? 'Saving…' : 'Pass & Unlock Next'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
