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
  reasoningEffort?: 'none' | 'minimal' | 'low' | 'medium';
  extraHeaders?: Record<string, string>;
}

export const DAILY_CHAT_CAP = 40;
export const MAX_COMPLETION_TOKENS = 2048;
export const BRIEFING_MAX_TOKENS = 1600;

export const AI_PROVIDERS: AIProviderConfig[] = [
  {
    id: 'gemini-35-flash-lite',
    name: 'Google Gemini 3.5 Flash-Lite (Primary)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash-lite',
    secretName: 'GEMINI_API_KEY',
    dailyLimit: 30,
    isPrimary: true,
    reasoningEffort: 'minimal',
  },
  {
    id: 'gemini-36-flash',
    name: 'Google Gemini 3.6 Flash (Backup)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.6-flash',
    secretName: 'GEMINI_API_KEY',
    dailyLimit: 40,
    isPrimary: false,
    reasoningEffort: 'minimal',
  },
  {
    id: 'groq-oss-120b',
    name: 'Groq GPT-OSS 120B (Backup)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
    secretName: 'GROQ_API_KEY',
    dailyLimit: 40,
    isPrimary: false,
    reasoningEffort: 'low',
  },
  {
    id: 'groq-oss-20b',
    name: 'Groq GPT-OSS 20B (Backup)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-20b',
    secretName: 'GROQ_API_KEY',
    dailyLimit: 40,
    isPrimary: false,
    reasoningEffort: 'low',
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
      'HTTP-Referer': 'https://cloudpath.workers.dev',
      'X-Title': 'Cloudpath',
    },
  },
];
