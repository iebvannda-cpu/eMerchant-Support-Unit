import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAttemptMockupLogs,
  buildTransactionTrendDataset,
  computeTransactionTrendSummary,
  mergeCustomInputsIntoTrend,
} from './transactionTrendLogic.ts';

test('buildTransactionTrendDataset produces expected bucket counts per timeframe', () => {
  assert.equal(buildTransactionTrendDataset('24H', 'baseline', 0).length, 12);
  assert.equal(buildTransactionTrendDataset('7D', 'card_testing', 0).length, 7);
  assert.equal(buildTransactionTrendDataset('30D', 'velocity_spike', 0).length, 15);
});

test('suspicious and attempt mockup counts increase cleanly in attack scenarios vs baseline', () => {
  const baseline = computeTransactionTrendSummary(
    buildTransactionTrendDataset('24H', 'baseline', 0),
  );
  const cardTesting = computeTransactionTrendSummary(
    buildTransactionTrendDataset('24H', 'card_testing', 0),
  );
  const velocitySpike = computeTransactionTrendSummary(
    buildTransactionTrendDataset('24H', 'velocity_spike', 0),
  );

  assert.ok(cardTesting.totalSuspicious > baseline.totalSuspicious);
  assert.ok(cardTesting.totalAttempts >= cardTesting.totalSuspicious);
  assert.ok(velocitySpike.totalSuspicious > baseline.totalSuspicious);
  assert.ok(velocitySpike.suspiciousRatePct > baseline.suspiciousRatePct);
});

test('variationSeed produces distinct simulated attempt mockup datasets and logs', () => {
  const firstRun = buildTransactionTrendDataset('24H', 'account_takeover', 0);
  const secondRun = buildTransactionTrendDataset('24H', 'account_takeover', 2);

  assert.notDeepEqual(firstRun, secondRun);

  const logs = buildAttemptMockupLogs('card_testing', 1);
  assert.equal(logs.length, 4);
  assert.ok(logs.every((entry) => entry.id.startsWith('ATT-') && entry.attemptCount > 0));
});

test('mergeCustomInputsIntoTrend adds custom normal/suspicious/attempt values to matching slot and logs', () => {
  const basePts = buildTransactionTrendDataset('24H', 'baseline', 0);
  const baseLogs = buildAttemptMockupLogs('baseline', 0);
  const merged = mergeCustomInputsIntoTrend(basePts, baseLogs, [
    {
      id: 'ATT-CUSTOM-1',
      slotLabel: '14:00',
      merchantName: 'QR MERCHANT',
      rail: 'ABA KHQR',
      pattern: 'Manual velocity check spike',
      normalCount: 400,
      suspiciousCount: 95,
      attemptCount: 150,
      amountUsd: 3200,
      outcome: 'Blocked',
    },
  ]);

  const slot = merged.points.find((p) => p.label === '14:00');
  const origSlot = basePts.find((p) => p.label === '14:00');
  assert.ok(slot && origSlot);
  assert.equal(slot.normalCount, origSlot.normalCount + 400);
  assert.equal(slot.suspiciousCount, origSlot.suspiciousCount + 95);
  assert.equal(slot.attemptCount, origSlot.attemptCount + 150);
  assert.equal(merged.logs[0].id, 'ATT-CUSTOM-1');
});

