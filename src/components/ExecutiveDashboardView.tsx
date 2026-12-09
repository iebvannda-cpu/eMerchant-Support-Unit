import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  FolderKanban,
  Headphones,
  ListChecks,
  Mail,
  Phone,
  Send,
  ShieldAlert,
  Store,
  Users,
} from 'lucide-react';
import type {
  ExecutivePeriod,
  MakerCheckerRequest,
  Merchant,
  OnboardingPipelineItem,
  ProjectInitiative,
  SupportKeyTicket,
  TeamKpiUnit,
  VelocityAlert,
  WorkspaceView,
} from '../types/merchant';
import { computeCappedKpiScore } from '../utils/operationsLogic';
import { evaluateSupportTicketSla } from '../utils/supportKeyLogic';
import type { ThemeMode } from '../utils/themeLogic';
import { LiquidGlassButton } from './LiquidGlassButton';

export interface DepartmentWorkloadRow {
  id: string;
  department: string;
  shortName: string;
  totalTasks: number;
  completed: number;
  pending: number;
  overdue: number;
  slaPct: number;
  status: 'On Track' | 'Attention';
  targetView: WorkspaceView;
  lead: string;
}

const PERIOD_SCALE: Record<ExecutivePeriod, number> = {
  Today: 0.18,
  'This Week': 0.42,
  'This Month': 1,
  'This Quarter': 2.75,
};

export function buildDepartmentWorkloadRows(params: {
  period: ExecutivePeriod;
  onboardingPipeline: OnboardingPipelineItem[];
  merchants: Merchant[];
  alerts: VelocityAlert[];
  keyTickets: SupportKeyTicket[];
  projects: ProjectInitiative[];
  kpiUnits: TeamKpiUnit[];
  slaCompliancePct: number;
}): DepartmentWorkloadRow[] {
  const scale = PERIOD_SCALE[params.period];

  const uwBaseTotal = Math.max(48, params.onboardingPipeline.length * 8);
  const uwCompletedRatio =
    params.onboardingPipeline.length > 0
      ? Math.min(
          0.92,
          Math.max(
            0.78,
            (params.onboardingPipeline.filter(
              (p) =>
                p.stage === 'Active Production' ||
                p.stage === 'Agreement Signed',
            ).length +
              3) /
              (params.onboardingPipeline.length + 3),
          ),
        )
      : 0.83;

  const rcBaseTotal = Math.max(35, params.merchants.length * 7);
  const rcCompletedRatio = 0.86;

  const unackedAlerts = params.alerts.filter((a) => !a.acknowledged).length;
  const smBaseTotal = Math.max(42, params.alerts.length * 14);
  const smCompletedRatio = Math.max(0.68, 0.78 - unackedAlerts * 0.02);

  const openKeyTickets = params.keyTickets.filter(
    (t) => t.status !== 'Resolved' && t.status !== 'Closed',
  ).length;
  const spBaseTotal = Math.max(
    61,
    params.keyTickets.length * 5 + params.projects.length * 3,
  );
  const spCompletedRatio = Math.min(
    0.84,
    Math.max(0.62, 1 - openKeyTickets / Math.max(12, params.keyTickets.length + 10)),
  );

  const makeRow = (
    id: string,
    department: string,
    shortName: string,
    baseTotal: number,
    completedRatio: number,
    slaPct: number,
    overdueRatio: number,
    targetView: WorkspaceView,
    lead: string,
  ): DepartmentWorkloadRow => {
    const totalTasks = Math.max(4, Math.round(baseTotal * scale));
    const completed = Math.min(
      totalTasks,
      Math.max(1, Math.round(totalTasks * completedRatio)),
    );
    const pending = Math.max(0, totalTasks - completed);
    const overdue = Math.min(
      pending,
      Math.max(slaPct < 93 ? 2 : 1, Math.round(pending * overdueRatio)),
    );
    return {
      id,
      department,
      shortName,
      totalTasks,
      completed,
      pending,
      overdue,
      slaPct,
      status: slaPct >= 93 ? 'On Track' : 'Attention',
      targetView,
      lead,
    };
  };

  const leadByUnit = (prefix: string, fallback: string) =>
    params.kpiUnits.find((u) => u.unitName.startsWith(prefix))?.lead ?? fallback;

  return [
    makeRow(
      'dept-uw',
      'Merchant Underwriting',
      'Merchant Underwriting',
      uwBaseTotal,
      uwCompletedRatio,
      96,
      0.18,
      'onboarding',
      leadByUnit('Underwriting', 'S. Dara'),
    ),
    makeRow(
      'dept-rc',
      'Report & Creation',
      'Report & Creation',
      rcBaseTotal,
      rcCompletedRatio,
      95,
      0.2,
      'settlements',
      leadByUnit('Report & Creation', 'P. Bopha'),
    ),
    makeRow(
      'dept-sm',
      'Suspicious Monitoring',
      'Suspicious Monitoring',
      smBaseTotal,
      smCompletedRatio,
      91,
      0.34,
      'monitoring',
      leadByUnit('Monitoring Suspicious', 'D. Pheakdey'),
    ),
    makeRow(
      'dept-sp',
      'Support & Project Management',
      'Support & Projects',
      spBaseTotal,
      spCompletedRatio,
      Math.max(90, Math.min(98, Math.round(params.slaCompliancePct || 94))),
      0.26,
      'support',
      leadByUnit('Support Project', 'S. Sreyleak'),
    ),
  ];
}

