import {
  ChevronRight,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import type { WorkspaceUser } from '../contexts/FirebaseContext';
import type { WorkspaceView } from '../types/merchant';
import type { ThemeMode } from '../utils/themeLogic';
import { sanitizeHttpUrl } from '../utils/urlSecurity';
import { LiquidGlassButton } from './LiquidGlassButton';

interface TopBarProps {
  activeView: WorkspaceView;
  onToggleMobileNav: () => void;
  onOpenOnboardModal: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: WorkspaceUser | null;
  authReady: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const VIEW_LABELS: Record<WorkspaceView, string> = {
  portfolio: 'Management Overview',
  onboarding: 'Onboarding & Inspection',
  monitoring: 'Volume & Risk Monitoring',
  support: 'Merchant Support 24/7',
  projects: 'Project Management',
  kpi: 'Team KPI Tracker',
  settlements: 'Settlements & Clearing',
  users: 'User Management',
  audit: 'System Audit Trail',
  settings: 'Setting',
};

export function TopBar({
  activeView,
  onToggleMobileNav,
  onOpenOnboardModal,
  theme,
  onToggleTheme,
  user,
  authReady,
  authBusy,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const currentLabel = VIEW_LABELS[activeView] ?? 'Management Overview';
  const operatorLabel =
    user?.displayName || user?.email?.split('@')[0] || 'Operator';
  const isLight = theme === 'light';

  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-topbar)] backdrop-blur-2xl border-b border-[var(--glass-border)]">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle + Contextual Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="Toggle navigation menu"
            className="lg:hidden glass-capsule-btn p-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="hidden sm:inline font-medium text-[var(--text-muted)] whitespace-nowrap">
              Workspace
            </span>
            <ChevronRight
              className="hidden sm:inline w-3.5 h-3.5 text-[var(--text-faint)] shrink-0"
              aria-hidden="true"
            />
            <h1 className="text-sm font-bold text-[var(--text-primary)] truncate">
              {currentLabel}
            </h1>
          </div>
        </div>

        {/* Right: Auth, Theme Switch & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {authReady && !user && (
            <LiquidGlassButton
              size="sm"
              onClick={onSignIn}
              disabled={authBusy}
            >
              <LogIn className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
              <span className="hidden sm:inline">
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </span>
              <span className="sm:hidden">Sign in</span>
            </LiquidGlassButton>
          )}

          {authReady && user && (
            <div className="snail-btn-wrap shrink-0">
              <div data-size="sm" className="snail-btn snail-glass-pill">
                <div className="snail-btn-inner">
                  {sanitizeHttpUrl(user.photoURL) ? (
                    <img
                      src={sanitizeHttpUrl(user.photoURL)!}
                      alt={operatorLabel}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-[#9be92b]/20 text-[var(--accent-lime-ink)] text-[10px] font-bold flex items-center justify-center shrink-0">
                      {operatorLabel.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden md:inline text-xs font-semibold text-[var(--text-primary)] max-w-[140px] truncate">
                    {operatorLabel}
                  </span>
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
              </div>
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          )}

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

          <LiquidGlassButton
            size="sm"
            accent="lime"
            onClick={onOpenOnboardModal}
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Onboard Merchant</span>
          </LiquidGlassButton>
        </div>
      </div>
    </header>
  );
}
