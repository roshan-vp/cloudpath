import { useEffect, useState } from 'react';
import {
  BellRing,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { getEdgeFunctionErrorMessage, supabase } from '../lib/supabase';
import { isValidWhatsAppConfig, normalizeCallMeBotPhone } from '../lib/whatsappAlerts';
import {
  DEFAULT_BOT_PROFILE,
  DEFAULT_CHECKLIST_ITEMS,
  DEFAULT_XP_CONFIG,
} from '../lib/xpConfig';
import type { BotProfile, CoachMode, UserSettings, XpConfig } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  userEmail: string | undefined;
  settings: UserSettings;
  getBotContextPreview: (mode: CoachMode) => unknown;
  onSaveSettings: (
    patch: Partial<Omit<UserSettings, 'user_id' | 'updated_at'>>,
  ) => Promise<boolean>;
  onExportJson: () => void;
  onExportTasksCsv: () => void;
}

type SettingsTab = 'profile' | 'checklist' | 'xp' | 'whatsapp' | 'backup';

export function SettingsModal({
  open,
  onClose,
  userEmail,
  settings,
  getBotContextPreview,
  onSaveSettings,
  onExportJson,
  onExportTasksCsv,
}: Props) {
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [profile, setProfile] = useState<BotProfile>(settings.bot_profile);
  const [checklist, setChecklist] = useState<string[]>(settings.daily_checklist_items);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [xpCfg, setXpCfg] = useState<XpConfig>(settings.xp_config);
  const [includePrivate, setIncludePrivate] = useState<boolean>(
    settings.include_private_in_exports,
  );
  const [whatsappEnabled, setWhatsappEnabled] = useState<boolean>(
    Boolean(settings.whatsapp_alerts_enabled),
  );
  const [whatsappPhone, setWhatsappPhone] = useState<string>(settings.whatsapp_phone ?? '');
  const [whatsappApikey, setWhatsappApikey] = useState<string>(settings.whatsapp_apikey ?? '');
  const [showApikey, setShowApikey] = useState(false);
  const [waBusy, setWaBusy] = useState<'idle' | 'test' | 'check'>('idle');
  const [waStatus, setWaStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [showBotPreview, setShowBotPreview] = useState(false);
  const [previewMode, setPreviewMode] = useState<CoachMode>('coach');

  useEffect(() => {
    if (!open) return;
    setProfile(settings.bot_profile);
    setChecklist(
      settings.daily_checklist_items.length > 0
        ? settings.daily_checklist_items
        : DEFAULT_CHECKLIST_ITEMS,
    );
    setXpCfg(settings.xp_config);
    setIncludePrivate(settings.include_private_in_exports);
    setWhatsappEnabled(Boolean(settings.whatsapp_alerts_enabled));
    setWhatsappPhone(settings.whatsapp_phone ?? '');
    setWhatsappApikey(settings.whatsapp_apikey ?? '');
    setWaStatus(null);
  }, [open, settings]);

  if (!open) return null;

  const handleSaveAll = async () => {
    setSaving(true);
    await onSaveSettings({
      bot_profile: profile,
      daily_checklist_items: checklist.map((s) => s.trim()).filter(Boolean),
      xp_config: xpCfg,
      include_private_in_exports: includePrivate,
      whatsapp_alerts_enabled: whatsappEnabled,
      whatsapp_phone: whatsappPhone.trim() ? normalizeCallMeBotPhone(whatsappPhone) : '',
      whatsapp_apikey: whatsappApikey.trim(),
    });
    setSaving(false);
  };

  const handleInvokeWhatsApp = async (action: 'test' | 'check_now') => {
    const phone = normalizeCallMeBotPhone(whatsappPhone);
    const apikey = whatsappApikey.trim();
    if (!isValidWhatsAppConfig(phone, apikey)) {
      setWaStatus({
        kind: 'err',
        text: 'Enter your WhatsApp number with country code (e.g. +9198XXXXXXXX) and CallMeBot API key first.',
      });
      return;
    }

    setWaBusy(action === 'test' ? 'test' : 'check');
    setWaStatus(null);
    try {
      const { data, error } = await supabase.functions.invoke('deadline-alerts', {
        body: { action, phone, apikey },
      });
      if (error) {
        const msg = await getEdgeFunctionErrorMessage(
          error,
          'Could not reach deadline-alerts Edge Function. Deploy it to Supabase first.',
        );
        setWaStatus({ kind: 'err', text: msg });
        return;
      }
      if (action === 'test') {
        setWaStatus({
          kind: 'ok',
          text: 'Test message sent to WhatsApp! Save settings if you have not saved yet.',
        });
      } else {
        const sent = Number((data as { sent?: number } | null)?.sent ?? 0);
        const errs = (data as { errors?: string[] } | null)?.errors ?? [];
        if (errs.length > 0) {
          setWaStatus({ kind: 'err', text: errs.join(' | ') });
        } else {
          setWaStatus({
            kind: 'ok',
            text:
              sent > 0
                ? `Sent ${sent} WhatsApp deadline alert${sent > 1 ? 's' : ''}.`
                : 'Checked deadlines — none due within 24h (or already notified).',
          });
        }
      }
    } finally {
      setWaBusy('idle');
    }
  };

  const updateXpField = (key: keyof XpConfig, val: number) => {
    setXpCfg((prev) => ({ ...prev, [key]: val }));
  };

  const xpNumberFields: Array<{ key: keyof XpConfig; label: string; min: number; max: number }> = [
    { key: 'focus25', label: 'Pomodoro 25m XP', min: 1, max: 200 },
    { key: 'focus50', label: 'Pomodoro 50m XP', min: 1, max: 300 },
    { key: 'checklistItem', label: 'Checklist item XP', min: 1, max: 50 },
    { key: 'checklistAllBonus', label: 'All checklist bonus', min: 0, max: 100 },
    { key: 'dailyDone', label: 'Mark today done XP', min: 1, max: 100 },
    { key: 'streakBonusPerDay', label: 'Streak bonus / day', min: 0, max: 20 },
    { key: 'streakBonusCap', label: 'Streak bonus cap', min: 0, max: 100 },
    { key: 'taskLow', label: 'Low task XP', min: 1, max: 100 },
    { key: 'taskMedium', label: 'Medium task XP', min: 1, max: 100 },
    { key: 'taskHigh', label: 'High task XP', min: 1, max: 100 },
    { key: 'flashcardEach', label: 'Flashcard each XP', min: 1, max: 10 },
    { key: 'flashcardQueueClear', label: 'Flashcard queue clear', min: 0, max: 100 },
    { key: 'errorLogFix', label: 'Error log w/ fix XP', min: 1, max: 100 },
    { key: 'weeklyReview', label: 'Weekly review XP', min: 1, max: 200 },
    { key: 'roadmapProof', label: 'Roadmap proof XP', min: 10, max: 500 },
    { key: 'positiveHabit', label: 'Build habit XP', min: 1, max: 50 },
    { key: 'avoidClean', label: 'Avoid clean day XP', min: 1, max: 50 },
    { key: 'weeklyFiveDaysBonus', label: '5/7 days weekly bonus', min: 0, max: 200 },
    { key: 'bounceBackBonus', label: 'Bounce-back (<2h) XP', min: 0, max: 50 },
    { key: 'defaultAvoidPenalty', label: 'Default slip penalty', min: -20, max: -5 },
    { key: 'dailyPenaltyCap', label: 'Daily penalty cap', min: -100, max: -10 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm">
      <div
        role="dialog"
        aria-label="Settings and backup"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--line)] flex items-center justify-between gap-2">
          <div>
            <span className="mono-label text-[var(--mut)]">Workspace & Personalization</span>
            <h2 className="font-semibold text-xl">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-full hover:bg-[var(--gray)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 py-2.5 border-b border-[var(--line)] bg-[var(--gray)] flex flex-wrap gap-1.5">
          {(
            [
              ['profile', 'Bot Profile'],
              ['checklist', 'Daily Checklist'],
              ['xp', 'XP & Titles'],
              ['whatsapp', 'WhatsApp Alerts'],
              ['backup', 'Privacy & Backup'],
            ] as Array<[SettingsTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 rounded-full mono-label text-xs transition ${
                tab === id
                  ? 'bg-[#0b0d12] text-[#d6ff4d] font-semibold'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {tab === 'profile' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--mut)]">
                These fields power Cloudpath Coach’s context and the prompts that rotate every 30
                seconds.
              </p>

              {(
                [
                  ['currentStage', 'Where I Am At & Target Role', 'Current skill stage and target role...'],
                  ['learningSources', 'Where & What I Am Learning From', 'Courses, docs, books, labs, channels...'],
                  ['learningMethod', 'How I Learn & Daily Schedule', 'Study method, time budget, constraints...'],
                  ['coreWhy', 'Core "Why" & Vision', 'Deeper reason behind this path...'],
                  ['activeProjects', 'Active Projects & Current Blockers', 'What you are building and where you are stuck...'],
                  ['goals', 'My Goals', 'What are you working toward?'],
                  ['flaws', 'My Flaws & Friction Points', 'Where do you usually slip or procrastinate?'],
                  ['motivation', 'Current Motivation', 'Why does this matter right now?'],
                  ['whatToDo', 'What To Do Today', 'Your core daily action template'],
                  ['philosophy', 'My Philosophy', 'Your guiding rule (e.g., Never miss twice)'],
                ] as Array<[keyof BotProfile, string, string]>
              ).map(([field, label, placeholder]) => (
                <div key={field}>
                  <label className="mono-label text-[11px] text-[var(--mut)] block mb-1">
                    {label}
                  </label>
                  <textarea
                    rows={2}
                    value={profile[field]}
                    onChange={(e) => setProfile((p) => ({ ...p, [field]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full px-3.5 py-2 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
                  />
                </div>
              ))}

              <div>
                <label className="mono-label text-[11px] text-[var(--mut)] block mb-1">
                  Hero Identity Statement
                </label>
                <input
                  type="text"
                  value={profile.identityStatement}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, identityStatement: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setProfile(DEFAULT_BOT_PROFILE)}
                  className="mono-label text-[11px] text-[var(--mut)] hover:text-[var(--ink)] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset profile defaults
                </button>

                <button
                  type="button"
                  onClick={() => setShowBotPreview((v) => !v)}
                  className="mono-label text-[11px] px-3 py-1 rounded-full border border-[var(--line)] hover:bg-[var(--gray)] inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3 h-3" />
                  {showBotPreview ? 'Hide what the bot sees' : 'What the bot sees'}
                </button>
              </div>

              {showBotPreview && (
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--gray)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-label text-[10px] text-[var(--mut)]">
                      Live Context Preview (Private habits excluded unless opted in)
                    </span>
                    <div className="flex gap-1">
                      {(['coach', 'mentor', 'interview'] as CoachMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPreviewMode(m)}
                          className={`px-2 py-0.5 rounded-full mono-label text-[10px] ${
                            previewMode === m
                              ? 'bg-[#0b0d12] text-[#d6ff4d]'
                              : 'bg-[var(--bg)] text-[var(--mut)]'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <pre className="text-[11px] font-mono overflow-x-auto max-h-56 p-2.5 rounded-xl bg-[#0b0d12] text-white/90">
                    {JSON.stringify(getBotContextPreview(previewMode), null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {tab === 'checklist' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--mut)]">
                Customize your daily checklist items (shown on the Today card).
              </p>
              <div className="space-y-2">
                {checklist.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item}
                      onChange={(e) =>
                        setChecklist((prev) =>
                          prev.map((v, i) => (i === idx ? e.target.value : v)),
                        )
                      }
                      className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
                    />
                    <button
                      type="button"
                      disabled={checklist.length <= 1}
                      onClick={() => setChecklist((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove checklist item"
                      className="p-2 rounded-full text-[var(--mut)] hover:text-red-500 disabled:opacity-30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newCheckItem}
                  onChange={(e) => setNewCheckItem(e.target.value)}
                  placeholder="Add a daily habit/check item…"
                  className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCheckItem.trim()) return;
                    setChecklist((prev) => [...prev, newCheckItem.trim()]);
                    setNewCheckItem('');
                  }}
                  className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          )}

          {tab === 'xp' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[var(--mut)]">
                  Tune XP rewards, avoid penalties, and level titles. Server caps remain enforced.
                </p>
                <button
                  type="button"
                  onClick={() => setXpCfg(DEFAULT_XP_CONFIG)}
                  className="mono-label text-[11px] text-[var(--mut)] hover:text-[var(--ink)] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset XP
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {xpNumberFields.map((field) => (
                  <label
                    key={field.key}
                    className="rounded-xl bg-[var(--gray)] border border-[var(--line)] p-2.5 text-xs space-y-1"
                  >
                    <span className="text-[var(--mut)] block truncate">{field.label}</span>
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      value={xpCfg[field.key] as number}
                      onChange={(e) => updateXpField(field.key, Number(e.target.value))}
                      className="w-full px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] font-mono text-sm"
                    />
                  </label>
                ))}
              </div>

              <div className="space-y-2">
                <span className="mono-label text-[11px] text-[var(--mut)] block">
                  Level Titles (100 × N^1.5 curve)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {xpCfg.titles.map((tier, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-xl bg-[var(--gray)] border border-[var(--line)] p-2 text-xs"
                    >
                      <span className="text-[var(--mut)]">Lv.</span>
                      <input
                        type="number"
                        min={1}
                        value={tier.minLevel}
                        onChange={(e) => {
                          const nextVal = Math.max(1, Number(e.target.value) || 1);
                          setXpCfg((prev) => ({
                            ...prev,
                            titles: prev.titles.map((t, i) =>
                              i === idx ? { ...t, minLevel: nextVal } : t,
                            ),
                          }));
                        }}
                        className="w-16 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] font-mono"
                      />
                      <input
                        type="text"
                        value={tier.title}
                        onChange={(e) =>
                          setXpCfg((prev) => ({
                            ...prev,
                            titles: prev.titles.map((t, i) =>
                              i === idx ? { ...t, title: e.target.value } : t,
                            ),
                          }))
                        }
                        className="flex-1 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg)]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'whatsapp' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-sm">
                    <BellRing className="w-4 h-4 text-[#0a63e8] dark:text-[#7cc6ff]" />
                    CallMeBot WhatsApp Reminders
                  </span>
                  <a
                    href="https://www.callmebot.com/blog/free-api-whatsapp-messages/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mono-label text-[10px] text-[#0a63e8] dark:text-[#7cc6ff] inline-flex items-center gap-1 hover:underline"
                  >
                    Get API Key
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-[var(--mut)] leading-relaxed">
                  Automatically sends WhatsApp reminders for your live deadlines at{' '}
                  <b>24 hours before</b>, <b>1 hour before</b>, and <b>when reached</b> (in IST).
                  Private Recovery items are never included.
                </p>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-2xl border border-[var(--line)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={(e) => setWhatsappEnabled(e.target.checked)}
                  className="cp-check mt-0.5 text-[var(--ink)] shrink-0"
                />
                <span className="text-xs space-y-0.5">
                  <strong className="block text-sm font-medium">
                    Enable live WhatsApp deadline messages
                  </strong>
                  <span className="text-[var(--mut)]">
                    Checked automatically every 15 minutes once the Edge Function &amp; cron are
                    configured.
                  </span>
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">
                    WhatsApp Number (with country code)
                  </label>
                  <input
                    type="tel"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="mono-label text-[10px] text-[var(--mut)] block mb-1">
                    CallMeBot API Key
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showApikey ? 'text' : 'password'}
                      value={whatsappApikey}
                      onChange={(e) => setWhatsappApikey(e.target.value)}
                      placeholder="1234567"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApikey((v) => !v)}
                      aria-label={showApikey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2.5 p-1 text-[var(--mut)] hover:text-[var(--ink)]"
                    >
                      {showApikey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={waBusy !== 'idle'}
                  onClick={() => void handleInvokeWhatsApp('test')}
                  className="px-4 py-2 rounded-full bg-[#0a63e8] text-white mono-label text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {waBusy === 'test' ? 'Sending test…' : 'Send Test WhatsApp'}
                </button>
                <button
                  type="button"
                  disabled={waBusy !== 'idle'}
                  onClick={() => void handleInvokeWhatsApp('check_now')}
                  className="px-4 py-2 rounded-full border border-[var(--line)] mono-label text-xs hover:bg-[var(--gray)] disabled:opacity-50"
                >
                  {waBusy === 'check' ? 'Checking…' : 'Check Deadlines Now'}
                </button>
              </div>

              {waStatus && (
                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-xs border ${
                    waStatus.kind === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {waStatus.text}
                </div>
              )}

              <div className="rounded-2xl border border-[var(--line)] p-4 text-xs space-y-1.5 text-[var(--mut)]">
                <p className="font-semibold text-[var(--ink)]">One-time backend setup</p>
                <p>
                  1. Run <code className="text-[var(--ink)]">supabase/migrations/20261219_whatsapp_deadlines.sql</code> in Supabase SQL Editor.
                </p>
                <p>
                  2. Set <code className="text-[var(--ink)]">CRON_SECRET</code> in Supabase Secrets and deploy <code className="text-[var(--ink)]">deadline-alerts</code>.
                </p>
                <p>
                  3. Add GitHub secrets <code className="text-[var(--ink)]">SUPABASE_URL</code> &amp; <code className="text-[var(--ink)]">DEADLINE_CRON_SECRET</code> so the 15-min workflow runs automatically.
                </p>
              </div>
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-4 text-xs space-y-1">
                <span className="mono-label text-[var(--mut)]">Signed in as</span>
                <p className="font-medium text-sm">{userEmail ?? 'Single user'}</p>
              </div>

              <div className="rounded-2xl bg-[#d6ff4d]/20 border border-[#d6ff4d]/50 p-4 text-xs space-y-1">
                <span className="mono-label font-semibold block">Honesty & Fairness Note</span>
                <p className="text-[var(--ink)] leading-relaxed">
                  This XP and habit system is self-reported—it works only if you’re honest with
                  yourself. Slips never erase Skill XP or lower your level; log them honestly and
                  use the 2-hour Bounce-back bonus to rebuild momentum.
                </p>
              </div>

              <label className="rounded-2xl bg-[var(--gray)] border border-[var(--line)] p-4 text-xs flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePrivate}
                  onChange={(e) => setIncludePrivate(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-sm font-medium">
                    Include private habits in AI coach and exports
                  </strong>
                  <span className="text-[var(--mut)]">
                    Off by default. When off, habits marked Private are never sent to AI prompts
                    or JSON backups.
                  </span>
                </span>
              </label>

              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4" />
                  Free-tier AI Privacy Notice
                </div>
                <p className="text-[var(--mut)] leading-relaxed">
                  Cloudpath Coach uses free-tier AI providers (such as Google Gemini AI Studio).
                  Free tiers may use submitted prompts to improve models. Avoid pasting secrets or
                  PII into coach chat.
                </p>
              </div>

              <div className="space-y-2">
                <span className="mono-label text-[var(--mut)] block">Export & Backup</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onExportJson}
                    className="py-2.5 px-3 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Full JSON
                  </button>
                  <button
                    type="button"
                    onClick={onExportTasksCsv}
                    className="py-2.5 px-3 rounded-full border border-[var(--line)] mono-label text-xs inline-flex items-center justify-center gap-1.5 hover:bg-[var(--gray)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tasks CSV
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--line)] flex items-center justify-end gap-2 bg-[var(--gray)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[var(--line)] mono-label text-xs hover:bg-[var(--bg)]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="px-5 py-2 rounded-full bg-[#d6ff4d] text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
