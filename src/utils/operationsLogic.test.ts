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
  computeCappedKpiScore,
  computeOpsExecutiveSummary,
  computeProjectStatusBreakdown,
  computeSlaComplianceRate,
  computeTeamKpiLeaderboard,
  formatSlaCountdown,
  getNextOnboardingStage,
  matchesProjectBreakdownBucket,
} from './operationsLogic';

test('getNextOnboardingStage advances through all 5 pipeline stages cleanly', () => {
  assert.equal(getNextOnboardingStage('Draft'), 'Underwriting Review');
  assert.equal(
    getNextOnboardingStage('Underwriting Review'),
    'Field Inspection',
  );
  assert.equal(getNextOnboardingStage('Field Inspection'), 'Agreement Signed');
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
