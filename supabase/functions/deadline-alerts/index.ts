import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type DeadlineAlertStage = '24h' | '1h' | 'due';

interface DeadlineRow {
  id: string;
  user_id: string;
  title: string;
  target_at: string;
  category: string;
  whatsapp_notified_stages?: string[] | null;
}

interface UserWhatsAppRow {
  user_id: string;
  whatsapp_alerts_enabled: boolean;
  whatsapp_phone: string;
  whatsapp_apikey: string;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DUE_GRACE_MS = 6 * HOUR_MS;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[^\d+]/g, '').trim();
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function isValidWhatsAppConfig(phone: string, apikey: string): boolean {
  return /^\+\d{8,15}$/.test(normalizePhone(phone)) && apikey.trim().length >= 4;
}

function computePendingStages(dl: DeadlineRow, nowMs: number): DeadlineAlertStage[] {
  const targetMs = new Date(dl.target_at).getTime();
  if (Number.isNaN(targetMs)) return [];
  const sent = new Set(dl.whatsapp_notified_stages ?? []);
  const diffMs = targetMs - nowMs;

  if (diffMs <= 0) {
    return diffMs >= -DUE_GRACE_MS && !sent.has('due') ? ['due'] : [];
  }
  if (diffMs <= HOUR_MS) {
    return sent.has('1h') ? [] : ['1h'];
  }
  if (diffMs <= DAY_MS) {
    return sent.has('24h') ? [] : ['24h'];
  }
  return [];
}

