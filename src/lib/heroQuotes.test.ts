import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchMultiTopicOnlineQuotes,
  HERO_QUOTE_TOPICS,
  OFFLINE_FALLBACK_QUOTES,
} from './heroQuotes';

describe('heroQuotes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches and interleaves live multi-topic online quotes across all categories', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('dummyjson.com')) {
        return new Response(
          JSON.stringify([
            {
              quote: 'Time is the currency of real wealth and calm health.',
              author: 'Seneca',
            },
          ]),
          { status: 200 },
        );
      }
      const match = url.match(/tag=([^&]+)/);
      const tag = match?.[1] ?? 'philosophy';
      return new Response(
        JSON.stringify({
          quotes: [
            {
              text: `Meaningful insight about ${tag} that builds steady clarity over years.`,
              author: `Author ${tag}`,
            },
            {
              text: 'Too short',
              author: 'Ignored',
            },
          ],
        }),
        { status: 200 },
      );
    });

    const quotes = await fetchMultiTopicOnlineQuotes();
    expect(fetchMock).toHaveBeenCalledTimes(HERO_QUOTE_TOPICS.length + 1);
    expect(quotes.every((q) => q.source === 'online')).toBe(true);
    const topics = new Set(quotes.map((q) => q.topic));
    expect(topics.has('Philosophy')).toBe(true);
    expect(topics.has('Money')).toBe(true);
    expect(topics.has('Wealth')).toBe(true);
    expect(topics.has('Health')).toBe(true);
    expect(topics.has('Relationships')).toBe(true);
    expect(topics.has('Psychology')).toBe(true);
  });

  it('falls back gracefully if online endpoints fail', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network offline'));
    const quotes = await fetchMultiTopicOnlineQuotes();
    expect(quotes).toEqual(OFFLINE_FALLBACK_QUOTES);
  });
});
