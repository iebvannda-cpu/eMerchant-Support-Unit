import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEED_PAYMENT_RAILS,
  SEED_PROJECTS,
  SEED_SUPPORT_TICKETS,
  SEED_TEAM_KPI_UNITS,
} from '../data/seedOperations';
import { SEED_SUPPORT_KEY_TICKETS } from '../data/supportHierarchy';
import {
  buildStaffKpiTrendDataset,
  computeCappedKpiScore,
  computeOpsExecutiveSummary,
  computeProjectStatusBreakdown,
  computeSlaComplianceRate,
  computeTargetVsActualKpiComparison,
  computeTeamKpiCardMetrics,
  computeTeamKpiLeaderboard,
  formatSlaCountdown,
  getNextOnboardingStage,
  matchesProjectBreakdownBucket,
} from './operationsLogic';

test('getNextOnboardingStage advances through all 5 pipeline stages cleanly', () => {
  assert.equal(getNextOnboardingStage('Draft'), 'Underwriting Review');
  assert.equal(getNextOnboardingStage('Underwriting Review'), 'Inspection');
  assert.equal(getNextOnboardingStage('Inspection'), 'Agreement Signed');
  assert.equal(getNextOnboardingStage('Agreement Signed'), 'Active Production');
  assert.equal(getNextOnboardingStage('Active Production'), null);
});

test('computeCappedKpiScore enforces pointCap and calculates leaderboard rating', () => {
  const capped = computeCappedKpiScore({
    id: 'U1',
    unitName: 'Card Support & Dev',
    lead: 'M. Rith',
    headcount: 7,
    achievedPoints: 108,
    pointCap: 100,
    slaBonus: 5,
    turnaroundTarget: '99.2% API',
  });
  assert.equal(capped.isCapped, true);
  assert.equal(capped.cappedBase, 100);
  assert.equal(capped.effectiveScore, 100);
  assert.equal(capped.completionPct, 100);
  assert.equal(capped.rating, 'Elite');

  const board = computeTeamKpiLeaderboard(SEED_TEAM_KPI_UNITS);
  assert.equal(board.length, 5);
  assert.ok(board[0].score.completionPct >= board[4].score.completionPct);
});

test('computeSlaComplianceRate, countdown formatting, and executive summary work accurately', () => {
  assert.equal(formatSlaCountdown(125), '02:05');
  assert.equal(formatSlaCountdown(0), '00:00');
  assert.equal(computeSlaComplianceRate(SEED_SUPPORT_TICKETS), 100);

  const summary = computeOpsExecutiveSummary({
    rails: SEED_PAYMENT_RAILS,
    projects: SEED_PROJECTS,
    tickets: SEED_SUPPORT_TICKETS,
    kpiUnits: SEED_TEAM_KPI_UNITS,
  });
  assert.equal(summary.monthlyVolumeFormatted, '$4.20M');
  assert.equal(summary.monthlyTxCount, 153710);
  assert.equal(summary.weightedApprovalRate, 98.9);
  assert.equal(summary.activeProjects, 4);
  assert.equal(summary.slaCompliancePct, 100);
  assert.ok(summary.avgTeamKpiScore > 90);
});

test('computeProjectStatusBreakdown counts Total, Completed, In Process, Not Start/Todo, and Dependency', () => {
  const breakdown = computeProjectStatusBreakdown(SEED_PROJECTS);
  assert.equal(breakdown.total, 5);
  assert.equal(breakdown.completed, 1);
  assert.equal(breakdown.inProcess, 2);
  assert.equal(breakdown.notStarted, 1);
  assert.equal(breakdown.dependency, 1);
  assert.equal(
    SEED_PROJECTS.filter((p) =>
      matchesProjectBreakdownBucket(p, 'DEPENDENCY'),
    ).length,
    1,
  );
});

test('computeOpsExecutiveSummary derives openTickets and SLA compliance from live keyTickets when provided', () => {
  const evalNow = new Date(2026, 10, 30, 15, 0, 0);
  // At 15:00: 3 active tickets (Open, Processing, Escalated), 1 Resolved; 1 of 4 is Overdue => 75% SLA compliance
  const summary = computeOpsExecutiveSummary({
    rails: SEED_PAYMENT_RAILS,
    projects: SEED_PROJECTS,
    tickets: SEED_SUPPORT_TICKETS,
    kpiUnits: SEED_TEAM_KPI_UNITS,
    keyTickets: SEED_SUPPORT_KEY_TICKETS,
    now: evalNow,
  });
  assert.equal(summary.openTickets, 3);
  assert.equal(summary.slaCompliancePct, 75);
});

