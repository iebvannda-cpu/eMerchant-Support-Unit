import type {
  SuspiciousAttemptLog,
  TransactionActivityPoint,
  TransactionAttemptScenario,
  TransactionTrendTimeframe,
} from '../types/merchant';

export const TRANSACTION_TIMEFRAME_OPTIONS: Array<{
  id: TransactionTrendTimeframe;
  label: string;
}> = [
  { id: '24H', label: '24H' },
  { id: '7D', label: '7D' },
  { id: '30D', label: '30D' },
];

export const ATTEMPT_SCENARIO_OPTIONS: Array<{
  id: TransactionAttemptScenario;
  label: string;
  description: string;
}> = [
  {
    id: 'baseline',
    label: 'Normal Baseline',
    description: 'Typical daily payment flow with isolated low-severity flags',
  },
  {
    id: 'card_testing',
    label: 'Card-Testing Attempt',
    description: 'Automated small-ticket BIN enumeration burst on PayWay & MPGS',
  },
  {
    id: 'velocity_spike',
    label: 'Velocity Spike',
    description: 'Sudden >3.8x transaction surge against cross-border CyberSource rails',
  },
  {
    id: 'account_takeover',
    label: 'Credential Stuffing',
    description: 'Repeated off-hours session & OTP retry attempts across online hubs',
  },
];

function seededNoise(seed: number, index: number): number {
  const x = Math.sin((seed + 1) * 9301 + (index + 1) * 49297) * 233280;
  return x - Math.floor(x);
}

const LABELS_24H = [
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
];

const LABELS_7D = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const LABELS_30D = [
  'Nov 01',
  'Nov 03',
  'Nov 05',
  'Nov 07',
  'Nov 09',
  'Nov 11',
  'Nov 13',
  'Nov 15',
  'Nov 17',
  'Nov 19',
  'Nov 21',
  'Nov 23',
  'Nov 25',
  'Nov 27',
  'Nov 29',
];

const NORMAL_CURVE_24H = [
  920, 680, 540, 810, 1840, 2960, 3840, 3510, 3290, 4120, 3480, 2060,
];
const NORMAL_CURVE_7D = [14200, 15800, 16450, 15920, 18940, 21300, 17650];
const NORMAL_CURVE_30D = [
  13400, 14100, 14850, 15200, 14600, 16100, 17350, 16900, 17800, 18420,
  17950, 19100, 20450, 19800, 21120,
];

const SCENARIO_PROFILES: Record<
  TransactionAttemptScenario,
  {
    suspiciousBase: number;
    attemptMultiplier: number;
    spikeIndices24H: number[];
    spikeIndices7D: number[];
    spikeIndices30D: number[];
    reasons: string[];
  }
> = {
  baseline: {
    suspiciousBase: 38,
    attemptMultiplier: 1.35,
    spikeIndices24H: [3, 8],
    spikeIndices7D: [4],
    spikeIndices30D: [6, 12],
    reasons: [
      'Repeated same-amount QR polling',
      'Single-device multi-card fallback',
      'Minor geolocation mismatch',
    ],
  },
  card_testing: {
    suspiciousBase: 64,
    attemptMultiplier: 1.85,
    spikeIndices24H: [1, 2, 7],
    spikeIndices7D: [2, 5],
    spikeIndices30D: [4, 9, 13],
    reasons: [
      'Sequential BIN enumeration ($1.00 probes)',
      'Rapid CVV mismatch burst',
      'Unrecognized headless user-agent cluster',
    ],
  },
  velocity_spike: {
    suspiciousBase: 82,
    attemptMultiplier: 1.55,
    spikeIndices24H: [5, 6, 9],
    spikeIndices7D: [3, 4, 6],
    spikeIndices30D: [7, 10, 14],
    reasons: [
      'Velocity >3.8x 1h merchant baseline',
      'Cross-border 3DS fallback cluster',
      'High-ticket split-settlement pattern',
    ],
  },
  account_takeover: {
    suspiciousBase: 56,
    attemptMultiplier: 2.1,
    spikeIndices24H: [0, 1, 10, 11],
    spikeIndices7D: [1, 5],
    spikeIndices30D: [3, 8, 11],
    reasons: [
      'Off-hours credential & OTP retry flood',
      'New device fingerprint + payout edit attempt',
      'Tor/datacenter IP proxy concentration',
    ],
  },
};

