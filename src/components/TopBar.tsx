import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ChevronRight,
  Clock,
  LogOut,
  Menu,
  Moon,
  Plus,
  ShieldAlert,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { WorkspaceUser } from '../contexts/FirebaseContext';
import type { WorkspaceView } from '../types/merchant';
import type { ThemeMode } from '../utils/themeLogic';
import { sanitizeHttpUrl } from '../utils/urlSecurity';
import { LiquidGlassButton } from './LiquidGlassButton';

export interface TopBarNotificationItem {
  id: string;
  label: string;
  count: number;
  tone: 'danger' | 'warn' | 'info';
  targetView: WorkspaceView;
}

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onToggleMobileNav: () => void;
  onOpenOnboardModal: () => void;
  canCreateMerchant?: boolean;
  notifications: TopBarNotificationItem[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: WorkspaceUser | null;
  authReady: boolean;
  authBusy: boolean;
  onOpenSignUp: () => void;
  onOpenProfile?: () => void;
  onSignOut: () => void;
}

export const WORKSPACE_VIEW_META: Record<
  WorkspaceView,
  { title: string; subtitle: string }
> = {
  portfolio: {
    title: 'Executive Dashboard',
    subtitle:
      'Welcome back. Here is your merchant support operational overview.',
  },
  users: {
    title: 'Staff Management',
    subtitle:
      'Manage operational staff roles, team assignments, and role-based permissions.',
  },
  merchants: {
    title: 'Merchant Management',
    subtitle:
      'Full acquiring merchant portfolio, analytics breakdown, and master directory.',
  },
  onboarding: {
    title: 'Merchant Underwriting',
    subtitle:
      '6-section inspection records, KYC underwriting pipeline, and 4-eyes Maker-Checker queue.',
  },
  settlements: {
    title: 'Report & Creation',
    subtitle: '',
  },
  monitoring: {
    title: 'Suspicious Monitoring',
    subtitle:
      'Real-time payment rail activity trends, velocity alerts, and gateway risk controls.',
  },
  support: {
    title: 'Merchant Support 24/7',
    subtitle:
      'Multi-channel support ticket intake, live SLA countdown tracking, and resolution queue.',
  },
  projects: {
    title: 'Project Management',
    subtitle:
      'Track acquiring initiatives, delivery milestones, dependencies, and risk posture.',
  },
  kpi: {
    title: 'KPI & Performance',
    subtitle:
      'Unit scorecards, Target vs Actual KPI attainment, and 5-staff performance trends.',
  },
  reports: {
    title: 'Management Reports',
    subtitle:
      'Department workload summaries, SLA compliance matrices, and executive exports.',
  },
  audit: {
    title: 'Audit Logs',
    subtitle:
      'Chronological immutable log of merchant edits, approvals, imports, and ops actions.',
  },
  settings: {
    title: 'System Settings',
    subtitle:
      'Workspace governance preferences, SLA warning thresholds, and cloud synchronization.',
  },
};

