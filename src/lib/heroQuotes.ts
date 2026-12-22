export type HeroQuoteTopic =
  | 'Philosophy'
  | 'Money'
  | 'Wealth'
  | 'Health'
  | 'Relationships'
  | 'Psychology';

export interface HeroQuote {
  text: string;
  author: string;
  topic: HeroQuoteTopic;
  source: 'online' | 'fallback';
}

export const HERO_QUOTE_TOPICS: Array<{ tag: string; label: HeroQuoteTopic; maxPages: number }> = [
  { tag: 'philosophy', label: 'Philosophy', maxPages: 80 },
  { tag: 'money', label: 'Money', maxPages: 60 },
  { tag: 'wealth', label: 'Wealth', maxPages: 50 },
  { tag: 'health', label: 'Health', maxPages: 60 },
  { tag: 'relationships', label: 'Relationships', maxPages: 60 },
  { tag: 'psychology', label: 'Psychology', maxPages: 45 },
];

export const OFFLINE_FALLBACK_QUOTES: HeroQuote[] = [
  {
    topic: 'Philosophy',
    text: 'If you are distressed by anything external, the pain is not due to the thing itself, but to your estimate of it.',
    author: 'Marcus Aurelius',
    source: 'fallback',
  },
  {
    topic: 'Money',
    text: 'Doing well with money has a little to do with how smart you are and a lot to do with how you behave.',
    author: 'Morgan Housel',
    source: 'fallback',
  },
  {
    topic: 'Health',
    text: 'A fit body, a calm mind, a house full of love. These things cannot be bought—they must be earned.',
    author: 'Naval Ravikant',
    source: 'fallback',
  },
  {
    topic: 'Psychology',
    text: 'Until you make the unconscious conscious, it will direct your life and you will call it fate.',
    author: 'Carl Jung',
    source: 'fallback',
  },
];

function cleanQuoteText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').replace(/^["“]+|["”]+$/g, '');
}

function isReadableQuote(text: string): boolean {
  if (text.length < 24 || text.length > 205) return false;
  // Filter rare OCR/scraped runs without spaces
  const tokens = text.split(' ');
  if (tokens.length < 5) return false;
  if (tokens.some((t) => t.length > 26 && !t.includes('-'))) return false;
  return true;
}

function inferTopicFromText(text: string): HeroQuoteTopic {
  const lower = text.toLowerCase();
  if (/(money|rich|finance|spend|debt|earn|income)/.test(lower)) return 'Money';
  if (/(wealth|freedom|time|value|asset|fortune)/.test(lower)) return 'Wealth';
  if (/(body|health|sleep|exercise|breath|strong|energy)/.test(lower)) return 'Health';
  if (/(love|friend|heart|people|family|kind|trust|relationship)/.test(lower)) {
    return 'Relationships';
  }
  if (/(fear|habit|ego|conscious|emotion|mind|think|thought)/.test(lower)) return 'Psychology';
  return 'Philosophy';
}

function interleaveByTopic(buckets: HeroQuote[][]): HeroQuote[] {
  const out: HeroQuote[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      const q = bucket[i];
      if (!q) continue;
      const key = q.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(q);
    }
  }
  return out;
}

async function fetchQuotesHubTopic(
  tag: string,
  label: HeroQuoteTopic,
  maxPages: number,
  signal: AbortSignal,
): Promise<HeroQuote[]> {
  const page = Math.floor(Math.random() * maxPages) + 1;
  const url = `https://thequoteshub.com/api/quotes?tag=${encodeURIComponent(tag)}&page=${page}&page_size=6`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    quotes?: Array<{ text?: string; author?: string }>;
  };
  const rows = Array.isArray(data.quotes) ? data.quotes : [];
  return rows
    .map((r) => ({
      text: cleanQuoteText(typeof r.text === 'string' ? r.text : ''),
      author: (r.author || 'Thinker').trim(),
      topic: label,
      source: 'online' as const,
    }))
    .filter((q) => isReadableQuote(q.text));
}

async function fetchDummyJsonBatch(signal: AbortSignal): Promise<HeroQuote[]> {
  const res = await fetch('https://dummyjson.com/quotes/random/10', { signal });
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{ quote?: string; author?: string }>;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const text = cleanQuoteText(typeof r.quote === 'string' ? r.quote : '');
      return {
        text,
        author: (r.author || 'Thinker').trim(),
        topic: inferTopicFromText(text),
        source: 'online' as const,
      };
    })
    .filter((q) => isReadableQuote(q.text));
}

/**
 * Fetches live multi-topic quotes directly from free CORS-enabled APIs
 * (TheQuotesHub across Philosophy, Money, Wealth, Health, Relationships, Psychology + DummyJSON random batch).
 * Falls back gracefully only if the browser is offline or all endpoints time out.
 */
export async function fetchMultiTopicOnlineQuotes(): Promise<HeroQuote[]> {
  if (typeof fetch === 'undefined') return OFFLINE_FALLBACK_QUOTES;
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 5000);

  try {
    const topicPromises = HERO_QUOTE_TOPICS.map((t) =>
      fetchQuotesHubTopic(t.tag, t.label, t.maxPages, controller.signal).catch(() => []),
    );
    const dummyPromise = fetchDummyJsonBatch(controller.signal).catch(() => []);

    const results = await Promise.all([...topicPromises, dummyPromise]);
    const combined = interleaveByTopic(results);
    return combined.length > 0 ? combined : OFFLINE_FALLBACK_QUOTES;
  } catch {
    return OFFLINE_FALLBACK_QUOTES;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