export function buildTransactionTrendDataset(
  timeframe: TransactionTrendTimeframe,
  scenario: TransactionAttemptScenario,
  variationSeed = 0,
): TransactionActivityPoint[] {
  const profile = SCENARIO_PROFILES[scenario];
  const labels =
    timeframe === '24H'
      ? LABELS_24H
      : timeframe === '7D'
        ? LABELS_7D
        : LABELS_30D;
  const baseNormal =
    timeframe === '24H'
      ? NORMAL_CURVE_24H
      : timeframe === '7D'
        ? NORMAL_CURVE_7D
        : NORMAL_CURVE_30D;
  const spikeIndices =
    timeframe === '24H'
      ? profile.spikeIndices24H
      : timeframe === '7D'
        ? profile.spikeIndices7D
        : profile.spikeIndices30D;

  const scaleFactor = timeframe === '24H' ? 1 : 4.2;
  const shiftedSpike =
    variationSeed > 0
      ? (spikeIndices[0] + variationSeed) % labels.length
      : -1;

  return labels.map((label, idx) => {
    const nNoise = 0.9 + seededNoise(variationSeed, idx) * 0.22;
    const sNoise = 0.84 + seededNoise(variationSeed + 7, idx + 31) * 0.36;
    const isPrimarySpike =
      spikeIndices.includes(idx) || idx === shiftedSpike;
    const spikeFactor = isPrimarySpike
      ? idx === spikeIndices[0] || idx === shiftedSpike
        ? 3.45
        : 2.15
      : 1;

    const normalCount = Math.round(baseNormal[idx] * nNoise);
    const suspiciousCount = Math.max(
      12,
      Math.round(profile.suspiciousBase * scaleFactor * spikeFactor * sNoise),
    );
    const attemptCount = Math.max(
      suspiciousCount,
      Math.round(
        suspiciousCount *
          profile.attemptMultiplier *
          (0.92 + seededNoise(variationSeed + 19, idx + 61) * 0.24),
      ),
    );

    const normalTicketUsd = 26.5 + seededNoise(variationSeed + 3, idx) * 9;
    const suspiciousTicketUsd =
      scenario === 'card_testing'
        ? 4.2 + seededNoise(variationSeed + 11, idx) * 6
        : 145 + seededNoise(variationSeed + 13, idx) * 95;

    return {
      label,
      timestampLabel:
        timeframe === '24H' ? `Today ${label}` : `${label} (UTC+7)`,
      normalCount,
      suspiciousCount,
      attemptCount,
      normalVolumeUsd: Math.round(normalCount * normalTicketUsd),
      suspiciousVolumeUsd: Math.round(suspiciousCount * suspiciousTicketUsd),
      flaggedReason: isPrimarySpike
        ? profile.reasons[idx % profile.reasons.length]
        : undefined,
    };
  });
}

export interface TransactionTrendSummary {
  totalNormal: number;
  totalSuspicious: number;
  totalAttempts: number;
  suspiciousRatePct: number;
  blockEfficiencyPct: number;
  peakSuspiciousLabel: string;
  peakSuspiciousCount: number;
  peakFlaggedReason: string;
  normalVolumeUsd: number;
  suspiciousVolumeUsd: number;
}