export function TopBar({
  activeView,
  onSelectView,
  onToggleMobileNav,
  onOpenOnboardModal,
  canCreateMerchant = true,
  notifications,
  theme,
  onToggleTheme,
  user,
  authReady,
  authBusy,
  onOpenSignUp,
  onOpenProfile,
  onSignOut,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const currentMeta =
    WORKSPACE_VIEW_META[activeView] ?? WORKSPACE_VIEW_META.portfolio;
  const operatorLabel =
    user?.displayName || user?.email?.split('@')[0] || 'Deputy Head';
  const operatorInitials = user
    ? operatorLabel
        .split(/[\s._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((s) => s[0]?.toUpperCase() ?? '')
        .join('') || 'OP'
    : 'DH';

  const totalAttentionCount = notifications.reduce(
    (sum, item) => sum + item.count,
    0,
  );
  const isLight = theme === 'light';

  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-topbar)] backdrop-blur-2xl border-b border-[var(--glass-border)]">
      <div className="max-w-[1600px] mx-auto px-4 lg:px-7 h-[72px] flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle + System Name & Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="Toggle navigation menu"
            className="lg:hidden glass-capsule-btn p-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onSelectView('portfolio')}
              className="text-[13px] sm:text-sm font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap truncate hover:text-[var(--accent-cyan-ink)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded"
            >
              E-Merchant Support Management
            </button>
            <ChevronRight
              className="hidden md:inline w-3.5 h-3.5 text-[var(--text-faint)] shrink-0"
              aria-hidden="true"
            />
            <span className="hidden md:inline text-xs font-medium text-[var(--text-muted)] truncate whitespace-nowrap">
              {currentMeta.title}
            </span>
          </div>
        </div>

        {/* Right: Theme Toggle, Notifications, Onboard CTA & Profile */}
        <div className="flex items-center gap-2.5 shrink-0">
          <LiquidGlassButton
            size="sm"
            dataTestId="theme-toggle-btn"
            onClick={onToggleTheme}
            ariaLabel={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            ariaPressed={isLight}
            title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          >
            {isLight ? (
              <>
                <Moon className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
                <span className="hidden sm:inline">Dark</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-[var(--accent-amber-ink)]" />
                <span className="hidden sm:inline">Light</span>
              </>
            )}
          </LiquidGlassButton>

          {/* Interactive Attention Notifications Popover */}
          <div className="relative" ref={notifRef}>
            <LiquidGlassButton
              size="sm"
              onClick={() => setNotifOpen((prev) => !prev)}
              ariaLabel={`Notifications (${totalAttentionCount} items requiring attention)`}
              ariaPressed={notifOpen}
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              {totalAttentionCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--status-red-ink)]">
                  {totalAttentionCount}
                </span>
              )}
            </LiquidGlassButton>

            {notifOpen && (
              <div
                role="dialog"
                aria-label="Operational notifications"
                className="absolute right-0 mt-2.5 w-80 max-w-[calc(100vw-2rem)] glass-modal rounded-2xl p-4 z-50"
              >
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[var(--border-default)]">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Operational Alerts
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {totalAttentionCount} open
                  </span>
                </div>

                <div className="space-y-1.5">
                  {notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectView(item.targetView);
                        setNotifOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-[var(--hover-row)] text-left transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {item.tone === 'danger' ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-[var(--status-red-ink)] shrink-0" />
                        ) : item.tone === 'warn' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--accent-amber-ink)] shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)] shrink-0" />
                        )}
                        <span className="text-xs text-[var(--text-secondary)] truncate">
                          {item.label}
                        </span>
                      </span>
                      <strong className="text-xs font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                        {item.count}
                      </strong>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {canCreateMerchant && (
            <LiquidGlassButton
              size="sm"
              accent="lime"
              onClick={onOpenOnboardModal}
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Onboard Merchant</span>
            </LiquidGlassButton>
          )}

          {/* Unified Account / Sign Up Control */}
          {user ? (
            <div className="snail-btn-wrap shrink-0">
              <div data-size="sm" className="snail-btn snail-glass-pill">
                <div className="snail-btn-inner">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    title="Open User Account & Security Dashboard"
                    aria-label="Open User Account & Security Dashboard"
                    className="flex items-center gap-2 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded-full"
                  >
                    {sanitizeHttpUrl(user.photoURL) ? (
                      <img
                        src={sanitizeHttpUrl(user.photoURL)!}
                        alt={operatorLabel}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-sky-500/20 text-[var(--accent-cyan-ink)] text-[10px] font-extrabold flex items-center justify-center shrink-0">
                        {operatorInitials}
                      </span>
                    )}
                    <span className="hidden md:inline text-xs font-semibold text-[var(--text-primary)] max-w-[120px] truncate">
                      {operatorLabel}
                    </span>
                  </button>
                  {authReady && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={onOpenSignUp}
                        disabled={authBusy}
                        title="Register another staff account"
                        aria-label="Register another staff account"
                        className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[var(--accent-cyan-ink)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onSignOut}
                        disabled={authBusy}
                        title="Sign out"
                        aria-label="Sign out"
                        className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b]"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          ) : (
            <LiquidGlassButton
              size="sm"
              onClick={onOpenSignUp}
              disabled={!authReady || authBusy}
              ariaLabel="Sign up or log in"
              title="Sign up / Log in"
            >
              <UserPlus className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
              <span className="hidden sm:inline">Sign up</span>
            </LiquidGlassButton>
          )}
        </div>
      </div>
    </header>
  );
}
