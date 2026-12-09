import { useMemo } from 'react';
import {
  Download,
  FileSpreadsheet,
  Printer,
  TrendingUp,
} from 'lucide-react';
import type {
  ExecutivePeriod,
  Merchant,
  OnboardingPipelineItem,
  ProjectInitiative,
  SupportKeyTicket,
  SuspiciousAttemptLog,
  TeamKpiUnit,
  TransactionActivityPoint,
  TransactionAttemptScenario,
  TransactionTrendTimeframe,
  VelocityAlert,
  WorkspaceView,
} from '../types/merchant';
import type { ThemeMode } from '../utils/themeLogic';
import { buildDepartmentWorkloadRows } from './ExecutiveDashboardView';
import { LiquidGlassButton } from './LiquidGlassButton';
import { TransactionActivityTrendChart } from './TransactionActivityTrendChart';

interface ManagementReportsViewProps {
  period: ExecutivePeriod;
  merchants: Merchant[];
  onboardingPipeline: OnboardingPipelineItem[];
  alerts: VelocityAlert[];
  keyTickets: SupportKeyTicket[];
  projects: ProjectInitiative[];
  kpiUnits: TeamKpiUnit[];
  monthlyVolumeFormatted: string;
  monthlyTxCount: number;
  weightedApprovalRate: number;
  slaCompliancePct: number;
  trendPoints: TransactionActivityPoint[];
  attemptLogs: SuspiciousAttemptLog[];
  trendTimeframe: TransactionTrendTimeframe;
  trendScenario: TransactionAttemptScenario;
  theme: ThemeMode;
  onChangeTrendTimeframe: (tf: TransactionTrendTimeframe) => void;
  onChangeTrendScenario: (sc: TransactionAttemptScenario) => void;
  onRegenerateTrendMockup: () => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
  onSelectView: (view: WorkspaceView) => void;
}

export function ManagementReportsView({
  period,
  merchants,
  onboardingPipeline,
  alerts,
  keyTickets,
  projects,
  kpiUnits,
  monthlyVolumeFormatted,
  monthlyTxCount,
  weightedApprovalRate,
  slaCompliancePct,
  trendPoints,
  attemptLogs,
  trendTimeframe,
  trendScenario,
  theme,
  onChangeTrendTimeframe,
  onChangeTrendScenario,
  onRegenerateTrendMockup,
  onExportCsv,
  onExportExcel,
  onSelectView,
}: ManagementReportsViewProps) {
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

  const verifiedPct = useMemo(() => {
    if (merchants.length === 0) return 0;
    const verified = merchants.filter((m) => m.name_status === 'VERIFIED').length;
    return Math.round((verified / merchants.length) * 1000) / 10;
  }, [merchants]);

  const totalOutlets = useMemo(
    () => merchants.reduce((sum, m) => sum + m.outlets, 0),
    [merchants],
  );

  return (
    <div className="space-y-4">
      {/* Executive Report Highlights */}
      <section
        aria-label="Management report summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="glass-card p-4">
          <span className="text-xs text-[var(--text-muted)]">
            Monthly Acquiring Volume
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
            {monthlyVolumeFormatted}
          </p>
          <p className="text-[11px] text-[var(--accent-cyan-ink)] mt-1.5">
            {weightedApprovalRate}% weighted approval
          </p>
        </div>

        <div className="glass-card p-4">
          <span className="text-xs text-[var(--text-muted)]">
            Monthly Transactions
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
            {monthlyTxCount.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
            Across 4 active acquiring rails
          </p>
        </div>

        <div className="glass-card p-4">
          <span className="text-xs text-[var(--text-muted)]">
            Verified KYC Ratio
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[var(--status-green-ink)] mt-1.5">
            {verifiedPct}%
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
            {merchants.length} merchants · {totalOutlets} outlets
          </p>
        </div>

        <div className="glass-card p-4">
          <span className="text-xs text-[var(--text-muted)]">
            24/7 Support SLA
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
            {slaCompliancePct}%
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
            Target benchmark: 95.0%
          </p>
        </div>
      </section>

      {/* Detailed Department Workload & SLA Variance Matrix */}
      <section className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
              <span>Department Workload &amp; SLA Matrix ({period})</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Detailed output breakdown, completion rate, and SLA variance against 95% target
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LiquidGlassButton size="sm" onClick={onExportCsv}>
              <Download className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
              <span>Export CSV</span>
            </LiquidGlassButton>
            <LiquidGlassButton size="sm" accent="lime" onClick={onExportExcel}>
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              <span>Export Excel</span>
            </LiquidGlassButton>
            <LiquidGlassButton size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              <span>Print</span>
            </LiquidGlassButton>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
            <thead>
              <tr className="border-b border-[var(--border-default)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 pr-4">Department</th>
                <th className="py-3 px-3">Unit Lead</th>
                <th className="py-3 px-3">Total Tasks</th>
                <th className="py-3 px-3">Completed</th>
                <th className="py-3 px-3">Pending</th>
                <th className="py-3 px-3">Overdue</th>
                <th className="py-3 px-3">Completion %</th>
                <th className="py-3 px-3">SLA %</th>
                <th className="py-3 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {departments.map((dept) => {
                const completionPct =
                  dept.totalTasks > 0
                    ? Math.round((dept.completed / dept.totalTasks) * 1000) / 10
                    : 0;
                const slaDelta = dept.slaPct - 95;
                return (
                  <tr
                    key={dept.id}
                    onClick={() => onSelectView(dept.targetView)}
                    className="hover:bg-[var(--hover-row)] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pr-4 font-semibold text-[var(--text-primary)]">
                      {dept.department}
                    </td>
                    <td className="py-3.5 px-3 text-[var(--text-secondary)]">
                      {dept.lead}
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--text-secondary)]">
                      {dept.totalTasks}
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--status-green-ink)]">
                      {dept.completed}
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--accent-amber-ink)]">
                      {dept.pending}
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-[var(--status-red-ink)]">
                      {dept.overdue}
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                      {completionPct}%
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {dept.slaPct}%
                      </span>{' '}
                      <span
                        className={`text-[11px] ${
                          slaDelta >= 0
                            ? 'text-[var(--status-green-ink)]'
                            : 'text-[var(--status-red-ink)]'
                        }`}
                      >
                        ({slaDelta >= 0 ? `+${slaDelta}%` : `${slaDelta}%`})
                      </span>
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <span
                        className={`font-semibold text-[11px] ${
                          dept.status === 'On Track'
                            ? 'text-[var(--status-green-ink)]'
                            : 'text-[var(--accent-amber-ink)]'
                        }`}
                      >
                        {dept.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Transaction & Risk Trend Snapshot */}
      <TransactionActivityTrendChart
        points={trendPoints}
        attemptLogs={attemptLogs}
        timeframe={trendTimeframe}
        scenario={trendScenario}
        theme={theme}
        compact
        onChangeTimeframe={onChangeTrendTimeframe}
        onChangeScenario={onChangeTrendScenario}
        onRegenerateMockup={onRegenerateTrendMockup}
        onOpenMonitoring={() => onSelectView('monitoring')}
      />
    </div>
  );
}
