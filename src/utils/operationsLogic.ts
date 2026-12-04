import type {
  OnboardingStage,
  PaymentRailMetric,
  ProjectInitiative,
  SupportKeyTicket,
  SupportTicket,
  TeamKpiUnit,
} from '../types/merchant';
import { evaluateSupportTicketSla } from './supportKeyLogic';

export const ONBOARDING_STAGES: OnboardingStage[] = [
  'Draft',
  'Underwriting Review',
  'Field Inspection',
  'Agreement Signed',
  'Active Production',
];

export function getNextOnboardingStage(
  current: OnboardingStage,
): OnboardingStage | null {
  const idx = ONBOARDING_STAGES.indexOf(current);
  if (idx === -1 || idx >= ONBOARDING_STAGES.length - 1) return null;
  return ONBOARDING_STAGES[idx + 1];
}

export interface CappedKpiResult {
  rawPoints: number;
  cappedBase: number;
  effectiveScore: number;
  completionPct: number;
  isCapped: boolean;
  rating: 'Elite' | 'Exceeds' | 'On Target' | 'Needs Focus';
}

/**
 * Applies the operational KPI points capping formula:
 * cappedBase = min(achievedPoints, pointCap)
 * effectiveScore = min(pointCap, cappedBase + slaBonus)
 */
export function computeCappedKpiScore(unit: TeamKpiUnit): CappedKpiResult {
  const cap = Math.max(1, unit.pointCap);
  const rawPoints = Math.max(0, unit.achievedPoints);
  const cappedBase = Math.min(rawPoints, cap);
  const effectiveScore = Math.min(cap, cappedBase + Math.max(0, unit.slaBonus));
  const completionPct = Math.round((effectiveScore / cap) * 1000) / 10;
  const isCapped = rawPoints > cap;

  let rating: CappedKpiResult['rating'] = 'Needs Focus';
  if (completionPct >= 98) rating = 'Elite';
  else if (completionPct >= 92) rating = 'Exceeds';
  else if (completionPct >= 82) rating = 'On Target';

  return {
    rawPoints,
    cappedBase,
    effectiveScore,
    completionPct,
    isCapped,
    rating,
  };
}

export function computeTeamKpiLeaderboard(units: TeamKpiUnit[]) {
  return units
    .map((unit) => ({
      unit,
      score: computeCappedKpiScore(unit),
    }))
    .sort((a, b) => b.score.completionPct - a.score.completionPct);
}

export function computeSlaComplianceRate(tickets: SupportTicket[]): number {
  if (tickets.length === 0) return 100;
  const compliant = tickets.filter(
    (t) => t.status === 'Resolved' || t.slaRemainingSec > 0,
  ).length;
  return Math.round((compliant / tickets.length) * 1000) / 10;
}

export function formatSlaCountdown(seconds: number): string {
  if (seconds <= 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatUsdCompact(amount: number): string {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${amount.toFixed(0)}`;
}

export function computeOpsExecutiveSummary(params: {
  rails: PaymentRailMetric[];
  projects: ProjectInitiative[];
  tickets: SupportTicket[];
  kpiUnits: TeamKpiUnit[];
  keyTickets?: SupportKeyTicket[];
  now?: Date;
}) {
  const monthlyVolumeUsd = params.rails.reduce(
    (sum, r) => sum + r.monthlyVolumeUsd,
    0,
  );
  const monthlyTxCount = params.rails.reduce((sum, r) => sum + r.txCount, 0);
  const weightedApprovalRate =
    monthlyTxCount > 0
      ? Math.round(
          (params.rails.reduce(
            (sum, r) => sum + r.txCount * r.approvalRate,
            0,
          ) /
            monthlyTxCount) *
            10,
        ) / 10
      : 0;
  const activeProjects = params.projects.filter(
    (p) => p.status !== 'Completed',
  ).length;
  const atRiskProjects = params.projects.filter(
    (p) => p.risk === 'At-Risk' || p.status === 'Blocked',
  ).length;

  const evalNow = params.now ?? new Date();
  let slaCompliancePct: number;
  let openTickets: number;

  if (params.keyTickets !== undefined) {
    openTickets = params.keyTickets.filter(
      (t) => t.status !== 'Resolved' && t.status !== 'Closed',
    ).length;
    if (params.keyTickets.length === 0) {
      slaCompliancePct = 100;
    } else {
      const compliantCount = params.keyTickets.filter(
        (t) => evaluateSupportTicketSla(t, evalNow).status !== 'Overdue',
      ).length;
      slaCompliancePct =
        Math.round((compliantCount / params.keyTickets.length) * 1000) / 10;
    }
  } else {
    slaCompliancePct = computeSlaComplianceRate(params.tickets);
    openTickets = params.tickets.filter((t) => t.status !== 'Resolved').length;
  }

  const avgTeamKpiScore =
    params.kpiUnits.length > 0
      ? Math.round(
          (params.kpiUnits.reduce(
            (sum, u) => sum + computeCappedKpiScore(u).completionPct,
            0,
          ) /
            params.kpiUnits.length) *
            10,
        ) / 10
      : 0;

  return {
    monthlyVolumeUsd,
    monthlyVolumeFormatted: formatUsdCompact(monthlyVolumeUsd),
    monthlyTxCount,
    weightedApprovalRate,
    activeProjects,
    atRiskProjects,
    slaCompliancePct,
    openTickets,
    avgTeamKpiScore,
  };
}

export type ProjectBreakdownBucket =
  | 'ALL'
  | 'COMPLETED'
  | 'IN_PROCESS'
  | 'NOT_STARTED'
  | 'DEPENDENCY';

export interface ProjectStatusBreakdown {
  total: number;
  completed: number;
  inProcess: number;
  notStarted: number;
  dependency: number;
}

export function matchesProjectBreakdownBucket(
  project: ProjectInitiative,
  bucket: ProjectBreakdownBucket,
): boolean {
  if (bucket === 'ALL') return true;
  if (bucket === 'COMPLETED') return project.status === 'Completed';
  if (bucket === 'IN_PROCESS') {
    return project.status === 'On Track' || project.status === 'In Review';
  }
  if (bucket === 'NOT_STARTED') return project.status === 'Not Start/Todo';
  return project.status === 'Dependency' || project.status === 'Blocked';
}

export function computeProjectStatusBreakdown(
  projects: ProjectInitiative[],
): ProjectStatusBreakdown {
  return {
    total: projects.length,
    completed: projects.filter((p) =>
      matchesProjectBreakdownBucket(p, 'COMPLETED'),
    ).length,
    inProcess: projects.filter((p) =>
      matchesProjectBreakdownBucket(p, 'IN_PROCESS'),
    ).length,
    notStarted: projects.filter((p) =>
      matchesProjectBreakdownBucket(p, 'NOT_STARTED'),
    ).length,
    dependency: projects.filter((p) =>
      matchesProjectBreakdownBucket(p, 'DEPENDENCY'),
    ).length,
  };
}
