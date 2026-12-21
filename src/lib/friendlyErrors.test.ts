import { describe, expect, it } from 'vitest';
import { formatFriendlyAiError, formatFriendlyFallbackNote } from './friendlyErrors';

describe('friendlyErrors', () => {
  it('turns verbose multi-provider JSON dumps into calm single-sentence messages', () => {
    const raw =
      'AI Coach unavailable: Google Gemini 3.5 Flash-Lite (Primary) returned 503: [{ "error": { "code": 503, "message": "This model is currently experiencing high demand." } }] | Groq GPT-OSS 120B (Backup) error 401: {"error":{"message":"Invalid API Key"}}';

    const msg = formatFriendlyAiError(raw);
    expect(msg).not.toContain('{');
    expect(msg).not.toContain('[');
    expect(msg.toLowerCase()).toContain('high demand');
  });

  it('handles rate limits, missing keys, network failures, and cut-off outputs cleanly', () => {
    expect(formatFriendlyAiError('429 Too Many Requests')).toContain('rate limit');
    expect(formatFriendlyAiError('Groq error 401: {"error":{"message":"Invalid API Key"}}')).toContain(
      'key',
    );
    expect(formatFriendlyAiError('Failed to send a request to the Edge Function')).toContain(
      'internet connection',
    );
    expect(formatFriendlyAiError('OpenRouter returned empty briefing content (finish_reason=length)')).toContain(
      'cut short',
    );
  });

  it('summarizes backup fallback reasons cleanly', () => {
    expect(formatFriendlyFallbackNote('Gemini returned 503 high demand')).toContain('backup model');
    expect(formatFriendlyFallbackNote(null)).toBeNull();
  });
});
