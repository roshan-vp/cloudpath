import { useEffect, useState } from 'react';
import { Download, Save, X } from 'lucide-react';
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

export function SettingsModal({
  open,
  onClose,
  userEmail,
  settings,
  onSaveSettings,
  onExportJson,
  onExportTasksCsv,
}: Props) {
  const [identityStatement, setIdentityStatement] = useState<string>(settings.identity_statement);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIdentityStatement(settings.identity_statement);
  }, [open, settings]);

  if (!open) return null;

  const handleSaveAll = async () => {
    setSaving(true);
    await onSaveSettings({ identity_statement: identityStatement });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm">
      <div
        role="dialog"
        aria-label="Settings and backup"
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-[24px] bg-[var(--bg)] text-[var(--ink)] border border-[var(--line)] shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[var(--line)] flex items-center justify-between gap-2">
          <div>
            <span className="mono-label text-[var(--mut)]">Workspace &amp; Backup</span>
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="rounded-2xl border border-[var(--line)] p-4">
            <span className="mono-label text-[var(--mut)] block">Signed in as</span>
            <p className="font-medium text-sm">{userEmail ?? 'Single user'}</p>
          </div>

          <div>
            <label className="mono-label text-[11px] text-[var(--mut)] block mb-1.5">
              Hero Identity Tagline
            </label>
            <input
              type="text"
              value={identityStatement}
              onChange={(e) => setIdentityStatement(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />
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
