import {
  ALL_SUB_CATEGORIES,
  SUPPORT_TASK_CATEGORIES,
  TOTAL_HIERARCHY_ITEMS,
} from '../data/supportHierarchy';
import type {
  OnboardingStage,
  PaymentRailMetric,
  ProjectInitiative,
  SupportKeyPriority,
  SupportKeyTicket,
  SupportTicket,
  TeamKpiUnit,
} from '../types/merchant';
import { evaluateSupportTicketSla } from './supportKeyLogic';

export const ONBOARDING_STAGES: OnboardingStage[] = [
  'Draft',
  'Underwriting Review',
  'Inspection',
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

export const SUPPORT_TICKET_SCORE_WEIGHTS: Record<SupportKeyPriority, number> =
  {
    Critical: 10,
    High: 8,
    Medium: 5,
    Low: 3,
  };

export const SUPPORT_ON_TIME_SLA_BONUS_POINTS = 2;

export interface HierarchyScoreSummary {
  totalScore: number;
  activeCount: number;
  catalogCount: number;
  avgScorePerActive: number;
  topName: string;
  topScore: number;
  topCount: number;
}

export interface StaffKpiSummary {
  staffName: string;
  ticketCount: number;
  baseScore: number;
  slaBonus: number;
  totalScore: number;
  resolvedOnTimeCount: number;
  overSlaCount: number;
}

export interface TeamKpiCardMetrics {
  category: HierarchyScoreSummary;
  subCategory: HierarchyScoreSummary;
  items: {
    totalScore: number;
    loggedCount: number;
    uniqueActiveCount: number;
    catalogCount: number;
    avgScorePerItem: number;
    topName: string;
    topScore: number;
    topCount: number;
  };
  topStaff: StaffKpiSummary | null;
  totalStaffCount: number;
  scorePlusSla: {
    avgCompletionPct: number;
    cappedBaseTotal: number;
    unitSlaBonusTotal: number;
    ticketSlaBonusTotal: number;
    totalSlaBonus: number;
    combinedTotalScore: number;
    totalPointCap: number;
    unitCount: number;
  };
  topOverSlaStaff: StaffKpiSummary | null;
  totalOverSlaTickets: number;
  overSlaStaffCount: number;
}

function summarizeHierarchyGroup(
  map: Map<string, { score: number; count: number }>,
  totalScore: number,
  catalogCount: number,
): HierarchyScoreSummary {
  const entries = Array.from(map.entries()).sort((a, b) => {
    if (b[1].score !== a[1].score) return b[1].score - a[1].score;
    if (b[1].count !== a[1].count) return b[1].count - a[1].count;
    return a[0].localeCompare(b[0]);
  });
  const top = entries[0];
  const activeCount = entries.length;
  return {
    totalScore,
    activeCount,
    catalogCount,
    avgScorePerActive:
      activeCount > 0 ? Math.round((totalScore / activeCount) * 10) / 10 : 0,
    topName: top?.[0] ?? '—',
    topScore: top?.[1].score ?? 0,
    topCount: top?.[1].count ?? 0,
  };
}

export function computeTeamKpiCardMetrics(
  units: TeamKpiUnit[],
  keyTickets: SupportKeyTicket[],
  now: Date = new Date(),
): TeamKpiCardMetrics {
  const categoryMap = new Map<string, { score: number; count: number }>();
  const subCategoryMap = new Map<string, { score: number; count: number }>();
  const itemMap = new Map<string, { score: number; count: number }>();
  const staffMap = new Map<string, StaffKpiSummary>();

  let totalTicketScore = 0;
  let ticketSlaBonusTotal = 0;
  let totalOverSlaTickets = 0;

  for (const ticket of keyTickets) {
    const pts = SUPPORT_TICKET_SCORE_WEIGHTS[ticket.priority] ?? 3;
    totalTicketScore += pts;

    const addBucket = (
      map: Map<string, { score: number; count: number }>,
      rawKey: string,
    ) => {
      const key = rawKey.trim() || 'Uncategorized';
      const cur = map.get(key) ?? { score: 0, count: 0 };
      cur.score += pts;
      cur.count += 1;
      map.set(key, cur);
    };

    addBucket(categoryMap, ticket.taskCategory);
    addBucket(subCategoryMap, ticket.subCategory);
    addBucket(itemMap, ticket.itemIssue);

    const sla = evaluateSupportTicketSla(ticket, now);
    const isOverSla = sla.status === 'Overdue';
    const isResolvedOnTime =
      (ticket.status === 'Resolved' || ticket.status === 'Closed') &&
      sla.remainingMs >= 0;

    if (isOverSla) totalOverSlaTickets += 1;
    const bonus = isResolvedOnTime ? SUPPORT_ON_TIME_SLA_BONUS_POINTS : 0;
    ticketSlaBonusTotal += bonus;

    const staffName = ticket.loggedBy.trim() || 'Unassigned';
    const existing = staffMap.get(staffName) ?? {
      staffName,
      ticketCount: 0,
      baseScore: 0,
      slaBonus: 0,
      totalScore: 0,
      resolvedOnTimeCount: 0,
      overSlaCount: 0,
    };
    existing.ticketCount += 1;
    existing.baseScore += pts;
    existing.slaBonus += bonus;
    existing.totalScore = existing.baseScore + existing.slaBonus;
    if (isResolvedOnTime) existing.resolvedOnTimeCount += 1;
    if (isOverSla) existing.overSlaCount += 1;
    staffMap.set(staffName, existing);
  }

  const category = summarizeHierarchyGroup(
    categoryMap,
    totalTicketScore,
    SUPPORT_TASK_CATEGORIES.length,
  );
  const subCategory = summarizeHierarchyGroup(
    subCategoryMap,
    totalTicketScore,
    ALL_SUB_CATEGORIES.length,
  );
  const itemSummary = summarizeHierarchyGroup(
    itemMap,
    totalTicketScore,
    TOTAL_HIERARCHY_ITEMS,
  );

  const staffList = Array.from(staffMap.values());
  const topStaff =
    [...staffList].sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.ticketCount !== a.ticketCount) return b.ticketCount - a.ticketCount;
      return a.staffName.localeCompare(b.staffName);
    })[0] ?? null;

  const overSlaStaff = staffList
    .filter((s) => s.overSlaCount > 0)
    .sort((a, b) => {
      if (b.overSlaCount !== a.overSlaCount) {
        return b.overSlaCount - a.overSlaCount;
      }
      if (b.ticketCount !== a.ticketCount) return b.ticketCount - a.ticketCount;
      return a.staffName.localeCompare(b.staffName);
    });

  const leaderboard = computeTeamKpiLeaderboard(units);
  const avgCompletionPct =
    leaderboard.length > 0
      ? Math.round(
          (leaderboard.reduce((sum, x) => sum + x.score.completionPct, 0) /
            leaderboard.length) *
            10,
        ) / 10
      : 0;
  const cappedBaseTotal = leaderboard.reduce(
    (sum, x) => sum + x.score.cappedBase,
    0,
  );
  const unitSlaBonusTotal = units.reduce(
    (sum, u) => sum + Math.max(0, u.slaBonus),
    0,
  );
  const totalPointCap = units.reduce(
    (sum, u) => sum + Math.max(1, u.pointCap),
    0,
  );
  const totalSlaBonus = unitSlaBonusTotal + ticketSlaBonusTotal;

  return {
    category,
    subCategory,
    items: {
      totalScore: totalTicketScore,
      loggedCount: keyTickets.length,
      uniqueActiveCount: itemSummary.activeCount,
      catalogCount: TOTAL_HIERARCHY_ITEMS,
      avgScorePerItem:
        keyTickets.length > 0
          ? Math.round((totalTicketScore / keyTickets.length) * 10) / 10
          : 0,
      topName: itemSummary.topName,
      topScore: itemSummary.topScore,
      topCount: itemSummary.topCount,
    },
    topStaff,
    totalStaffCount: staffList.length,
    scorePlusSla: {
      avgCompletionPct,
      cappedBaseTotal,
      unitSlaBonusTotal,
      ticketSlaBonusTotal,
      totalSlaBonus,
      combinedTotalScore: cappedBaseTotal + totalSlaBonus,
      totalPointCap,
      unitCount: units.length,
    },
    topOverSlaStaff: overSlaStaff[0] ?? null,
    totalOverSlaTickets,
    overSlaStaffCount: overSlaStaff.length,
  };
}

