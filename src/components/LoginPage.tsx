import { useState, type FormEvent } from 'react';
import { Lock, ArrowUpRight, AlertCircle } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

interface Props {
  onSignIn: (email: string, password: string) => Promise<boolean>;
  submitting: boolean;
  error: string | null;
}

export function LoginPage({ onSignIn, submitting, error }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSignIn(email, password);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] text-[var(--ink)]">
      <div className="w-full max-w-md space-y-4">
        <div className="hero-sky rounded-[28px] p-7 text-white text-center shadow-2xl">
          <div className="inline-flex items-center gap-2.5 font-semibold text-xl tracking-tight mb-4">
            <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true">
              <path d="M2 20 11 3l4 7-5 10zM13 20l5-9 6 9z" fill="#fff" />
            </svg>
            Cloudpath
          </div>
          <h1 className="text-3xl sm:text-4xl font-medium tracking-[-0.04em] leading-tight">
            Private cloud career <span className="text-[#cfe6ff]">system.</span>
          </h1>
          <p className="mt-2 text-sm text-[#e6f2ff]">
            Single-user workspace. Sign in with your Supabase credentials.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[24px] p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4"
        >
          <div className="flex items-center gap-2 text-[var(--mut)]">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span className="mono-label">Owner Sign In</span>
          </div>

          {!isSupabaseConfigured && (
            <div className="rounded-2xl p-3 bg-amber-500/15 border border-amber-500/40 text-xs flex gap-2 items-start">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <span>
                Configure <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>{' '}
                in <code>.env</code> before signing in.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl p-3 bg-red-500/15 border border-red-500/40 text-sm text-red-600 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="mono-label block mb-1.5 text-[var(--mut)]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mono-label block mb-1.5 text-[var(--mut)]">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-5 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label font-semibold flex items-center justify-center gap-2 hover:brightness-95 disabled:opacity-60 transition"
          >
            {submitting ? 'Signing in…' : 'Enter Cloudpath'}
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
