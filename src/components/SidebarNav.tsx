import {
  BarChart3,
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  Headphones,
  History,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { WorkspaceView } from '../types/merchant';
import { LiquidGlassButton } from './LiquidGlassButton';

interface SidebarNavProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  allowedViews?: ReadonlySet<WorkspaceView>;
  userRoleLabel?: string;
  userDepartmentLabel?: string;
  pendingCount: number;
  openTicketCount: number;
  suspiciousCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export interface NavItemConfig {
  id: WorkspaceView;
  label: string;
  icon: typeof LayoutDashboard;
}

export interface NavGroupConfig {
  label: string;
  items: NavItemConfig[];
}

export const SIDEBAR_NAV_GROUPS: NavGroupConfig[] = [
  {
    label: 'MAIN MENU',
    items: [
      { id: 'portfolio', label: 'Executive Dashboard', icon: LayoutDashboard },
      { id: 'users', label: 'Staff Management', icon: Users },
      { id: 'merchants', label: 'Merchant Management', icon: Store },
    ],
  },
  {
    label: 'DEPARTMENTS',
    items: [
      { id: 'onboarding', label: 'Merchant Underwriting', icon: ClipboardCheck },
      { id: 'settlements', label: 'Report & Creation', icon: FileSpreadsheet },
      { id: 'monitoring', label: 'Suspicious Monitoring', icon: ShieldAlert },
      { id: 'support', label: 'Merchant Support 24/7', icon: Headphones },
      { id: 'projects', label: 'Project Management', icon: FolderKanban },
    ],
  },
  {
    label: 'PERFORMANCE',
    items: [
      { id: 'kpi', label: 'KPI & Performance', icon: Trophy },
      { id: 'reports', label: 'Management Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { id: 'audit', label: 'Audit Logs', icon: History },
      { id: 'settings', label: 'System Settings', icon: Settings },
    ],
  },
];

export const WORKSPACE_NAV_ITEMS: NavItemConfig[] = SIDEBAR_NAV_GROUPS.flatMap(
  (group) => group.items,
);

export function SidebarNav({
  activeView,
  onSelectView,
  allowedViews,
  userRoleLabel,
  userDepartmentLabel,
  pendingCount,
  openTicketCount,
  suspiciousCount,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const handleSelect = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const getBadgeCount = (id: WorkspaceView): number => {
    if (id === 'onboarding') return pendingCount;
    if (id === 'support') return openTicketCount;
    if (id === 'monitoring') return suspiciousCount;
    return 0;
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
          {/* Brand Row aligned to TopBar */}
          <div className="h-[72px] px-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelect('portfolio')}
              aria-label="E-Merchant Support Management System Home"
              className="flex items-center gap-3 text-left min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded-xl"
            >
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#173b67] to-[#0f2544] dark:from-[#9be92b] dark:to-[#65a30d] text-white dark:text-[#0b0c0e] shadow-sm flex items-center justify-center shrink-0 transition-transform duration-200 hover:scale-105">
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 3L17.5 12L12 21L6.5 12L12 3Z" />
                </svg>
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <strong className="block text-[13px] font-extrabold tracking-[0.03em] text-[var(--text-primary)] leading-tight truncate">
                    E-MERCHANT SUPPORT
                  </strong>
                  <small className="block text-[11px] font-medium text-[var(--text-muted)] leading-tight mt-0.5 truncate">
                    Management System
                  </small>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 4-Group Navigation Structure */}
          <nav
            aria-label="Workspace navigation"
            className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
          >
            {SIDEBAR_NAV_GROUPS.map((group) => ({
              ...group,
              items: allowedViews
                ? group.items.filter((item) => allowedViews.has(item.id))
                : group.items,
            }))
              .filter((group) => group.items.length > 0)
              .map((group, groupIdx) => (
              <div
                key={group.label}
                className={
                  groupIdx > 0
                    ? 'pt-3.5 border-t border-[var(--border-default)] space-y-1.5'
                    : 'space-y-1.5'
                }
              >
                {!collapsed && (
                  <p className="px-2.5 pb-1 text-[10px] font-extrabold tracking-[0.11em] text-[var(--text-muted)]">
                    {group.label}
                  </p>
                )}

                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  const badgeValue = getBadgeCount(item.id);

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
                            isActive
                              ? 'text-[var(--accent-lime-ink)]'
                              : 'text-current'
                          }`}
                        />
                        {!collapsed && (
                          <span className="truncate whitespace-nowrap text-[12.5px]">
                            {item.label}
                          </span>
                        )}
                      </span>

                      {!collapsed && badgeValue > 0 && (
                        <span
                          className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            item.id === 'monitoring'
                              ? 'bg-rose-500/15 text-[var(--status-red-ink)]'
                              : item.id === 'onboarding'
                                ? 'bg-amber-500/15 text-[var(--accent-amber-ink)]'
                                : 'bg-sky-500/15 text-[var(--accent-cyan-ink)]'
                          }`}
                        >
                          {badgeValue}
                        </span>
                      )}
                    </LiquidGlassButton>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer: Secure Access Card + Collapse Toggle */}
        <div className="p-3 border-t border-[var(--border-default)] space-y-2.5 shrink-0">
          {!collapsed && (
            <div className="glass-subcard p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <ShieldCheck className="w-4 h-4 text-[var(--accent-lime-ink)] shrink-0" />
                <span className="truncate">
                  {userRoleLabel || 'Secure Access'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed truncate">
                {userDepartmentLabel || 'Role-based permissions enabled'}
              </p>
            </div>
          )}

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