function formatTargetIst(targetIso: string): string {
  const d = new Date(targetIso);
  if (Number.isNaN(d.getTime())) return targetIso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

function formatMessage(dl: DeadlineRow, stage: DeadlineAlertStage, nowMs: number): string {
  const whenIst = formatTargetIst(dl.target_at);
  const diffMs = Math.max(0, new Date(dl.target_at).getTime() - nowMs);
  const minsLeft = Math.max(1, Math.round(diffMs / 60000));
  const hoursLeft = Math.max(1, Math.round(diffMs / HOUR_MS));
  const prefix =
    stage === 'due'
      ? '[Cloudpath] Deadline reached'
      : stage === '1h'
        ? `[Cloudpath] ${minsLeft}m left`
        : `[Cloudpath] ~${hoursLeft}h left`;
  const cat = dl.category?.trim() ? `[${dl.category.trim()}] ` : '';
  return `${prefix}: ${cat}${dl.title} (Target: ${whenIst} IST)`;
}

async function sendCallMeBotWhatsApp(
  phoneRaw: string,
  apikeyRaw: string,
  text: string,
): Promise<{ ok: boolean; detail: string }> {
  const phone = normalizePhone(phoneRaw);
  const apikey = apikeyRaw.trim();
  if (!isValidWhatsAppConfig(phone, apikey)) {
    return {
      ok: false,
      detail: 'Invalid WhatsApp phone (use country code like +9198XXXXXXXX) or CallMeBot API key.',
    };
  }

  const url =
    `https://api.callmebot.com/whatsapp.php` +
    `?phone=${encodeURIComponent(phone)}` +
    `&text=${encodeURIComponent(text)}` +
    `&apikey=${encodeURIComponent(apikey)}`;

  const res = await fetch(url, { method: 'GET' });
  const bodyText = (await res.text().catch(() => '')).slice(0, 400);
  const lower = bodyText.toLowerCase();

  if (
    !res.ok ||
    lower.includes('apikey is invalid') ||
    lower.includes('invalid apikey') ||
    lower.includes('error:') ||
    lower.includes('phone number is not')
  ) {
    return { ok: false, detail: bodyText || `CallMeBot returned HTTP ${res.status}` };
  }

  return { ok: true, detail: bodyText || 'Sent' };
}

async function processUserDeadlines(
  supabase: SupabaseClient,
  userId: string,
  phone: string,
  apikey: string,
  nowMs: number,
) {
  const { data: rows, error } = await supabase
    .from('deadlines')
    .select('id, user_id, title, target_at, category, whatsapp_notified_stages')
    .eq('user_id', userId)
    .order('target_at', { ascending: true });

  if (error) {
    return { sent: 0, errors: [error.message] };
  }

  let sentCount = 0;
  const errors: string[] = [];

  for (const dl of (rows ?? []) as DeadlineRow[]) {
    const pending = computePendingStages(dl, nowMs);
    if (pending.length === 0) continue;

    const stage = pending[0];
    const msg = formatMessage(dl, stage, nowMs);
    const delivery = await sendCallMeBotWhatsApp(phone, apikey, msg);

    if (!delivery.ok) {
      errors.push(`${dl.title}: ${delivery.detail}`);
      continue;
    }

    const updatedStages = Array.from(new Set([...(dl.whatsapp_notified_stages ?? []), stage]));
    const { error: updateErr } = await supabase
      .from('deadlines')
      .update({ whatsapp_notified_stages: updatedStages })
      .eq('id', dl.id)
      .eq('user_id', userId);

    if (updateErr) {
      errors.push(`${dl.title} update failed: ${updateErr.message}`);
    } else {
      sentCount++;
    }
  }

  return { sent: sentCount, errors };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const cronSecret = Deno.env.get('CRON_SECRET');

  if (!supabaseUrl || !anonKey) {
    return jsonResponse({ error: 'Supabase environment variables are missing.' }, 500);
  }

  const reqCronSecret = req.headers.get('x-cron-secret');
  const isCron = Boolean(cronSecret && reqCronSecret && reqCronSecret === cronSecret);

  if (isCron) {
    if (!serviceRoleKey) {
      return jsonResponse({ error: 'SUPABASE_SERVICE_ROLE_KEY is required for cron mode.' }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const nowMs = Date.now();

    const { data: users, error } = await admin
      .from('user_settings')
      .select('user_id, whatsapp_alerts_enabled, whatsapp_phone, whatsapp_apikey')
      .eq('whatsapp_alerts_enabled', true);

    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }

    let totalSent = 0;
    const allErrors: string[] = [];

    for (const u of (users ?? []) as UserWhatsAppRow[]) {
      if (!isValidWhatsAppConfig(u.whatsapp_phone, u.whatsapp_apikey)) continue;
      const result = await processUserDeadlines(
        admin,
        u.user_id,
        u.whatsapp_phone,
        u.whatsapp_apikey,
        nowMs,
      );
      totalSent += result.sent;
      allErrors.push(...result.errors);
    }

    return jsonResponse({
      mode: 'cron',
      checkedUsers: (users ?? []).length,
      sent: totalSent,
      errors: allErrors,
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const payload = (await req.json().catch(() => ({}))) as {
    action?: 'test' | 'check_now';
    phone?: string;
    apikey?: string;
  };

  const action = payload.action ?? 'check_now';

  let phone = typeof payload.phone === 'string' ? payload.phone : '';
  let apikey = typeof payload.apikey === 'string' ? payload.apikey : '';

  if (!phone || !apikey) {
    const { data: settingsRow } = await userClient
      .from('user_settings')
      .select('whatsapp_phone, whatsapp_apikey, whatsapp_alerts_enabled')
      .eq('user_id', user.id)
      .maybeSingle();

    if (settingsRow) {
      phone = phone || String(settingsRow.whatsapp_phone ?? '');
      apikey = apikey || String(settingsRow.whatsapp_apikey ?? '');
    }
  }

  if (action === 'test') {
    const testMsg =
      '[Cloudpath] WhatsApp connected! Deadlines will alert you 24h before, 1h before, and when reached.';
    const res = await sendCallMeBotWhatsApp(phone, apikey, testMsg);
    if (!res.ok) {
      return jsonResponse({ error: res.detail }, 400);
    }
    return jsonResponse({ ok: true, detail: res.detail });
  }

  if (!isValidWhatsAppConfig(phone, apikey)) {
    return jsonResponse(
      { error: 'Add your WhatsApp phone (+countrycode) and CallMeBot API key first.' },
      400,
    );
  }

  const result = await processUserDeadlines(userClient, user.id, phone, apikey, Date.now());
  return jsonResponse({
    mode: 'user',
    sent: result.sent,
    errors: result.errors,
  });
});