export type TargetKpiStatus = 'Above Target' | 'On Target' | 'Below Target';

export interface TargetVsActualKpiRow {
  unitId: string;
  unitName: string;
  lead: string;
  targetPct: number;
  actualPct: number;
  rawPct: number;
  variancePct: number;
  achievementRatioPct: number;
  status: TargetKpiStatus;
}

export interface TargetVsActualKpiComparison {
  targetPct: number;
  overallActualPct: number;
  overallVariancePct: number;
  overallAchievementPct: number;
  overallStatus: TargetKpiStatus;
  unitsMeetingTarget: number;
  totalUnits: number;
  rows: TargetVsActualKpiRow[];
}

function classifyTargetVariance(variancePct: number): TargetKpiStatus {
  if (variancePct > 0) return 'Above Target';
  if (variancePct === 0) return 'On Target';
  return 'Below Target';
}

export function computeTargetVsActualKpiComparison(
  units: TeamKpiUnit[],
  targetPct: number = 95,
): TargetVsActualKpiComparison {
  const safeTarget = Math.min(100, Math.max(1, Math.round(targetPct)));
  const leaderboard = computeTeamKpiLeaderboard(units);

  const rows: TargetVsActualKpiRow[] = leaderboard.map(({ unit, score }) => {
    const actualPct = score.completionPct;
    const rawPct =
      Math.round((score.rawPoints / Math.max(1, unit.pointCap)) * 1000) / 10;
    const variancePct = Math.round((actualPct - safeTarget) * 10) / 10;
    const achievementRatioPct =
      Math.round((actualPct / safeTarget) * 1000) / 10;

    return {
      unitId: unit.id,
      unitName: unit.unitName,
      lead: unit.lead,
      targetPct: safeTarget,
      actualPct,
      rawPct,
      variancePct,
      achievementRatioPct,
      status: classifyTargetVariance(variancePct),
    };
  });

  const overallActualPct =
    rows.length > 0
      ? Math.round(
          (rows.reduce((sum, r) => sum + r.actualPct, 0) / rows.length) * 10,
        ) / 10
      : 0;
  const overallVariancePct =
    Math.round((overallActualPct - safeTarget) * 10) / 10;
  const overallAchievementPct =
    Math.round((overallActualPct / safeTarget) * 1000) / 10;
  const unitsMeetingTarget = rows.filter(
    (r) => r.actualPct >= safeTarget,
  ).length;

  return {
    targetPct: safeTarget,
    overallActualPct,
    overallVariancePct,
    overallAchievementPct,
    overallStatus: classifyTargetVariance(overallVariancePct),
    unitsMeetingTarget,
    totalUnits: rows.length,
    rows,
  };
}