interface ExecutiveDashboardViewProps {
  period: ExecutivePeriod;
  merchants: Merchant[];
  onboardingPipeline: OnboardingPipelineItem[];
  requests: MakerCheckerRequest[];
  alerts: VelocityAlert[];
  keyTickets: SupportKeyTicket[];
  projects: ProjectInitiative[];
  kpiUnits: TeamKpiUnit[];
  slaCompliancePct: number;
  theme: ThemeMode;
  onSelectView: (view: WorkspaceView) => void;
}

export function ExecutiveDashboardView({
  period,
  merchants,
  onboardingPipeline,
  requests,
  alerts,
  keyTickets,
  projects,
  kpiUnits,
  slaCompliancePct,
  theme,
  onSelectView,
}: ExecutiveDashboardViewProps) {
  const departments = useMemo(
    () =>
      buildDepartmentWorkloadRows({
        period,
        onboardingPipeline,
        merchants,
        alerts,
        keyTickets,
        projects,
        kpiUnits,
        slaCompliancePct,
      }),
    [
      period,
      onboardingPipeline,
      merchants,
      alerts,
      keyTickets,
      projects,
      kpiUnits,
      slaCompliancePct,
    ],
  );

  const summary = useMemo(() => {
    const totalStaff = kpiUnits.reduce((sum, u) => sum + u.headcount, 0);
    const totalTasks = departments.reduce((sum, d) => sum + d.totalTasks, 0);
    const completedTasks = departments.reduce((sum, d) => sum + d.completed, 0);
    const overdueTasks = departments.reduce((sum, d) => sum + d.overdue, 0);
    const inProgressTasks = Math.max(
      0,
      totalTasks - completedTasks - overdueTasks,
    );
    const completionRate =
      totalTasks > 0
        ? Math.round((completedTasks / totalTasks) * 1000) / 10
        : 0;

    const activeMerchants = merchants.filter(
      (m) => m.status === 'Active' || m.gateway_status === 'Active',
    ).length;

    const scale = PERIOD_SCALE[period];
    const suspiciousCases = Math.max(
      alerts.length,
      Math.round((alerts.length * 6) * scale),
    );
    const highRiskSuspicious = Math.max(
      alerts.filter((a) => !a.acknowledged || a.severity === 'Critical').length,
      Math.round(alerts.filter((a) => a.severity === 'Critical').length * 4 * Math.min(1.5, scale)),
    );

    const now = new Date();
    const slaBreaches = keyTickets.filter(
      (t) => evaluateSupportTicketSla(t, now).status === 'Overdue',
    ).length;
    const openSupportTickets = keyTickets.filter(
      (t) => t.status !== 'Resolved' && t.status !== 'Closed',
    ).length;

    const phoneCount = keyTickets.filter(
      (t) => t.communicationType === 'Phone call',
    ).length;
    const telegramCount = keyTickets.filter(
      (t) => t.communicationType === 'Telegram',
    ).length;
    const emailCount = keyTickets.filter(
      (t) =>
        t.communicationType === 'Email' ||
        t.communicationType === 'Internal Referral',
    ).length;

    const pendingReviews =
      requests.filter((r) => r.status === 'Pending').length +
      onboardingPipeline.filter(
        (p) => p.stage === 'Underwriting Review' || p.stage === 'Inspection',
      ).length;

    const activeProjectsList = projects.filter((p) => p.status !== 'Completed');
    const nearingDeadlineCount = activeProjectsList.filter(
      (p) => p.risk === 'At-Risk' || p.risk === 'Medium',
    ).length;

    const overallSla =
      departments.length > 0
        ? Math.round(
            (departments.reduce((sum, d) => sum + d.slaPct, 0) /
              departments.length) *
              10,
          ) / 10
        : slaCompliancePct;

    return {
      totalStaff,
      totalTasks,
      completedTasks,
      inProgressTasks,
      overdueTasks,
      completionRate,
      overallSla,
      activeMerchants,
      suspiciousCases,
      highRiskSuspicious,
      supportTicketsCount: keyTickets.length,
      openSupportTickets,
      slaBreaches,
      phoneCount,
      telegramCount,
      emailCount,
      pendingReviews,
      activeProjectsCount: activeProjectsList.length,
      nearingDeadlineCount,
    };
  }, [
    kpiUnits,
    departments,
    merchants,
    period,
    alerts,
    keyTickets,
    requests,
    onboardingPipeline,
    projects,
    slaCompliancePct,
  ]);

  const staffScores = useMemo(
    () =>
      kpiUnits.slice(0, 5).map((unit) => ({
        id: unit.id,
        name: unit.lead,
        role: unit.unitName,
        scorePct: Math.round(computeCappedKpiScore(unit).completionPct),
      })),
    [kpiUnits],
  );

  // SVG Donut ring math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const completedFrac =
    summary.totalTasks > 0 ? summary.completedTasks / summary.totalTasks : 0;
  const inProgressFrac =
    summary.totalTasks > 0 ? summary.inProgressTasks / summary.totalTasks : 0;
  const overdueFrac =
    summary.totalTasks > 0 ? summary.overdueTasks / summary.totalTasks : 0;

  const completedLen = completedFrac * circumference;
  const inProgressLen = inProgressFrac * circumference;
  const overdueLen = overdueFrac * circumference;

  const completedOffset = 0;
  const inProgressOffset = -completedLen;
  const overdueOffset = -(completedLen + inProgressLen);

  const isDark = theme === 'dark';

  const statCards: Array<{
    id: string;
    label: string;
    value: string;
    note: string;
    icon: typeof Users;
    iconColor: string;
    targetView: WorkspaceView;
  }> = [
    {
      id: 'staff',
      label: 'Total Staff',
      value: summary.totalStaff.toLocaleString(),
      note: `Across ${kpiUnits.length} operational teams`,
      icon: Users,
      iconColor: 'text-[var(--accent-cyan-ink)]',
      targetView: 'users',
    },
    {
      id: 'tasks',
      label: 'Total Tasks',
      value: summary.totalTasks.toLocaleString(),
      note: `${period} reporting period`,
      icon: ListChecks,
      iconColor: 'text-[var(--accent-cyan-ink)]',
      targetView: 'projects',
    },
    {
      id: 'completed',
      label: 'Completed Tasks',
      value: summary.completedTasks.toLocaleString(),
      note: `${summary.completionRate}% completion rate`,
      icon: CheckCircle2,
      iconColor: 'text-[var(--status-green-ink)]',
      targetView: 'projects',
    },
    {
      id: 'sla',
      label: 'Overall SLA',
      value: `${summary.overallSla}%`,
      note: 'Target: 95%',
      icon: Clock,
      iconColor:
        summary.overallSla >= 95
          ? 'text-[var(--status-green-ink)]'
          : 'text-[var(--accent-amber-ink)]',
      targetView: 'support',
    },
    {
      id: 'merchants',
      label: 'Active Merchants',
      value: summary.activeMerchants.toLocaleString(),
      note: `${merchants.length} total merchant portfolio`,
      icon: Store,
      iconColor: 'text-[var(--accent-lime-ink)]',
      targetView: 'merchants',
    },
    {
      id: 'suspicious',
      label: 'Suspicious Cases',
      value: summary.suspiciousCases.toLocaleString(),
      note: 'Under active monitoring',
      icon: ShieldAlert,
      iconColor: 'text-[var(--status-red-ink)]',
      targetView: 'monitoring',
    },
    {
      id: 'tickets',
      label: 'Support Tickets',
      value: summary.supportTicketsCount.toLocaleString(),
      note: `${summary.openSupportTickets} open across channels`,
      icon: Headphones,
      iconColor: 'text-[var(--accent-pink-ink)]',
      targetView: 'support',
    },
    {
      id: 'projects',
      label: 'Active Projects',
      value: summary.activeProjectsCount.toLocaleString(),
      note: `${summary.nearingDeadlineCount} nearing deadline`,
      icon: FolderKanban,
      iconColor: 'text-[var(--accent-amber-ink)]',
      targetView: 'projects',
    },
  ];

  return (
    <div className="space-y-4">
      {/* 8-Card Executive Stats Grid (4 columns desktop, 2 columns tablet/mobile) */}
      <section
        aria-label="Executive key metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4"
      >
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectView(card.targetView)}
              className="text-left glass-card-interactive p-4 sm:p-[18px] min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b]"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-muted)]">
                <span className="truncate">{card.label}</span>
                <span className="w-8 h-8 rounded-xl bg-[var(--bg-control)] border border-[var(--border-default)] flex items-center justify-center shrink-0">
                  <Icon className={`w-4 h-4 ${card.iconColor}`} />
                </span>
              </div>
              <p className="text-2xl sm:text-[27px] font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums mt-2.5 leading-none">
                {card.value}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-2 truncate">
                {card.note}
              </p>
            </button>
          );
        })}
      </section>

      {/* Row 2: Department Performance (1.15fr) + Task Progress Donut (0.85fr) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-4 items-stretch">
        <section
          aria-label="Department performance"
          className="glass-card p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Department Performance
              </h2>
              <span className="text-[11px] font-semibold text-[var(--accent-cyan-ink)]">
                {period}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-5">
              Task completion and SLA by department
            </p>

            <div className="space-y-4">
              {departments.map((dept) => {
                const pct =
                  dept.totalTasks > 0
                    ? Math.round((dept.completed / dept.totalTasks) * 100)
                    : 0;
                return (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => onSelectView(dept.targetView)}
                    className="w-full text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded-lg"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs mb-2">
                      <strong className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-cyan-ink)] transition-colors truncate">
                        {dept.shortName}
                      </strong>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {dept.completed} / {dept.totalTasks} · {dept.slaPct}% SLA
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--bg-control)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          dept.slaPct >= 95
                            ? 'bg-gradient-to-r from-sky-500 to-[#9be92b]'
                            : dept.slaPct >= 93
                              ? 'bg-sky-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section
          aria-label="Task progress"
          className="glass-card p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Task Progress
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {summary.totalTasks} total tasks
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
              Current operational task status
            </p>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg
                viewBox="0 0 144 144"
                className="w-36 h-36 -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
                  strokeWidth="16"
                />
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="16"
                  strokeDasharray={`${completedLen} ${circumference}`}
                  strokeDashoffset={completedOffset}
                  className="transition-all duration-500"
                />
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="16"
                  strokeDasharray={`${inProgressLen} ${circumference}`}
                  strokeDashoffset={inProgressOffset}
                  className="transition-all duration-500"
                />
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="16"
                  strokeDasharray={`${overdueLen} ${circumference}`}
                  strokeDashoffset={overdueOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <strong className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums leading-none">
                  {summary.completionRate}%
                </strong>
                <small className="text-[11px] text-[var(--text-muted)] mt-1">
                  Completed
                </small>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[var(--border-default)]">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span
                  className="w-2.5 h-2.5 rounded-full bg-sky-400 shrink-0"
                  aria-hidden="true"
                />
                <span>Completed</span>
              </span>
              <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                {summary.completedTasks}
              </strong>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span
                  className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"
                  aria-hidden="true"
                />
                <span>In Progress / Pending</span>
              </span>
              <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                {summary.inProgressTasks}
              </strong>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span
                  className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0"
                  aria-hidden="true"
                />
                <span>Overdue</span>
              </span>
              <strong className="font-mono tabular-nums text-[var(--status-red-ink)]">
                {summary.overdueTasks}
              </strong>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Department Workload Table */}
      <section aria-label="Department workload" className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Department Workload
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Operational output and service-level performance
            </p>
          </div>
          <LiquidGlassButton
            size="sm"
            onClick={() => onSelectView('reports')}
          >
            <span>View Details</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </LiquidGlassButton>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 pr-4">Department</th>
                <th className="py-3 px-3">Total Tasks</th>
                <th className="py-3 px-3">Completed</th>
                <th className="py-3 px-3">Pending</th>
                <th className="py-3 px-3">SLA</th>
                <th className="py-3 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {departments.map((dept) => (
                <tr
                  key={dept.id}
                  onClick={() => onSelectView(dept.targetView)}
                  className="hover:bg-[var(--hover-row)] transition-colors cursor-pointer"
                >
                  <td className="py-3.5 pr-4 font-semibold text-[var(--text-primary)]">
                    {dept.department}
                  </td>
                  <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--text-secondary)]">
                    {dept.totalTasks}
                  </td>
                  <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--text-secondary)]">
                    {dept.completed}
                  </td>
                  <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--text-secondary)]">
                    {dept.pending}
                  </td>
                  <td className="py-3.5 px-3 font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    {dept.slaPct}%
                  </td>
                  <td className="py-3.5 pl-3 text-right">
                    <span
                      className={`inline-flex items-center font-semibold text-[11px] ${
                        dept.status === 'On Track'
                          ? 'text-[var(--status-green-ink)]'
                          : 'text-[var(--accent-amber-ink)]'
                      }`}
                    >
                      {dept.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Row 4: Staff KPI Performance + 24/7 Merchant Support */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <section
          aria-label="Staff KPI performance"
          className="glass-card p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Staff KPI Performance
              </h2>
              <button
                type="button"
                onClick={() => onSelectView('kpi')}
                className="text-xs font-semibold text-[var(--accent-cyan-ink)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded"
              >
                View all
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
              Unit lead capped performance scores
            </p>

            <div className="divide-y divide-[var(--border-default)]">
              {staffScores.map((staff) => (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => onSelectView('kpi')}
                  className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {staff.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                      {staff.role}
                    </div>
                  </div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                    {staff.scorePct}%
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-label="24/7 Merchant Support"
          className="glass-card p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                24/7 Merchant Support
              </h2>
              <span className="text-[11px] font-semibold text-[var(--status-green-ink)]">
                Service Active
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
              Requests received by communication channel
            </p>

            <div className="divide-y divide-[var(--border-default)]">
              <button
                type="button"
                onClick={() => onSelectView('support')}
                className="w-full flex items-center justify-between py-3 text-xs hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <Phone className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
                  <span>Phone Calls</span>
                </span>
                <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                  {summary.phoneCount}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => onSelectView('support')}
                className="w-full flex items-center justify-between py-3 text-xs hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <Send className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
                  <span>Telegram</span>
                </span>
                <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                  {summary.telegramCount}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => onSelectView('support')}
                className="w-full flex items-center justify-between py-3 text-xs hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
              >
                <span className="flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <Mail className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
                  <span>Email &amp; Internal Referral</span>
                </span>
                <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                  {summary.emailCount}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => onSelectView('support')}
                className="w-full flex items-center justify-between py-3 text-xs hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
              >
                <span className="text-[var(--text-secondary)] font-medium">
                  Open Support Tickets
                </span>
                <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                  {summary.openSupportTickets}
                </strong>
              </button>

              <button
                type="button"
                onClick={() => onSelectView('support')}
                className="w-full flex items-center justify-between py-3 text-xs hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
              >
                <span className="text-[var(--text-secondary)] font-medium">
                  First Response SLA
                </span>
                <strong
                  className={`font-mono tabular-nums font-bold ${
                    slaCompliancePct >= 95
                      ? 'text-[var(--status-green-ink)]'
                      : 'text-[var(--accent-amber-ink)]'
                  }`}
                >
                  {slaCompliancePct}%
                </strong>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Row 5: Management Attention Required + Project Monitoring */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <section
          aria-label="Management attention required"
          className="glass-card p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Management Attention Required
            </h2>
            <span className="text-[11px] font-semibold text-[var(--status-red-ink)]">
              Action Required
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
            Items requiring review or intervention
          </p>

          <div className="divide-y divide-[var(--border-default)]">
            <button
              type="button"
              onClick={() => onSelectView('projects')}
              className="w-full flex items-center gap-3 py-3 text-xs text-left hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-[var(--accent-amber-ink)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <span className="text-[var(--text-secondary)] font-medium flex-1 truncate">
                Overdue operational tasks
              </span>
              <strong className="font-mono tabular-nums text-sm text-[var(--text-primary)]">
                {summary.overdueTasks}
              </strong>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('monitoring')}
              className="w-full flex items-center gap-3 py-3 text-xs text-left hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-rose-500/12 text-[var(--status-red-ink)] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </span>
              <span className="text-[var(--text-secondary)] font-medium flex-1 truncate">
                High-risk suspicious cases
              </span>
              <strong className="font-mono tabular-nums text-sm text-[var(--status-red-ink)]">
                {summary.highRiskSuspicious}
              </strong>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('support')}
              className="w-full flex items-center gap-3 py-3 text-xs text-left hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-rose-500/12 text-[var(--status-red-ink)] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
              <span className="text-[var(--text-secondary)] font-medium flex-1 truncate">
                SLA breaches
              </span>
              <strong className="font-mono tabular-nums text-sm text-[var(--status-red-ink)]">
                {summary.slaBreaches}
              </strong>
            </button>

            <button
              type="button"
              onClick={() => onSelectView('onboarding')}
              className="w-full flex items-center gap-3 py-3 text-xs text-left hover:bg-[var(--hover-row)] -mx-2 px-2 rounded-xl transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-sky-500/12 text-[var(--accent-cyan-ink)] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <span className="text-[var(--text-secondary)] font-medium flex-1 truncate">
                Pending manager review
              </span>
              <strong className="font-mono tabular-nums text-sm text-[var(--text-primary)]">
                {summary.pendingReviews}
              </strong>
            </button>
          </div>
        </section>

        <section aria-label="Project monitoring" className="glass-card p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Project Monitoring
            </h2>
            <button
              type="button"
              onClick={() => onSelectView('projects')}
              className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] hover:text-[var(--accent-cyan-ink)] transition-colors"
            >
              {summary.activeProjectsCount} active projects
            </button>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1 mb-5">
            Project milestone completion
          </p>

          <div className="space-y-4">
            {projects.slice(0, 4).map((project) => {
              const barTone =
                project.progress >= 65
                  ? 'bg-emerald-500'
                  : project.progress >= 40
                    ? 'bg-amber-500'
                    : 'bg-sky-500';
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onSelectView('projects')}
                  className="w-full text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded-lg"
                >
                  <div className="flex items-center justify-between gap-3 text-xs mb-2">
                    <strong className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-cyan-ink)] transition-colors truncate flex items-center gap-2">
                      <ClipboardCheck className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">{project.name}</span>
                    </strong>
                    <span className="font-mono tabular-nums font-semibold text-[var(--text-secondary)] shrink-0">
                      {project.progress}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--bg-control)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barTone}`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Clean Footer matching structure */}
      <footer className="pt-2 pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-[var(--text-muted)] border-t border-[var(--border-default)]">
        <span>E-Merchant Support Management System · Internal Use</span>
        <span>Operational Overview · Live Workspace Data</span>
      </footer>
    </div>
  );
}
