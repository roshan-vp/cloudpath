// Single configuration file for free-tier OpenAI-compatible AI providers.
// API keys live ONLY in Supabase Edge Function secrets (never in frontend or repo).

export interface AIProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  secretName: string;
  dailyLimit: number;
  isPrimary: boolean;
  extraHeaders?: Record<string, string>;
}

export const DAILY_CHAT_CAP = 40;
export const MAX_COMPLETION_TOKENS = 600;
export const BRIEFING_MAX_TOKENS = 420;

export const AI_PROVIDERS: AIProviderConfig[] = [
  {
    id: 'gemini-flash',
    name: 'Google Gemini (Primary)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    secretName: 'GEMINI_API_KEY',
    dailyLimit: 20,
    isPrimary: true,
  },
  {
    id: 'gemini-flash-lite',
    name: 'Google Gemini Flash-Lite (Backup)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash-lite',
    secretName: 'GEMINI_API_KEY',
    dailyLimit: 40,
    isPrimary: false,
  },
  {
    id: 'groq-oss',
    name: 'Groq Free Tier (Backup)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
    secretName: 'GROQ_API_KEY',
    dailyLimit: 40,
    isPrimary: false,
  },
  {
    id: 'openrouter-free',
    name: 'OpenRouter Free Router (Backup)',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openrouter/free',
    secretName: 'OPENROUTER_API_KEY',
    dailyLimit: 40,
    isPrimary: false,
    extraHeaders: {
      'X-Title': 'Cloudpath',
    },
  },
];
