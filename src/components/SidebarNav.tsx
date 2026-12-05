import {
  Activity,
  ClipboardCheck,
  FolderKanban,
  Headphones,
  History,
  Landmark,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { WorkspaceView } from '../types/merchant';
import { LiquidGlassButton } from './LiquidGlassButton';

interface SidebarNavProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  pendingCount: number;
  openTicketCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const WORKSPACE_NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'portfolio', label: 'Overview', icon: LayoutDashboard },
  { id: 'onboarding', label: 'Onboarding', icon: ClipboardCheck },
  { id: 'monitoring', label: 'Volume & Risk', icon: Activity },
  { id: 'support', label: 'Support 24/7', icon: Headphones },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'kpi', label: 'Team KPI', icon: Trophy },
];

export const WORKSPACE_UTILITY_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  icon: typeof Landmark;
}> = [
  { id: 'settlements', label: 'Settlements', icon: Landmark },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'audit', label: 'Audit Trail', icon: History },
];

export function SidebarNav({
  activeView,
  onSelectView,
  pendingCount,
  openTicketCount,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const handleSelect = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 dark:bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary sidebar"
        className={`fixed inset-y-0 left-0 z-50 lg:sticky lg:top-0 lg:h-screen bg-[var(--bg-sidebar)] backdrop-blur-2xl border-r border-[var(--glass-border)] flex flex-col justify-between shrink-0 transition-[width,transform] duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'w-[252px] lg:w-[76px]' : 'w-[252px]'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Row aligned to TopBar h-16 */}
          <div className="h-16 px-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelect('portfolio')}
              aria-label="eMerchant Home"
              className="flex items-center gap-2.5 text-left whitespace-nowrap min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded-lg"
            >
              <span className="w-8 h-8 rounded-full bg-[#9be92b] flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  className="w-4 h-4 text-[#0b0c0e]"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 3L17.5 12L12 21L6.5 12L12 3Z" />
                </svg>
              </span>
              {!collapsed && (
                <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] truncate">
                  eMerchant
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary 6-Section Navigation */}
          <nav
            aria-label="Workspace navigation"
            className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
          >
            <div className="space-y-1.5">
              {!collapsed && (
                <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
                  Operations
                </p>
              )}
              {WORKSPACE_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const badgeValue =
                  item.id === 'onboarding'
                    ? pendingCount
                    : item.id === 'support'
                      ? openTicketCount
                      : 0;

                return (
                  <LiquidGlassButton
                    key={item.id}
                    variant="nav"
                    size={collapsed ? 'nav-collapsed' : 'nav'}
                    block={!collapsed}
                    active={isActive}
                    onClick={() => handleSelect(item.id)}
                    ariaCurrent={isActive ? 'page' : undefined}
                    ariaLabel={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    wrapClassName={collapsed ? 'mx-auto' : undefined}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[var(--accent-lime-ink)]' : 'text-current'
                        }`}
                      />
                      {!collapsed && (
                        <span className="truncate whitespace-nowrap">
                          {item.label}
                        </span>
                      )}
                    </span>

                    {!collapsed && badgeValue > 0 && (
                      <span
                        className={`glass-badge tabular-nums text-[10px] px-2 py-0.5 ${
                          item.id === 'onboarding'
                            ? 'bg-amber-500/15 text-[var(--accent-amber-ink)] border-amber-400/35'
                            : 'bg-sky-500/15 text-[var(--accent-cyan-ink)] border-sky-400/35'
                        }`}
                      >
                        <span className="glass-dot" aria-hidden="true" />
                        <span>{badgeValue}</span>
                      </span>
                    )}
                  </LiquidGlassButton>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[var(--border-default)] space-y-1.5">
              {!collapsed && (
                <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
                  Controls
                </p>
              )}
              {WORKSPACE_UTILITY_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <LiquidGlassButton
                    key={item.id}
                    variant="nav"
                    size={collapsed ? 'nav-collapsed' : 'nav'}
                    block={!collapsed}
                    active={isActive}
                    onClick={() => handleSelect(item.id)}
                    ariaCurrent={isActive ? 'page' : undefined}
                    ariaLabel={collapsed ? item.label : undefined}
                    title={collapsed ? item.label : undefined}
                    wrapClassName={collapsed ? 'mx-auto' : undefined}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[var(--accent-lime-ink)]' : 'text-current'
                        }`}
                      />
                      {!collapsed && (
                        <span className="truncate whitespace-nowrap">
                          {item.label}
                        </span>
                      )}
                    </span>
                  </LiquidGlassButton>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Sidebar Footer: Setting & Collapse Control */}
        <div className="p-3 border-t border-[var(--border-default)] space-y-2 shrink-0">
          <LiquidGlassButton
            variant="nav"
            size={collapsed ? 'nav-collapsed' : 'nav'}
            block={!collapsed}
            active={activeView === 'settings'}
            onClick={() => handleSelect('settings')}
            ariaCurrent={activeView === 'settings' ? 'page' : undefined}
            ariaLabel="Setting"
            title={collapsed ? 'Setting' : undefined}
            wrapClassName={collapsed ? 'mx-auto' : undefined}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Settings
                className={`w-4 h-4 shrink-0 ${
                  activeView === 'settings'
                    ? 'text-[var(--accent-lime-ink)]'
                    : 'text-current'
                }`}
              />
              {!collapsed && <span className="truncate">Setting</span>}
            </span>
          </LiquidGlassButton>

          <LiquidGlassButton
            variant="nav"
            size={collapsed ? 'nav-collapsed' : 'nav'}
            block={!collapsed}
            onClick={onToggleCollapse}
            ariaLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            wrapClassName={`hidden lg:flex ${collapsed ? 'mx-auto' : ''}`.trim()}
          >
            {!collapsed && <span>Collapse Sidebar</span>}
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            ) : (
              <PanelLeftClose className="w-4 h-4 shrink-0" />
            )}
          </LiquidGlassButton>
        </div>
      </aside>
    </>
  );
}
