import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-supabase-anon-key'),
);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);

/** Extract the JSON/text error detail from a Supabase Edge Function invocation error. */
export async function getEdgeFunctionErrorMessage(
  error: unknown,
  fallback = 'Edge Function request failed.',
): Promise<string> {
  if (!error || typeof error !== 'object') return fallback;
  const errObj = error as { message?: string; context?: unknown };
  const ctx = errObj.context;

  if (ctx && typeof ctx === 'object') {
    const res = ctx as Response;
    try {
      if (typeof res.clone === 'function') {
        const body = (await res.clone().json().catch(() => null)) as {
          error?: string;
          message?: string;
        } | null;
        if (body?.error) return body.error;
        if (body?.message) return body.message;
        const text = await res.clone().text().catch(() => '');
        if (text.trim()) return text.trim();
      } else if (typeof res.json === 'function') {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          message?: string;
        } | null;
        if (body?.error) return body.error;
        if (body?.message) return body.message;
      }
    } catch {
      // fall through to errObj.message
    }
  }

  return errObj.message || fallback;
}
