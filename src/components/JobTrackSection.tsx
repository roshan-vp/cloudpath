import { useState, type FormEvent } from 'react';
import { Briefcase, Lock, Plus } from 'lucide-react';
import {
  JOB_WEEKLY_TARGET,
  countThisWeekApplications,
  getTodayLocalDateStr,
} from '../lib/roadmapEngine';
import type { ApplicationReply, JobApplicationRow } from '../types';

interface JobTrackSectionProps {
  unlocked: boolean;
  applications: JobApplicationRow[];
  loading: boolean;
  needsMigration: boolean;
  onAddApplication: (input: {
    company: string;
    role: string;
    applied_date: string;
    reply: string;
  }) => Promise<boolean>;
  onUpdateReply: (id: string, reply: string) => Promise<void>;
}

const REPLY_OPTIONS: ApplicationReply[] = [
  'Waiting',
  'Screen / OA',
  'Interview',
  'Offer',
  'Rejected',
];

export function JobTrackSection({
  unlocked,
  applications,
  loading,
  needsMigration,
  onAddApplication,
  onUpdateReply,
}: JobTrackSectionProps) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [appliedDate, setAppliedDate] = useState(() => getTodayLocalDateStr());
  const [reply, setReply] = useState<string>('Waiting');

  if (!unlocked) {
    return (
      <section
        aria-label="Job track locked"
        className="rounded-[24px] p-6 sm:p-8 bg-[var(--gray)] border border-[var(--line)] text-center space-y-3"
      >
        <div className="w-11 h-11 rounded-full bg-[var(--bg)] border border-[var(--line)] mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5 text-[var(--mut)]" aria-hidden="true" />
        </div>
        <h2 className="font-semibold text-xl">Job Track Locked</h2>
        <p className="text-sm text-[var(--mut)] max-w-md mx-auto">
          Pass Phase 7 Exit Test (<b>PROJECT 2</b> — public CI/CD repo blocking a planted
          vulnerability) to unlock applications tracking alongside Phases 8–9.
        </p>
      </section>
    );
  }

  const thisWeekCount = countThisWeekApplications(applications);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) return;
    const ok = await onAddApplication({
      company,
      role,
      applied_date: appliedDate,
      reply,
    });
    if (ok) {
      setCompany('');
      setRole('');
      setReply('Waiting');
    }
  };

  return (
    <section aria-label="Job applications tracker" className="space-y-4">
      <div className="rounded-[24px] p-5 sm:p-6 bg-[#0b0d12] text-white border border-white/15 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#d6ff4d] text-[#0b0d12] flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="mono-label text-white/70 block">Job Track · Active Beside Phases 8–9</span>
            <h2 className="font-semibold text-xl">Applications Log</h2>
          </div>
        </div>

        <div className="rounded-full bg-white/10 border border-white/15 px-4 py-2 mono-label text-xs">
          This week:{' '}
          <b className="text-[#d6ff4d] tabular-nums">
            {thisWeekCount} / {JOB_WEEKLY_TARGET}
          </b>
        </div>
      </div>

      {/* Add Application Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)] grid grid-cols-1 sm:grid-cols-12 gap-2.5"
      >
        <input
          type="text"
          required
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Company"
          aria-label="Company"
          className="sm:col-span-3 px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
        />
        <input
          type="text"
          required
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="Role (e.g. Junior Cloud Engineer)"
          aria-label="Role"
          className="sm:col-span-4 px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
        />
        <input
          type="date"
          value={appliedDate}
          onChange={(e) => setAppliedDate(e.target.value)}
          aria-label="Applied date"
          className="sm:col-span-2 px-3 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm font-mono"
        />
        <select
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          aria-label="Reply status"
          className="sm:col-span-2 px-3 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm"
        >
          {REPLY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="sm:col-span-1 py-2.5 px-4 rounded-2xl bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center justify-center gap-1 hover:brightness-95"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span className="sm:hidden">Log</span>
        </button>
      </form>

      {/* Applications List */}
      <div className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)] space-y-2.5">
        {loading ? (
          <p className="text-xs text-[var(--mut)] py-4 text-center">Loading applications…</p>
        ) : applications.length === 0 ? (
          <p className="text-xs text-[var(--mut)] py-4 text-center">
            No applications logged yet. Target {JOB_WEEKLY_TARGET} tailored applications per week.
          </p>
        ) : (
          applications.map((app) => (
            <div
              key={app.id}
              className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">
                  {app.company} · <span className="text-[var(--mut)] font-normal">{app.role}</span>
                </p>
                <span className="mono-label text-[10px] text-[var(--mut)]">{app.applied_date}</span>
              </div>

              <select
                aria-label={`Reply status for ${app.company}`}
                value={REPLY_OPTIONS.includes(app.reply as ApplicationReply) ? app.reply : 'Waiting'}
                onChange={(e) => void onUpdateReply(app.id, e.target.value)}
                className="px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--gray)] mono-label text-[11px] self-start sm:self-center"
              >
                {REPLY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          ))
        )}

        {needsMigration && (
          <p className="text-[11px] text-[var(--mut)] pt-1">
            Run <code className="font-mono">supabase/migrations/20270102_roadmap_proof.sql</code> in
            Supabase to sync applications across devices.
          </p>
        )}
      </div>
    </section>
  );
}