export type StaffTrendTimeframe =
  | 'day'
  | 'week'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'custom';

export interface StaffTrendSeries {
  staffId: string;
  staffName: string;
  unitName: string;
  color: string;
  values: number[];
  overSlaValues: number[];
  latestScore: number;
  avgScore: number;
  deltaPct: number;
  totalOverSla: number;
}

export interface StaffTrendDataset {
  timeframe: StaffTrendTimeframe;
  labels: string[];
  rangeCaption: string;
  series: StaffTrendSeries[];
  teamAvgValues: number[];
  totalOverSlaValues: number[];
  peakOverSlaIdx: number;
}

const DEFAULT_STAFF_ROSTER: Array<{
  staffId: string;
  staffName: string;
  unitName: string;
  basePct: number;
}> = [
  {
    staffId: 'STAFF-1',
    staffName: 'S. Dara',
    unitName: 'Underwriting',
    basePct: 96,
  },
  {
    staffId: 'STAFF-2',
    staffName: 'P. Bopha',
    unitName: 'Report & Creation',
    basePct: 94,
  },
  {
    staffId: 'STAFF-3',
    staffName: 'D. Pheakdey',
    unitName: 'Monitoring Suspicious',
    basePct: 91,
  },
  {
    staffId: 'STAFF-4',
    staffName: 'M. Rith',
    unitName: 'Card Support & Dev',
    basePct: 98,
  },
  {
    staffId: 'STAFF-5',
    staffName: 'S. Sreyleak',
    unitName: 'Support Project Mgmt',
    basePct: 89,
  },
];