test('computeTeamKpiCardMetrics aggregates Category, Sub-Category, ITEMS, Top Staff, Score + SLA Bonus, and Top Over SLA Staff', () => {
  const evalNow = new Date(2026, 10, 30, 15, 0, 0);
  const metrics = computeTeamKpiCardMetrics(
    SEED_TEAM_KPI_UNITS,
    SEED_SUPPORT_KEY_TICKETS,
    evalNow,
  );

  // 4 seed tickets: Critical(10) + High(8) + Medium(5) + Low(3) = 26 base pts
  assert.equal(metrics.category.totalScore, 26);
  assert.equal(metrics.category.activeCount, 4);
  assert.equal(metrics.category.catalogCount, 8);
  assert.equal(metrics.category.topName, 'PayWay Online');

  assert.equal(metrics.subCategory.totalScore, 26);
  assert.equal(metrics.subCategory.activeCount, 4);
  assert.equal(metrics.subCategory.catalogCount, 14);

  assert.equal(metrics.items.totalScore, 26);
  assert.equal(metrics.items.loggedCount, 4);
  assert.equal(metrics.items.uniqueActiveCount, 4);

  // Top staff gets 26 base + 2 SLA bonus for 1 on-time resolved ticket = 28 pts
  assert.equal(metrics.topStaff?.staffName, 'IEB Vannda');
  assert.equal(metrics.topStaff?.totalScore, 28);
  assert.equal(metrics.topStaff?.ticketCount, 4);

  // Score + SLA Bonus: unit capped base 477 + 21 unit SLA + 2 ticket SLA = 500
  assert.equal(metrics.scorePlusSla.cappedBaseTotal, 477);
  assert.equal(metrics.scorePlusSla.unitSlaBonusTotal, 21);
  assert.equal(metrics.scorePlusSla.ticketSlaBonusTotal, 2);
  assert.equal(metrics.scorePlusSla.combinedTotalScore, 500);

  // At 15:00 on 2026-11-30, Critical ticket (08:15 + 2h = 10:15) is Overdue -> 1 Over SLA
  assert.equal(metrics.topOverSlaStaff?.staffName, 'IEB Vannda');
  assert.equal(metrics.topOverSlaStaff?.overSlaCount, 1);
  assert.equal(metrics.totalOverSlaTickets, 1);
});

test('computeTargetVsActualKpiComparison calculates variance, attainment, and unit target status', () => {
  const cmp95 = computeTargetVsActualKpiComparison(SEED_TEAM_KPI_UNITS, 95);
  assert.equal(cmp95.targetPct, 95);
  assert.equal(cmp95.overallActualPct, 98);
  assert.equal(cmp95.overallVariancePct, 3);
  assert.equal(cmp95.overallStatus, 'Above Target');
  assert.equal(cmp95.unitsMeetingTarget, 4);
  assert.equal(cmp95.totalUnits, 5);

  const cmp100 = computeTargetVsActualKpiComparison(SEED_TEAM_KPI_UNITS, 100);
  assert.equal(cmp100.overallVariancePct, -2);
  assert.equal(cmp100.overallStatus, 'Below Target');
  assert.equal(cmp100.unitsMeetingTarget, 3);
});

test('buildStaffKpiTrendDataset builds 5 staff trend series for day, week, monthly, quarterly, yearly, and custom date range', () => {
  const day = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'day',
  });
  assert.equal(day.series.length, 5);
  assert.equal(day.labels.length, 12);
  assert.equal(day.series[0].values.length, 12);
  assert.equal(day.series[0].overSlaValues.length, 12);
  assert.equal(day.totalOverSlaValues.length, 12);
  assert.ok(day.peakOverSlaIdx >= 0 && day.peakOverSlaIdx < 12);

  const week = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'week',
  });
  assert.equal(week.labels.length, 7);

  const monthly = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'monthly',
  });
  assert.equal(monthly.labels.length, 7);

  const quarterly = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'quarterly',
  });
  assert.equal(quarterly.labels.length, 6);

  const yearly = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'yearly',
  });
  assert.equal(yearly.labels.length, 12);

  // Custom date range (even if dates are passed reversed, normalizes cleanly)
  const custom = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'custom',
    customStart: '2026-12-07',
    customEnd: '2026-11-20',
  });
  assert.equal(custom.series.length, 5);
  assert.ok(custom.labels.length >= 4 && custom.labels.length <= 12);
  assert.ok(custom.rangeCaption.includes('Nov 20, 2026'));
  assert.ok(custom.rangeCaption.includes('Dec 07, 2026'));

  // Variation seed changes trajectory deterministically
  const seeded = buildStaffKpiTrendDataset({
    units: SEED_TEAM_KPI_UNITS,
    timeframe: 'week',
    variationSeed: 3,
  });
  assert.notDeepEqual(seeded.series[0].values, week.series[0].values);
});
