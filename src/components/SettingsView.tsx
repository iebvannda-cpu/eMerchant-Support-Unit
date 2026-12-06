import {
  Download,
  FileSpreadsheet,
  LogOut,
  Moon,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { WorkspaceUser } from '../contexts/FirebaseContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { HoverSlideButton } from './HoverSlideButton';
import { NeumorphicSwitch } from './NeumorphicSwitch';
import { TypeableSelect } from './TypeableSelect';
import type { ThemeMode } from '../utils/themeLogic';

export interface WorkspacePreferences {
  defaultSettlementCurrency: 'DUAL' | 'USD_ONLY' | 'KHR_ONLY';
  slaWarningMinutes: 15 | 30 | 60;
  requireMakerCheckerForFreeze: boolean;
  defaultKycFilter: 'ALL' | 'VERIFIED' | 'UNVERIFIED';
}

export const DEFAULT_WORKSPACE_PREFERENCES: WorkspacePreferences = {
  defaultSettlementCurrency: 'DUAL',
  slaWarningMinutes: 30,
  requireMakerCheckerForFreeze: true,
  defaultKycFilter: 'ALL',
};

interface SettingsViewProps {
  preferences: WorkspacePreferences;
  onUpdatePreferences: (next: WorkspacePreferences) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  importMode: 'merge' | 'replace';
  onChangeImportMode: (mode: 'merge' | 'replace') => void;
  onDownloadTemplate: () => void;
  onExportCsv: () => void;
  onResetWorkspaceData: () => void;
  user: WorkspaceUser | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsView({
  preferences,
  onUpdatePreferences,
  theme,
  onToggleTheme,
  importMode,
  onChangeImportMode,
  onDownloadTemplate,
  onExportCsv,
  onResetWorkspaceData,
  user,
  authBusy,
  onSignIn,
  onSignOut,
  onNotify,
}: SettingsViewProps) {
  const updateField = <K extends keyof WorkspacePreferences>(
    key: K,
    value: WorkspacePreferences[K],
    label: string,
  ) => {
    onUpdatePreferences({ ...preferences, [key]: value });
    onNotify(`${label} updated`);
  };

  const isLight = theme === 'light';

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <section className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#9be92b]/15 text-[var(--accent-lime-ink)] flex items-center justify-center shrink-0 border border-[#9be92b]/30">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Workspace Settings &amp; Operational Controls
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Configure bulk import behavior, settlement defaults, SLA alerts, theme mode, and account sync.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onUpdatePreferences(DEFAULT_WORKSPACE_PREFERENCES);
            onChangeImportMode('merge');
            onNotify('Settings reset to default operational policy');
          }}
          className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Reset Defaults
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Operational Rules */}
        <section className="glass-card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border-default)] pb-3">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-lime-ink)]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Operational &amp; Compliance Rules
            </h3>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4 glass-subcard p-3.5">
              <div>
                <label
                  htmlFor="setting-import-mode"
                  className="text-xs font-semibold text-[var(--text-primary)] block"
                >
                  Bulk Excel / CSV Import Mode
                </label>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Choose whether uploaded files merge by CIF or replace active rows.
                </p>
              </div>
              <TypeableSelect
                id="setting-import-mode"
                value={importMode}
                onChange={(val) => {
                  const next = val as 'merge' | 'replace';
                  onChangeImportMode(next);
                  onNotify(
                    `Import mode set to ${next === 'merge' ? 'Merge by CIF' : 'Replace'}`,
                  );
                }}
                options={[
                  { value: 'merge', label: 'Merge by CIF' },
                  { value: 'replace', label: 'Replace' },
                ]}
                containerClassName="w-44 shrink-0"
                className="glass-input-pill w-full px-3.5 py-1.5 text-xs font-medium"
              />
            </div>

            <div className="flex items-center justify-between gap-4 glass-subcard p-3.5">
              <div>
                <label
                  htmlFor="setting-currency"
                  className="text-xs font-semibold text-[var(--text-primary)] block"
                >
                  Default Settlement Rail
                </label>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Preferred currency configuration for new merchant onboarding.
                </p>
              </div>
              <TypeableSelect
                id="setting-currency"
                value={preferences.defaultSettlementCurrency}
                onChange={(val) =>
                  updateField(
                    'defaultSettlementCurrency',
                    val as WorkspacePreferences['defaultSettlementCurrency'],
                    'Default settlement rail',
                  )
                }
                options={[
                  { value: 'DUAL', label: 'Dual-Currency (USD + KHR)' },
                  { value: 'USD_ONLY', label: 'USD Only' },
                  { value: 'KHR_ONLY', label: 'KHR Only' },
                ]}
                containerClassName="w-56 shrink-0"
                className="glass-input-pill w-full px-3.5 py-1.5 text-xs font-medium"
              />
            </div>

            <div className="flex items-center justify-between gap-4 glass-subcard p-3.5">
              <div>
                <label
                  htmlFor="setting-sla"
                  className="text-xs font-semibold text-[var(--text-primary)] block"
                >
                  24/7 Support SLA Window
                </label>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Target response countdown when reopening or assigning tickets.
                </p>
              </div>
              <TypeableSelect
                id="setting-sla"
                value={String(preferences.slaWarningMinutes)}
                onChange={(val) =>
                  updateField(
                    'slaWarningMinutes',
                    Number(val) as 15 | 30 | 60,
                    '24/7 SLA window',
                  )
                }
                options={[
                  { value: '15', label: '15 Minutes (P1 Strict)' },
                  { value: '30', label: '30 Minutes (Standard)' },
                  { value: '60', label: '60 Minutes (Extended)' },
                ]}
                containerClassName="w-52 shrink-0"
                className="glass-input-pill w-full px-3.5 py-1.5 text-xs font-medium"
              />
            </div>

            <div className="flex items-center justify-between gap-4 glass-subcard p-3.5">
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  4-Eyes Approval for Gateway Freeze
                </span>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Require Checker sign-off before merchant status changes take effect.
                </p>
              </div>
              <NeumorphicSwitch
                id="setting-require-maker-checker"
                checked={preferences.requireMakerCheckerForFreeze}
                ariaLabel="Require 4-Eyes Approval for Gateway Freeze"
                labelText={
                  preferences.requireMakerCheckerForFreeze ? 'Enabled' : 'Disabled'
                }
                labelTextClassName={`text-xs font-bold ${
                  preferences.requireMakerCheckerForFreeze
                    ? 'text-[var(--accent-lime-ink)]'
                    : 'text-[var(--text-muted)]'
                }`}
                onChange={(checked) =>
                  updateField(
                    'requireMakerCheckerForFreeze',
                    checked,
                    '4-Eyes freeze policy',
                  )
                }
              />
            </div>
          </div>
        </section>

        {/* Appearance, Account Sync & Data Utilities */}
        <section className="glass-card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border-default)] pb-3">
            <FileSpreadsheet className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Appearance, Account Sync &amp; Data Utilities
            </h3>
          </div>

          <div className="glass-subcard p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[var(--bg-control)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                {isLight ? (
                  <Sun className="w-4 h-4 text-[var(--accent-amber-ink)]" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Workspace Theme Mode
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Switch between high-contrast Dark Mode and daylight Light Mode.
                </p>
              </div>
            </div>
            <NeumorphicSwitch
              id="setting-theme-mode"
              checked={isLight}
              ariaLabel="Toggle Light Mode"
              labelText={isLight ? 'Light Mode' : 'Dark Mode'}
              labelTextClassName="text-xs font-bold text-[var(--text-primary)] whitespace-nowrap"
              onChange={() => {
                const nextLabel = isLight ? 'Dark Mode' : 'Light Mode';
                onToggleTheme();
                onNotify(`Workspace switched to ${nextLabel}`);
              }}
            />
          </div>

          <div className="glass-subcard p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {user ? `Signed in as ${user.email || user.displayName}` : 'Local Workspace Session'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {user
                  ? isSupabaseConfigured
                    ? 'Changes are synchronized with your Supabase workspace.'
                    : 'Changes are saved locally in your browser workspace.'
                  : isSupabaseConfigured
                    ? 'Sign in with your Supabase account to synchronize portfolio data.'
                    : 'Sign in as local operator to attribute audit trail entries.'}
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <HoverSlideButton
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                textOne={authBusy ? 'Signing in...' : 'Sign in'}
                textTwo="Sync Cloud!"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="glass-capsule-btn px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              <span>40-Col Template</span>
            </button>

            <button
              type="button"
              onClick={onExportCsv}
              className="glass-capsule-btn px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={onResetWorkspaceData}
              className="glass-capsule-btn px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-amber-ink)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Seed</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
