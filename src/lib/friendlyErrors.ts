/**
 * Converts verbose/JSON upstream AI & Edge Function errors into calm, human-friendly text.
 */
export function formatFriendlyAiError(raw: unknown): string {
  const text =
    typeof raw === 'string'
      ? raw.trim()
      : raw instanceof Error
        ? raw.message.trim()
        : '';

  if (!text) {
    return 'AI service is temporarily unavailable. Please try again in a moment.';
  }

  const lower = text.toLowerCase();

  if (
    lower.includes('daily coach cap reached') ||
    lower.includes('daily limit reached')
  ) {
    return 'You reached today’s daily AI message limit. It resets tomorrow.';
  }

  if (lower.includes('missing edge function secret')) {
    return 'AI API key is not configured yet in Supabase Edge Function secrets.';
  }

  const hasOverload =
    lower.includes('503') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily unavailable');
  const hasRateLimit =
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('daily quota reached');
  const hasInvalidKey =
    lower.includes('invalid api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('error 401');
  const hasCutShort =
    lower.includes('finish_reason=length') ||
    lower.includes('empty briefing content');
  const hasNetwork =
    lower.includes('failed to send a request to the edge function') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror');
  const hasAuth =
    lower.includes('unauthorized') ||
    lower.includes('missing authorization header') ||
    lower.includes('jwt');

  if (hasNetwork) {
    return 'Couldn’t reach Cloudpath AI right now. Check your internet connection and try again.';
  }

  if (hasAuth && !hasInvalidKey) {
    return 'Your session expired. Sign out and sign back in to continue.';
  }

  if (hasOverload) {
    return 'AI servers are busy right now due to high demand. Wait a moment and try again.';
  }

  if (hasRateLimit) {
    return 'Free-tier AI rate limit reached for now. Wait ~30 seconds and try again.';
  }

  if (hasInvalidKey) {
    return 'An AI provider key is missing or invalid in Supabase Secrets.';
  }

  if (hasCutShort) {
    return 'The AI response got cut short before finishing. Please try again.';
  }

  // Strip raw JSON payloads if an unfamiliar upstream message slipped through
  const stripped = text
    .replace(/:\s*[\[{][\s\S]*$/m, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped || stripped.toLowerCase() === 'ai coach unavailable') {
    return 'AI service is temporarily unavailable. Please try again shortly.';
  }

  return stripped.length > 160 ? `${stripped.slice(0, 157).trim()}…` : stripped;
}

export function formatFriendlyFallbackNote(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const lower = raw.toLowerCase();
  if (lower.includes('503') || lower.includes('high demand') || lower.includes('overloaded')) {
    return 'Primary model was busy, so a backup model answered.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return 'Primary model hit its free limit, so a backup model answered.';
  }
  return 'Switched automatically to a backup model.';
}
