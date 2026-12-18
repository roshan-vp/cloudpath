import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDaysStr, formatLocalDate, getWeekStartStr } from '../lib/dates';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_BOT_PROFILE,
  DEFAULT_CHECKLIST_ITEMS,
  DEFAULT_XP_CONFIG,
  normalizeBotProfile,
  normalizeXpConfig,
} from '../lib/xpConfig';
import type { BotProfile, ToastItem, UserSettings, XpConfig } from '../types';

type ShowToastFn = (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string;

const DEFAULT_SETTINGS: UserSettings = {
  xp_config: DEFAULT_XP_CONFIG,
  bot_profile: DEFAULT_BOT_PROFILE,
  daily_checklist_items: DEFAULT_CHECKLIST_ITEMS,
  include_private_in_exports: false,
  streak_shields_used: [],
  whatsapp_alerts_enabled: false,
  whatsapp_phone: '',
  whatsapp_apikey: '',
};

export function useUserSettings(userId: string | undefined, showToast: ShowToastFn) {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState<boolean>(true);
  const [schemaReady, setSchemaReady] = useState<boolean>(true);

  const loadSettings = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        if (error.code === '42P01' || error.message.includes('user_settings')) {
          setSchemaReady(false);
        }
        setLoading(false);
        return;
      }

      setSchemaReady(true);
      if (data) {
        const rawChecklist = Array.isArray(data.daily_checklist_items)
          ? (data.daily_checklist_items as unknown[])
              .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
              .map((v) => v.trim())
          : [];

        setSettings({
          user_id: data.user_id as string,
          xp_config: normalizeXpConfig(data.xp_config as Partial<XpConfig>),
          bot_profile: normalizeBotProfile(data.bot_profile as Partial<BotProfile>),
          daily_checklist_items:
            rawChecklist.length > 0 ? rawChecklist : DEFAULT_CHECKLIST_ITEMS,
          include_private_in_exports: Boolean(data.include_private_in_exports),
          streak_shields_used: Array.isArray(data.streak_shields_used)
            ? (data.streak_shields_used as string[])
            : [],
          whatsapp_alerts_enabled: Boolean(data.whatsapp_alerts_enabled),
          whatsapp_phone: typeof data.whatsapp_phone === 'string' ? data.whatsapp_phone : '',
          whatsapp_apikey: typeof data.whatsapp_apikey === 'string' ? data.whatsapp_apikey : '',
          updated_at: data.updated_at as string | undefined,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const saveSettings = useCallback(
    async (patch: Partial<Omit<UserSettings, 'user_id' | 'updated_at'>>): Promise<boolean> => {
      if (!userId) return false;
      const next: UserSettings = {
        ...settings,
        ...patch,
        xp_config: patch.xp_config ? normalizeXpConfig(patch.xp_config) : settings.xp_config,
        bot_profile: patch.bot_profile
          ? normalizeBotProfile(patch.bot_profile)
          : settings.bot_profile,
        daily_checklist_items:
          patch.daily_checklist_items && patch.daily_checklist_items.length > 0
            ? patch.daily_checklist_items.map((s) => s.trim()).filter(Boolean)
            : settings.daily_checklist_items,
      };

      const prev = settings;
      setSettings(next);

      const basePayload = {
        user_id: userId,
        xp_config: next.xp_config,
        bot_profile: next.bot_profile,
        daily_checklist_items: next.daily_checklist_items,
        include_private_in_exports: next.include_private_in_exports,
        streak_shields_used: next.streak_shields_used,
        updated_at: new Date().toISOString(),
      };

      let { error } = await supabase.from('user_settings').upsert(
        {
          ...basePayload,
          whatsapp_alerts_enabled: next.whatsapp_alerts_enabled,
          whatsapp_phone: next.whatsapp_phone.trim(),
          whatsapp_apikey: next.whatsapp_apikey.trim(),
        },
        { onConflict: 'user_id' },
      );

      if (
        error &&
        (error.code === '42703' ||
          error.code === 'PGRST204' ||
          error.message.includes('whatsapp_'))
      ) {
        const retry = await supabase
          .from('user_settings')
          .upsert(basePayload, { onConflict: 'user_id' });
        error = retry.error;
        if (!error) {
          showToast({
            message:
              'Profile saved, but run the WhatsApp SQL migration in Supabase to store phone & CallMeBot key.',
            variant: 'info',
          });
          return true;
        }
      }

      if (error) {
        setSettings(prev);
        showToast({ message: `Could not save settings: ${error.message}`, variant: 'error' });
        return false;
      }

      showToast({ message: 'Settings saved', variant: 'success' });
      return true;
    },
    [userId, settings, showToast],
  );

  const activateWeeklyShield = useCallback(
    async (missedDateStr: string): Promise<boolean> => {
      if (!userId) return false;
      const todayStr = formatLocalDate();
      const weekStart = getWeekStartStr(new Date(`${todayStr}T00:00:00`));
      const weekEnd = addDaysStr(weekStart, 6);
      const alreadyThisWeek = settings.streak_shields_used.some(
        (d) => d >= weekStart && d <= weekEnd,
      );
      if (alreadyThisWeek) {
        showToast({
          message: 'Weekly streak shield already used this week (resets Monday).',
          variant: 'info',
        });
        return false;
      }
      if (settings.streak_shields_used.includes(missedDateStr)) return false;

      const updated = [...settings.streak_shields_used, missedDateStr];
      const ok = await saveSettings({ streak_shields_used: updated });
      if (ok) {
        showToast({
          message: `Streak shield applied for ${missedDateStr}. Streak protected!`,
          variant: 'success',
        });
      }
      return ok;
    },
    [userId, settings.streak_shields_used, saveSettings, showToast],
  );

  const checklistItems = useMemo(
    () =>
      settings.daily_checklist_items.length > 0
        ? settings.daily_checklist_items
        : DEFAULT_CHECKLIST_ITEMS,
    [settings.daily_checklist_items],
  );

  return {
    loading,
    schemaReady,
    settings,
    xpConfig: settings.xp_config,
    botProfile: settings.bot_profile,
    checklistItems,
    includePrivateInExports: settings.include_private_in_exports,
    streakShieldsUsed: settings.streak_shields_used,
    saveSettings,
    activateWeeklyShield,
    reloadSettings: loadSettings,
  };
}