export function computeTransactionTrendSummary(
  points: TransactionActivityPoint[],
): TransactionTrendSummary {
  if (points.length === 0) {
    return {
      totalNormal: 0,
      totalSuspicious: 0,
      totalAttempts: 0,
      suspiciousRatePct: 0,
      blockEfficiencyPct: 0,
      peakSuspiciousLabel: '—',
      peakSuspiciousCount: 0,
      peakFlaggedReason: 'No active triggers',
      normalVolumeUsd: 0,
      suspiciousVolumeUsd: 0,
    };
  }

  let totalNormal = 0;
  let totalSuspicious = 0;
  let totalAttempts = 0;
  let normalVolumeUsd = 0;
  let suspiciousVolumeUsd = 0;
  let peak = points[0];

  for (const pt of points) {
    totalNormal += pt.normalCount;
    totalSuspicious += pt.suspiciousCount;
    totalAttempts += pt.attemptCount;
    normalVolumeUsd += pt.normalVolumeUsd;
    suspiciousVolumeUsd += pt.suspiciousVolumeUsd;
    if (pt.suspiciousCount > peak.suspiciousCount) {
      peak = pt;
    }
  }

  const grandTotal = Math.max(1, totalNormal + totalSuspicious);
  const suspiciousRatePct = Number(
    ((totalSuspicious / grandTotal) * 100).toFixed(2),
  );
  const blockEfficiencyPct =
    totalAttempts > 0
      ? Math.min(
          99.4,
          Number(
            (
              ((totalAttempts - totalSuspicious * 0.22) / totalAttempts) *
              100
            ).toFixed(1),
          ),
        )
      : 0;

  return {
    totalNormal,
    totalSuspicious,
    totalAttempts,
    suspiciousRatePct,
    blockEfficiencyPct,
    peakSuspiciousLabel: peak.label,
    peakSuspiciousCount: peak.suspiciousCount,
    peakFlaggedReason: peak.flaggedReason ?? 'Elevated retry velocity',
    normalVolumeUsd,
    suspiciousVolumeUsd,
  };
}

export function buildAttemptMockupLogs(
  scenario: TransactionAttemptScenario,
  variationSeed = 0,
): SuspiciousAttemptLog[] {
  const templates: Record<
    TransactionAttemptScenario,
    Omit<SuspiciousAttemptLog, 'id'>[]
  > = {
    baseline: [
      {
        time: '06:18',
        rail: 'CyberSource',
        merchantName: 'MiMo cafe by S.KHUT',
        pattern: 'Velocity >3.8x 1h baseline',
        attemptCount: 44,
        outcome: 'Flagged',
        amountUsd: 18420,
      },
      {
        time: '05:54',
        rail: 'MPGS',
        merchantName: 'ABA PayWay Direct Hub',
        pattern: 'Cross-border 3DS fallback cluster',
        attemptCount: 28,
        outcome: 'Challenged',
        amountUsd: 6410,
      },
      {
        time: '04:40',
        rail: 'ABA KHQR',
        merchantName: 'QR MERCHANT',
        pattern: 'Repeated same-amount QR polling',
        attemptCount: 29,
        outcome: 'Blocked',
        amountUsd: 1450,
      },
      {
        time: '03:12',
        rail: 'PayWay API',
        merchantName: 'KHLORK CHANDY',
        pattern: 'Unverified webhook origin IP',
        attemptCount: 16,
        outcome: 'Blocked',
        amountUsd: 890,
      },
    ],
    card_testing: [
      {
        time: '02:14',
        rail: 'PayWay API',
        merchantName: 'ABA PayWay Direct Hub',
        pattern: 'Sequential BIN enumeration ($1.00 probes)',
        attemptCount: 312,
        outcome: 'Blocked',
        amountUsd: 312,
      },
      {
        time: '02:09',
        rail: 'MPGS',
        merchantName: 'MiMo cafe by S.KHUT',
        pattern: 'Rapid CVV mismatch burst (4111xx)',
        attemptCount: 184,
        outcome: 'Blocked',
        amountUsd: 920,
      },
      {
        time: '14:22',
        rail: 'CyberSource',
        merchantName: 'ABA PayWay Direct Hub',
        pattern: 'Headless checkout script pattern',
        attemptCount: 96,
        outcome: 'Challenged',
        amountUsd: 4820,
      },
      {
        time: '13:50',
        rail: 'PayWay API',
        merchantName: 'Chandy Express Stall',
        pattern: 'Disposable card prefix velocity',
        attemptCount: 71,
        outcome: 'Flagged',
        amountUsd: 1640,
      },
    ],
    velocity_spike: [
      {
        time: '18:05',
        rail: 'CyberSource',
        merchantName: 'ABA PayWay Direct Hub',
        pattern: 'Velocity >4.6x 1h baseline',
        attemptCount: 248,
        outcome: 'Flagged',
        amountUsd: 42900,
      },
      {
        time: '12:34',
        rail: 'MPGS',
        merchantName: 'MiMo Bakery Annex',
        pattern: 'Cross-border high-ticket split',
        attemptCount: 119,
        outcome: 'Challenged',
        amountUsd: 26350,
      },
      {
        time: '10:48',
        rail: 'ABA KHQR',
        merchantName: 'QR MERCHANT',
        pattern: 'Concurrent multi-terminal QR loop',
        attemptCount: 84,
        outcome: 'Blocked',
        amountUsd: 7810,
      },
      {
        time: '09:15',
        rail: 'PayWay API',
        merchantName: 'MiMo cafe by S.KHUT',
        pattern: 'Burst checkout retries after timeout',
        attemptCount: 62,
        outcome: 'Flagged',
        amountUsd: 5490,
      },
    ],
    account_takeover: [
      {
        time: '01:42',
        rail: 'PayWay API',
        merchantName: 'ABA PayWay Direct Hub',
        pattern: 'Off-hours credential & OTP retry flood',
        attemptCount: 418,
        outcome: 'Blocked',
        amountUsd: 12400,
      },
      {
        time: '00:55',
        rail: 'CyberSource',
        merchantName: 'MiMo cafe by S.KHUT',
        pattern: 'New device + payout account edit probe',
        attemptCount: 164,
        outcome: 'Blocked',
        amountUsd: 19800,
      },
      {
        time: '22:18',
        rail: 'MPGS',
        merchantName: 'MiMo Bakery Annex',
        pattern: 'Datacenter proxy cluster (AS14061)',
        attemptCount: 132,
        outcome: 'Challenged',
        amountUsd: 8940,
      },
      {
        time: '20:41',
        rail: 'ABA KHQR',
        merchantName: 'KHLORK CHANDY',
        pattern: 'Token replay from stale session',
        attemptCount: 53,
        outcome: 'Blocked',
        amountUsd: 2150,
      },
    ],
  };

  return templates[scenario].map((item, idx) => {
    const multiplier =
      variationSeed === 0
        ? 1
        : 0.85 + seededNoise(variationSeed + 5, idx + 11) * 0.45;
    const adjustedCount = Math.max(8, Math.round(item.attemptCount * multiplier));
    const adjustedAmount = Math.max(
      120,
      Math.round(item.amountUsd * multiplier),
    );
    return {
      ...item,
      id: `ATT-${9401 + idx + variationSeed * 10}`,
      attemptCount: adjustedCount,
      amountUsd: adjustedAmount,
    };
  });
}