const STAFF_LINE_COLORS = [
  '#16a34a', // Emerald Green
  '#0284c7', // Sky / Cyan
  '#d97706', // Amber
  '#db2777', // Rose / Pink
  '#7c3aed', // Violet
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseIsoDateLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatShortDate(d: Date): string {
  return `${SHORT_MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}`;
}

function formatFullDate(d: Date): string {
  return `${SHORT_MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
}

function buildLabelsForStaffTrend(
  timeframe: StaffTrendTimeframe,
  customStart: string,
  customEnd: string,
): { labels: string[]; rangeCaption: string } {
  if (timeframe === 'day') {
    return {
      labels: [
        '00:00',
        '02:00',
        '04:00',
        '06:00',
        '08:00',
        '10:00',
        '12:00',
        '14:00',
        '16:00',
        '18:00',
        '20:00',
        '22:00',
      ],
      rangeCaption: 'Today · 24h operational timeline (2h cadence)',
    };
  }
  if (timeframe === 'week') {
    return {
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      rangeCaption: 'Current Week · 7-day rolling view',
    };
  }
  if (timeframe === 'monthly') {
    return {
      labels: [
        'Day 01',
        'Day 05',
        'Day 10',
        'Day 15',
        'Day 20',
        'Day 25',
        'Day 30',
      ],
      rangeCaption: 'Current Month · 30-day cadence',
    };
  }
  if (timeframe === 'quarterly') {
    return {
      labels: ['Oct W1', 'Oct W3', 'Nov W1', 'Nov W3', 'Dec W1', 'Dec W3'],
      rangeCaption: 'Q4 Quarter · Bi-weekly KPI checkpoints',
    };
  }
  if (timeframe === 'yearly') {
    return {
      labels: SHORT_MONTHS,
      rangeCaption: 'Full Year · 12-month performance trajectory',
    };
  }

  // Custom date range
  const parsedStart = parseIsoDateLocal(customStart);
  const parsedEnd = parseIsoDateLocal(customEnd);
  if (!parsedStart || !parsedEnd) {
    return {
      labels: ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'],
      rangeCaption: 'Custom Date Range',
    };
  }

  const startMs = Math.min(parsedStart.getTime(), parsedEnd.getTime());
  const endMs = Math.max(parsedStart.getTime(), parsedEnd.getTime());
  const startDate = new Date(startMs);
  const endDate = new Date(endMs);
  const daySpan = Math.max(0, Math.round((endMs - startMs) / 86_400_000));

  if (daySpan === 0) {
    return {
      labels: [
        '00:00',
        '02:00',
        '04:00',
        '06:00',
        '08:00',
        '10:00',
        '12:00',
        '14:00',
        '16:00',
        '18:00',
        '20:00',
        '22:00',
      ],
      rangeCaption: `Custom · ${formatFullDate(startDate)} (24h)`,
    };
  }

  const bucketCount = Math.min(12, Math.max(4, daySpan + 1));
  const labels: string[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const ratio = bucketCount === 1 ? 0 : i / (bucketCount - 1);
    const pointDate = new Date(startMs + Math.round(ratio * (endMs - startMs)));
    labels.push(formatShortDate(pointDate));
  }

  return {
    labels,
    rangeCaption: `Custom · ${formatFullDate(startDate)} – ${formatFullDate(endDate)} (${daySpan + 1}d)`,
  };
}

export function buildStaffKpiTrendDataset(params: {
  units: TeamKpiUnit[];
  timeframe: StaffTrendTimeframe;
  customStart?: string;
  customEnd?: string;
  variationSeed?: number;
}): StaffTrendDataset {
  const {
    units,
    timeframe,
    customStart = '2026-11-08',
    customEnd = '2026-12-07',
    variationSeed = 0,
  } = params;

  const { labels, rangeCaption } = buildLabelsForStaffTrend(
    timeframe,
    customStart,
    customEnd,
  );

  // Build exactly 5 staff profiles anchored to live units when available
  const roster = Array.from({ length: 5 }, (_, idx) => {
    const unit = units[idx];
    const fallback = DEFAULT_STAFF_ROSTER[idx];
    if (unit) {
      const score = computeCappedKpiScore(unit);
      return {
        staffId: unit.id,
        staffName: unit.lead,
        unitName: unit.unitName,
        anchorPct: score.completionPct,
      };
    }
    return {
      staffId: fallback.staffId,
      staffName: fallback.staffName,
      unitName: fallback.unitName,
      anchorPct: fallback.basePct,
    };
  });

  const tfSalt: Record<StaffTrendTimeframe, number> = {
    day: 11,
    week: 23,
    monthly: 37,
    quarterly: 53,
    yearly: 71,
    custom: 89 + customStart.length + customEnd.charCodeAt(customEnd.length - 1),
  };

  const count = labels.length;
  const spikeIdx = Math.min(count - 1, Math.max(1, (1 + variationSeed) % Math.max(2, Math.floor(count / 2))));
  const secondBumpIdx = Math.min(count - 1, Math.max(2, Math.floor(count * 0.62)));

  const series: StaffTrendSeries[] = roster.map((staff, staffIdx) => {
    const phase =
      (staffIdx + 1) * 1.15 + variationSeed * 0.85 + tfSalt[timeframe] * 0.17;
    const peakCenter = Math.max(2, Math.round(count * (0.58 + (staffIdx % 3) * 0.1)));

    const values = labels.map((_, pointIdx) => {
      if (pointIdx === count - 1) {
        const jitter =
          variationSeed === 0
            ? 0
            : Math.round(Math.sin(phase + pointIdx) * 2.4 * 10) / 10;
        return Math.min(
          100,
          Math.max(45, Math.round((staff.anchorPct + jitter) * 10) / 10),
        );
      }

      // Expressive wave contour inspired by intraday/operational volume curves
      const progress = count > 1 ? pointIdx / (count - 1) : 1;
      const distFromPeak = (pointIdx - peakCenter) / Math.max(2, count * 0.28);
      const peakBell = Math.exp(-(distFromPeak * distFromPeak)) * 22;
      const earlyDip =
        pointIdx <= Math.floor(count * 0.25) ? -(14 - staffIdx * 1.6) : 0;
      const ripple = Math.sin(phase + pointIdx * 0.85) * (6.5 + (staffIdx % 2) * 2.5);
      const base = staff.anchorPct - 24 + progress * 16 + peakBell + earlyDip + ripple;

      return Math.min(100, Math.max(38, Math.round(base * 10) / 10));
    });

    // Over-SLA spikes correlate inversely with KPI dips (peaking near spikeIdx & secondBumpIdx)
    const overSlaValues = values.map((score, pointIdx) => {
      const distSpike = Math.abs(pointIdx - spikeIdx);
      const distSecond = Math.abs(pointIdx - secondBumpIdx);
      const spikeBoost =
        distSpike === 0 ? 5 + (staffIdx % 3) : distSpike === 1 ? 2 : 0;
      const secondBoost = distSecond === 0 ? 3 : distSecond === 1 ? 1 : 0;
      const deficit = Math.max(0, Math.round((95 - score) / 14));
      return Math.max(0, deficit + spikeBoost + secondBoost);
    });

    const first = values[0] ?? 0;
    const latestScore = values[values.length - 1] ?? 0;
    const avgScore =
      values.length > 0
        ? Math.round(
            (values.reduce((sum, v) => sum + v, 0) / values.length) * 10,
          ) / 10
        : 0;
    const deltaPct = Math.round((latestScore - first) * 10) / 10;
    const totalOverSla = overSlaValues.reduce((sum, v) => sum + v, 0);

    return {
      staffId: staff.staffId,
      staffName: staff.staffName,
      unitName: staff.unitName,
      color: STAFF_LINE_COLORS[staffIdx % STAFF_LINE_COLORS.length],
      values,
      overSlaValues,
      latestScore,
      avgScore,
      deltaPct,
      totalOverSla,
    };
  });

  const teamAvgValues = labels.map((_, idx) =>
    series.length > 0
      ? Math.round(
          (series.reduce((sum, s) => sum + (s.values[idx] ?? 0), 0) /
            series.length) *
            10,
        ) / 10
      : 0,
  );

  const totalOverSlaValues = labels.map((_, idx) =>
    series.reduce((sum, s) => sum + (s.overSlaValues[idx] ?? 0), 0),
  );

  const peakOverSlaIdx = totalOverSlaValues.reduce(
    (best, val, idx, arr) => (val > arr[best] ? idx : best),
    0,
  );

  return {
    timeframe,
    labels,
    rangeCaption,
    series,
    teamAvgValues,
    totalOverSlaValues,
    peakOverSlaIdx,
  };
}
