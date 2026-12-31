import { useEffect, useState } from 'react';
import {
  BellRing,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Save,
  Send,
  X,
} from 'lucide-react';
import { getEdgeFunctionErrorMessage, supabase } from '../lib/supabase';
import { isValidWhatsAppConfig, normalizeCallMeBotPhone } from '../lib/whatsappAlerts';
import type { UserSettings } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  userEmail: string | undefined;
  settings: UserSettings;
  onSaveSettings: (
    patch: Partial<Omit<UserSettings, 'user_id' | 'updated_at'>>,
  ) => Promise<boolean>;
  onExportJson: () => void;
  onExportTasksCsv: () => void;
}

type SettingsTab = 'whatsapp' | 'backup';

export function SettingsModal({
  open,
  onClose,
  userEmail,
  settings,
  onSaveSettings,
  onExportJson,
  onExportTasksCsv,
}: Props) {
  const [tab, setTab] = useState<SettingsTab>('whatsapp');
  const [identityStatement, setIdentityStatement] = useState<string>(settings.identity_statement);
  const [whatsappEnabled, setWhatsappEnabled] = useState<boolean>(
    Boolean(settings.whatsapp_alerts_enabled),
  );
  const [whatsappPhone, setWhatsappPhone] = useState<string>(settings.whatsapp_phone ?? '');
  const [whatsappApikey, setWhatsappApikey] = useState<string>(settings.whatsapp_apikey ?? '');
  const [showApikey, setShowApikey] = useState(false);
  const [waBusy, setWaBusy] = useState<'idle' | 'test' | 'check'>('idle');
  const [waStatus, setWaStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIdentityStatement(settings.identity_statement);
    setWhatsappEnabled(Boolean(settings.whatsapp_alerts_enabled));
    setWhatsappPhone(settings.whatsapp_phone ?? '');
    setWhatsappApikey(settings.whatsapp_apikey ?? '');
    setWaStatus(null);
  }, [open, settings]);

  if (!open) return null;

  const handleSaveAll = async () => {
    setSaving(true);
    await onSaveSettings({
      identity_statement: identityStatement,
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
            <span className="mono-label text-[var(--mut)]">Workspace &amp; Personalization</span>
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
              ['whatsapp', 'WhatsApp Alerts'],
              ['backup', 'Workspace & Backup'],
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
                    Enable live WhatsApp deadline alerts
                  </strong>
                  <span className="text-[var(--mut)] block">
                    Uses CallMeBot free WhatsApp API. Triggers automatically while Cloudpath is open
                    and via scheduled check.
                  </span>
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mono-label text-[11px] text-[var(--mut)] block mb-1">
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
                  <label className="mono-label text-[11px] text-[var(--mut)] block mb-1">
                    CallMeBot API Key
                  </label>
                  <div className="relative">
                    <input
                      type={showApikey ? 'text' : 'password'}
                      value={whatsappApikey}
                      onChange={(e) => setWhatsappApikey(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApikey((v) => !v)}
                      aria-label={showApikey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--mut)] hover:text-[var(--ink)]"
                    >
                      {showApikey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-dashed border-[var(--line)] p-3.5 text-xs text-[var(--mut)] space-y-1">
                <p className="font-medium text-[var(--ink)]">Quick 30-second CallMeBot setup:</p>
                <p>1. Save CallMeBot&apos;s contact &amp; send &ldquo;I allow callmebot to send me messages&rdquo; on WhatsApp.</p>
                <p>2. Paste your number &amp; received apikey above, then click Save settings.</p>
              </div>

              {waStatus && (
                <div
                  className={`rounded-2xl px-4 py-3 text-xs border ${
                    waStatus.kind === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                  }`}
                >
                  {waStatus.text}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={waBusy !== 'idle'}
                  onClick={() => void handleInvokeWhatsApp('test')}
                  className="px-4 py-2.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] dark:bg-[#d6ff4d] dark:text-[#0b0d12] mono-label text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {waBusy === 'test' ? 'Sending…' : 'Send Test Message'}
                </button>
                <button
                  type="button"
                  disabled={waBusy !== 'idle'}
                  onClick={() => void handleInvokeWhatsApp('check_now')}
                  className="px-4 py-2.5 rounded-full border border-[var(--line)] mono-label text-xs hover:bg-[var(--gray)] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  {waBusy === 'check' ? 'Checking…' : 'Run Deadline Check Now'}
                </button>
              </div>
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--line)] p-4">
                <span className="mono-label text-[var(--mut)] block">Signed in as</span>
                <p className="font-medium text-sm">{userEmail ?? 'Single user'}</p>
              </div>

              <div>
                <label className="mono-label text-[11px] text-[var(--mut)] block mb-1">
                  Hero Identity Tagline
                </label>
                <input
                  type="text"
                  value={identityStatement}
                  onChange={(e) => setIdentityStatement(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
                />
              </div>

              <div className="rounded-2xl bg-[#d6ff4d]/20 border border-[#d6ff4d]/50 p-4 text-xs space-y-1">
                <span className="mono-label font-semibold block">Honesty &amp; Consistency Note</span>
                <p className="text-[var(--ink)] leading-relaxed">
                  Progress here is measured by real shipped work, focus sessions, and honest daily
                  logs—not artificial points.
                </p>
              </div>

              <div className="space-y-2">
                <span className="mono-label text-[var(--mut)] block">Export &amp; Backup</span>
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