export interface CustomTransactionAttemptInput {
  id: string;
  slotLabel: string;
  merchantName: string;
  rail: SuspiciousAttemptLog['rail'];
  pattern: string;
  normalCount: number;
  suspiciousCount: number;
  attemptCount: number;
  amountUsd: number;
  outcome: SuspiciousAttemptLog['outcome'];
}

export function mergeCustomInputsIntoTrend(
  basePoints: TransactionActivityPoint[],
  baseLogs: SuspiciousAttemptLog[],
  customInputs: CustomTransactionAttemptInput[],
): {
  points: TransactionActivityPoint[];
  logs: SuspiciousAttemptLog[];
} {
  if (customInputs.length === 0) {
    return { points: basePoints, logs: baseLogs };
  }

  const nextPoints = basePoints.map((pt) => ({ ...pt }));
  const customLogs: SuspiciousAttemptLog[] = [];

  for (const entry of customInputs) {
    const targetIdx = nextPoints.findIndex((p) => p.label === entry.slotLabel);
    if (targetIdx !== -1) {
      const target = nextPoints[targetIdx];
      target.normalCount += Math.max(0, Math.round(entry.normalCount));
      target.suspiciousCount += Math.max(0, Math.round(entry.suspiciousCount));
      target.attemptCount += Math.max(0, Math.round(entry.attemptCount));
      target.suspiciousVolumeUsd += Math.max(0, Math.round(entry.amountUsd));
      target.flaggedReason = entry.pattern.trim() || target.flaggedReason;
    }

    customLogs.push({
      id: entry.id,
      time: entry.slotLabel,
      rail: entry.rail,
      merchantName: entry.merchantName.trim() || 'Custom Merchant',
      pattern: entry.pattern.trim() || 'Manual risk entry',
      attemptCount: Math.max(0, Math.round(entry.attemptCount)),
      outcome: entry.outcome,
      amountUsd: Math.max(0, Math.round(entry.amountUsd)),
    });
  }

  return {
    points: nextPoints,
    logs: [...customLogs, ...baseLogs],
  };
}

