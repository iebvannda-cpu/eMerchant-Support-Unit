import { useId, useState, type FormEvent, type PointerEvent } from 'react';
import { ArrowRight, ChevronDown, Plus, RefreshCw, X } from 'lucide-react';
import type {
  PaymentRailId,
  SuspiciousAttemptLog,
  TransactionActivityPoint,
  TransactionAttemptScenario,
  TransactionTrendTimeframe,
} from '../types/merchant';
import { formatUsdCompact } from '../utils/operationsLogic';
import { getThemeChartPalette, type ThemeMode } from '../utils/themeLogic';
import {
  ATTEMPT_SCENARIO_OPTIONS,
  computeTransactionTrendSummary,
  TRANSACTION_TIMEFRAME_OPTIONS,
  type CustomTransactionAttemptInput,
} from '../utils/transactionTrendLogic';
import { LiquidGlassButton } from './LiquidGlassButton';

interface TransactionActivityTrendChartProps {
  points: TransactionActivityPoint[];
  attemptLogs?: SuspiciousAttemptLog[];
  timeframe: TransactionTrendTimeframe;
  scenario: TransactionAttemptScenario;
  theme?: ThemeMode;
  compact?: boolean;
  merchantNames?: string[];
  customInputCount?: number;
  onChangeTimeframe: (timeframe: TransactionTrendTimeframe) => void;
  onChangeScenario: (scenario: TransactionAttemptScenario) => void;
  onRegenerateMockup: () => void;
  onAddCustomInput?: (input: Omit<CustomTransactionAttemptInput, 'id'>) => void;
  onClearCustomInputs?: () => void;
  onOpenMonitoring?: () => void;
}

type SeriesKey = 'normal' | 'suspicious' | 'attempts';
type ScaleMode = 'dual' | 'shared';

interface MappedPoint {
  x: number;
  y: number;
  value: number;
}

function catmullRomSegments(pts: MappedPoint[]) {
  return pts.slice(0, -1).map((p1, i) => {
    const p0 = pts[i - 1] ?? p1;
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    return {
      p1,
      p2,
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    };
  });
}

function traceSmoothLine(pts: MappedPoint[]): string {
  if (pts.length === 0) return '';
  let d = `M${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (const g of catmullRomSegments(pts)) {
    d += ` C${g.c1.x.toFixed(2)} ${g.c1.y.toFixed(2)} ${g.c2.x.toFixed(2)} ${g.c2.y.toFixed(2)} ${g.p2.x.toFixed(2)} ${g.p2.y.toFixed(2)}`;
  }
  return d;
}

function traceSmoothArea(pts: MappedPoint[], baselineY: number): string {
  if (pts.length === 0) return '';
  const line = traceSmoothLine(pts);
  const last = pts[pts.length - 1];
  const first = pts[0];
  return `${line} L${last.x.toFixed(2)} ${baselineY.toFixed(2)} L${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

function formatCompactCount(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

function niceCeil(maxVal: number): number {
  if (maxVal <= 10) return 10;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const norm = maxVal / magnitude;
  const step = norm <= 1.2 ? 1.2 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 5 ? 5 : 10;
  return Math.ceil(step * magnitude);
}

export function TransactionActivityTrendChart({
  points,
  attemptLogs = [],
  timeframe,
  scenario,
  theme = 'dark',
  compact = false,
  merchantNames = ['ABA PayWay Direct Hub', 'MiMo cafe by S.KHUT', 'QR MERCHANT', 'KHLORK CHANDY'],
  customInputCount = 0,
  onChangeTimeframe,
  onChangeScenario,
  onRegenerateMockup,
  onAddCustomInput,
  onClearCustomInputs,
  onOpenMonitoring,
}: TransactionActivityTrendChartProps) {
  const uid = useId().replace(/:/g, '');
  const palette = getThemeChartPalette(theme);
  const [scaleMode, setScaleMode] = useState<ScaleMode>('dual');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    normal: true,
    suspicious: true,
    attempts: true,
  });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showInputPanel, setShowInputPanel] = useState(false);
  const [slotLabel, setSlotLabel] = useState(() => points[0]?.label ?? '');
  const [merchantName, setMerchantName] = useState(() => merchantNames[0] ?? 'ABA PayWay Direct Hub');
  const [rail, setRail] = useState<PaymentRailId>('PayWay API');
  const [normalInput, setNormalInput] = useState('320');
  const [suspiciousInput, setSuspiciousInput] = useState('95');
  const [attemptInput, setAttemptInput] = useState('140');
  const [amountInput, setAmountInput] = useState('4200');
  const [patternInput, setPatternInput] = useState('Repeated velocity burst');
  const [outcomeInput, setOutcomeInput] = useState<SuspiciousAttemptLog['outcome']>('Blocked');

  const resolvedSlot = points.some((p) => p.label === slotLabel)
    ? slotLabel
    : (points[0]?.label ?? '');

  const handleSubmitCustomEntry = (e: FormEvent) => {
    e.preventDefault();
    if (!onAddCustomInput || !resolvedSlot) return;
    onAddCustomInput({
      slotLabel: resolvedSlot,
      merchantName,
      rail,
      pattern: patternInput.trim() || 'Manual risk entry',
      normalCount: Math.max(0, Number.parseInt(normalInput, 10) || 0),
      suspiciousCount: Math.max(0, Number.parseInt(suspiciousInput, 10) || 0),
      attemptCount: Math.max(0, Number.parseInt(attemptInput, 10) || 0),
      amountUsd: Math.max(0, Number.parseInt(amountInput, 10) || 0),
      outcome: outcomeInput,
    });
  };

  const normalColor = theme === 'dark' ? '#9be92b' : '#16a34a';
  const normalInk = theme === 'dark' ? '#9be92b' : '#15803d';
  const suspiciousColor = theme === 'dark' ? '#f43f5e' : '#dc2626';
  const suspiciousInk = theme === 'dark' ? '#fb7185' : '#dc2626';
  const attemptColor = theme === 'dark' ? '#f59e0b' : '#d97706';
  const attemptInk = theme === 'dark' ? '#fbbf24' : '#b45309';

  const summary = computeTransactionTrendSummary(points);
  const scenarioMeta =
    ATTEMPT_SCENARIO_OPTIONS.find((s) => s.id === scenario) ??
    ATTEMPT_SCENARIO_OPTIONS[0];

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const resetSeries = () => {
    setVisibleSeries({ normal: true, suspicious: true, attempts: true });
  };

  const anySeriesVisible =
    visibleSeries.normal || visibleSeries.suspicious || visibleSeries.attempts;

  // SVG layout math
  const chartW = 920;
  const chartH = 250;
  const padLeft = 52;
  const padRight = scaleMode === 'dual' ? 52 : 24;
  const padTop = 18;
  const padBottom = 30;
  const usableW = chartW - padLeft - padRight;
  const usableH = chartH - padTop - padBottom;
  const baselineY = padTop + usableH;

  const rawMaxNormal = Math.max(10, ...points.map((p) => p.normalCount));
  const rawMaxRisk = Math.max(
    10,
    ...points.map((p) => Math.max(p.suspiciousCount, p.attemptCount)),
  );
  const maxShared = niceCeil(Math.max(rawMaxNormal, rawMaxRisk));
  const maxNormalAxis = scaleMode === 'dual' ? niceCeil(rawMaxNormal * 1.08) : maxShared;
  const maxRiskAxis = scaleMode === 'dual' ? niceCeil(rawMaxRisk * 1.12) : maxShared;

  const normalPts: MappedPoint[] = points.map((pt, idx) => {
    const x =
      points.length > 1
        ? padLeft + (idx / (points.length - 1)) * usableW
        : padLeft + usableW / 2;
    const y = baselineY - (pt.normalCount / maxNormalAxis) * usableH;
    return { x, y, value: pt.normalCount };
  });

  const suspiciousPts: MappedPoint[] = points.map((pt, idx) => {
    const x = normalPts[idx]?.x ?? padLeft;
    const y = baselineY - (pt.suspiciousCount / maxRiskAxis) * usableH;
    return { x, y, value: pt.suspiciousCount };
  });

  const attemptPts: MappedPoint[] = points.map((pt, idx) => {
    const x = normalPts[idx]?.x ?? padLeft;
    const y = baselineY - (pt.attemptCount / maxRiskAxis) * usableH;
    return { x, y, value: pt.attemptCount };
  });

  const peakSuspiciousIdx = points.reduce(
    (bestIdx, pt, idx, arr) =>
      pt.suspiciousCount > arr[bestIdx].suspiciousCount ? idx : bestIdx,
    0,
  );

  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < points.length
      ? hoveredIdx
      : null;
  const activePoint = activeIdx !== null ? points[activeIdx] : null;

  const handlePointerScrub = (e: PointerEvent<SVGSVGElement>) => {
    if (points.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / (rect.width || 1)) * chartW;
    const clampedRatio = Math.min(
      1,
      Math.max(0, (relX - padLeft) / (usableW || 1)),
    );
    const nearest = Math.round(clampedRatio * (points.length - 1));
    setHoveredIdx(nearest);
  };

  const gridLevels = [0, 0.25, 0.5, 0.75, 1];

  return (
    <section
      aria-label="Normal versus suspicious activity transaction trend"
      className="glass-card p-5 space-y-4"
    >
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-[var(--text-primary)] tracking-tight">
              Normal vs. Suspicious Activity Trend
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {scenarioMeta.label} · {scenarioMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Timeframe Segmented Control */}
          <div className="snail-btn-wrap shrink-0">
            <div
              role="group"
              aria-label="Timeframe window"
              className="snail-btn snail-segment-group"
            >
              {TRANSACTION_TIMEFRAME_OPTIONS.map((opt) => {
                const active = timeframe === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTimeframe(opt.id)}
                    aria-pressed={active}
                    className="snail-segment-btn"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>

          {/* Scale Mode Segmented Control */}
          <div className="snail-btn-wrap shrink-0">
            <div
              role="group"
              aria-label="Chart axis scale mode"
              className="snail-btn snail-segment-group"
            >
              <button
                type="button"
                onClick={() => setScaleMode('dual')}
                aria-pressed={scaleMode === 'dual'}
                className="snail-segment-btn"
              >
                Dual Axis
              </button>
              <button
                type="button"
                onClick={() => setScaleMode('shared')}
                aria-pressed={scaleMode === 'shared'}
                className="snail-segment-btn"
              >
                Shared Scale
              </button>
            </div>
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>

          {/* Mockup Attempt Scenario Selector */}
          <label className="sr-only" htmlFor={`scenario-select-${uid}`}>
            Attempt mockup scenario
          </label>
          <div className="snail-btn-wrap shrink-0">
            <select
              id={`scenario-select-${uid}`}
              value={scenario}
              onChange={(e) =>
                onChangeScenario(e.target.value as TransactionAttemptScenario)
              }
              className="snail-btn snail-select"
            >
              {ATTEMPT_SCENARIO_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 z-10"
              aria-hidden="true"
            />
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>

          <LiquidGlassButton
            size="sm"
            onClick={onRegenerateMockup}
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
            <span>Simulate Attempt</span>
          </LiquidGlassButton>

          {!compact && onAddCustomInput && (
            <LiquidGlassButton
              size="sm"
              accent={showInputPanel ? 'lime' : 'neutral'}
              ariaPressed={showInputPanel}
              onClick={() => setShowInputPanel((prev) => !prev)}
            >
              {showInputPanel ? (
                <X className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              )}
              <span>Input Data</span>
            </LiquidGlassButton>
          )}

          {compact && onOpenMonitoring && (
            <LiquidGlassButton
              size="sm"
              onClick={onOpenMonitoring}
            >
              <span className="text-[var(--accent-cyan-ink)]">Volume &amp; Risk</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
            </LiquidGlassButton>
          )}
        </div>
      </div>

      {/* Inline Transaction & Attempt Data Input Form (Volume & Risk) */}
      {!compact && onAddCustomInput && showInputPanel && (
        <form
          onSubmit={handleSubmitCustomEntry}
          aria-label="Transaction comparison and attempt mockup input"
          className="pt-4 border-t border-[var(--border-default)] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Add Transaction &amp; Suspicious Attempt Entry
            </h3>
            {customInputCount > 0 && onClearCustomInputs && (
              <button
                type="button"
                onClick={onClearCustomInputs}
                className="glass-capsule-btn glass-capsule-btn-rose px-3 py-1 text-xs font-semibold"
              >
                Clear {customInputCount} custom entry(ies)
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-2.5 items-end">
            <div>
              <label
                htmlFor={`slot-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Time Slot
              </label>
              <select
                id={`slot-${uid}`}
                value={resolvedSlot}
                onChange={(e) => setSlotLabel(e.target.value)}
                className="glass-input-pill w-full h-9 px-3 text-xs"
              >
                {points.map((pt, idx) => (
                  <option key={`${pt.label}-${idx}`} value={pt.label}>
                    {pt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-2 lg:col-span-2">
              <label
                htmlFor={`merchant-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Merchant
              </label>
              <select
                id={`merchant-${uid}`}
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                className="glass-input-pill w-full h-9 px-3 text-xs"
              >
                {Array.from(new Set(merchantNames)).map((name, idx) => (
                  <option key={`${name}-${idx}`} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`rail-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Rail
              </label>
              <select
                id={`rail-${uid}`}
                value={rail}
                onChange={(e) => setRail(e.target.value as PaymentRailId)}
                className="glass-input-pill w-full h-9 px-3 text-xs"
              >
                <option value="ABA KHQR">ABA KHQR</option>
                <option value="PayWay API">PayWay API</option>
                <option value="CyberSource">CyberSource</option>
                <option value="MPGS">MPGS</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`normal-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Normal Tx
              </label>
              <input
                id={`normal-${uid}`}
                type="number"
                min={0}
                value={normalInput}
                onChange={(e) => setNormalInput(e.target.value)}
                className="glass-input-pill w-full h-9 px-3 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor={`suspicious-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Suspicious
              </label>
              <input
                id={`suspicious-${uid}`}
                type="number"
                min={0}
                value={suspiciousInput}
                onChange={(e) => setSuspiciousInput(e.target.value)}
                className="glass-input-pill w-full h-9 px-3 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor={`attempts-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Attempts
              </label>
              <input
                id={`attempts-${uid}`}
                type="number"
                min={0}
                value={attemptInput}
                onChange={(e) => setAttemptInput(e.target.value)}
                className="glass-input-pill w-full h-9 px-3 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor={`amount-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Exposure ($)
              </label>
              <input
                id={`amount-${uid}`}
                type="number"
                min={0}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="glass-input-pill w-full h-9 px-3 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor={`outcome-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Outcome
              </label>
              <select
                id={`outcome-${uid}`}
                value={outcomeInput}
                onChange={(e) =>
                  setOutcomeInput(e.target.value as SuspiciousAttemptLog['outcome'])
                }
                className="glass-input-pill w-full h-9 px-3 text-xs"
              >
                <option value="Blocked">Blocked</option>
                <option value="Challenged">Challenged</option>
                <option value="Flagged">Flagged</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="flex-1">
              <label
                htmlFor={`pattern-${uid}`}
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
              >
                Detected Pattern / Trigger Note
              </label>
              <input
                id={`pattern-${uid}`}
                type="text"
                value={patternInput}
                onChange={(e) => setPatternInput(e.target.value)}
                placeholder="e.g. Sequential BIN probes or velocity spike"
                className="glass-input-pill w-full h-9 px-3.5 text-xs"
              />
            </div>
            <LiquidGlassButton
              type="submit"
              size="sm"
              accent="lime"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              <span className="font-bold">Add to Trend</span>
            </LiquidGlassButton>
          </div>
        </form>
      )}

      {/* Hairline Summary Strip (No inner card sandwiches) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-[var(--border-default)]">
        <div>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            Normal Transactions
          </p>
          <p
            className="text-xl font-extrabold tabular-nums mt-0.5"
            style={{ color: normalInk }}
          >
            {summary.totalNormal.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatUsdCompact(summary.normalVolumeUsd)} cleared flow
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            Suspicious Activity
          </p>
          <p
            className="text-xl font-extrabold tabular-nums mt-0.5"
            style={{ color: suspiciousInk }}
          >
            {summary.totalSuspicious.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {summary.suspiciousRatePct}% of transaction stream
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            Suspicious Attempts
          </p>
          <p
            className="text-xl font-extrabold tabular-nums mt-0.5"
            style={{ color: attemptInk }}
          >
            {summary.totalAttempts.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {summary.blockEfficiencyPct}% auto-challenged / blocked
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">
            Peak Anomaly Slot
          </p>
          <p className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
            {summary.peakSuspiciousLabel}{' '}
            <span
              className="text-sm font-bold"
              style={{ color: suspiciousInk }}
            >
              ({summary.peakSuspiciousCount.toLocaleString()})
            </span>
          </p>
          <p className="text-[11px] text-[var(--text-muted)] truncate">
            {summary.peakFlaggedReason}
          </p>
        </div>
      </div>

      {/* Legend Controls + Anchored Bucket Readout */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-3 border-t border-[var(--border-default)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="snail-btn-wrap shrink-0">
            <button
              type="button"
              onClick={() => toggleSeries('normal')}
              aria-pressed={visibleSeries.normal}
              className="snail-btn snail-legend-pill"
            >
              <span className="snail-btn-inner">
                <span
                  className="w-4 h-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: normalColor }}
                  aria-hidden="true"
                />
                <span>Normal Tx</span>
              </span>
            </button>
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>

          <div className="snail-btn-wrap shrink-0">
            <button
              type="button"
              onClick={() => toggleSeries('suspicious')}
              aria-pressed={visibleSeries.suspicious}
              className="snail-btn snail-legend-pill"
            >
              <span className="snail-btn-inner">
                <span
                  className="w-4 h-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: suspiciousColor }}
                  aria-hidden="true"
                />
                <span>Suspicious Activity</span>
              </span>
            </button>
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>

          <div className="snail-btn-wrap shrink-0">
            <button
              type="button"
              onClick={() => toggleSeries('attempts')}
              aria-pressed={visibleSeries.attempts}
              className="snail-btn snail-legend-pill"
            >
              <span className="snail-btn-inner">
                <span
                  className="w-4 border-t-2 border-dashed shrink-0"
                  style={{ borderColor: attemptColor }}
                  aria-hidden="true"
                />
                <span>Blocked Attempts</span>
              </span>
            </button>
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>
        </div>

        <div className="text-xs tabular-nums text-[var(--text-muted)] flex flex-wrap items-center gap-2 min-h-[24px]">
          {activePoint ? (
            <>
              <span className="font-bold text-[var(--text-primary)]">
                {activePoint.timestampLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span style={{ color: normalInk }} className="font-semibold">
                Normal {activePoint.normalCount.toLocaleString()}
              </span>
              <span aria-hidden="true">·</span>
              <span style={{ color: suspiciousInk }} className="font-semibold">
                Suspicious {activePoint.suspiciousCount.toLocaleString()}
              </span>
              <span aria-hidden="true">·</span>
              <span style={{ color: attemptInk }} className="font-semibold">
                Attempts {activePoint.attemptCount.toLocaleString()}
              </span>
              {activePoint.flaggedReason && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--text-secondary)]">
                    {activePoint.flaggedReason}
                  </span>
                </>
              )}
            </>
          ) : (
            <span>
              Hover or drag across timeline to inspect transaction counts ·{' '}
              {scaleMode === 'dual'
                ? 'Left axis: Normal · Right axis: Suspicious & Attempts'
                : 'Unified scale'}
            </span>
          )}
        </div>
      </div>

      {/* Main SVG Line Graphic */}
      {!anySeriesVisible ? (
        <div className="py-14 text-center space-y-2 border border-dashed border-[var(--border-default)] rounded-lg">
          <p className="text-xs text-[var(--text-muted)]">
            All comparison series are hidden.
          </p>
          <LiquidGlassButton
            size="sm"
            onClick={resetSeries}
          >
            <span>Restore All Series</span>
          </LiquidGlassButton>
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full h-64 overflow-visible cursor-crosshair touch-pan-y select-none"
            role="img"
            aria-label="Trending line chart comparing normal transactions versus suspicious activity and blocked attempts"
            onPointerMove={handlePointerScrub}
            onPointerDown={handlePointerScrub}
            onPointerLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient
                id={`normalGrad-${uid}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={normalColor}
                  stopOpacity={theme === 'dark' ? '0.20' : '0.16'}
                />
                <stop offset="100%" stopColor={normalColor} stopOpacity="0" />
              </linearGradient>

              <linearGradient
                id={`suspiciousGrad-${uid}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={suspiciousColor}
                  stopOpacity={theme === 'dark' ? '0.24' : '0.18'}
                />
                <stop
                  offset="100%"
                  stopColor={suspiciousColor}
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Axis Ticks */}
            {gridLevels.map((lvl) => {
              const y = baselineY - lvl * usableH;
              const leftVal = maxNormalAxis * lvl;
              const rightVal = maxRiskAxis * lvl;
              return (
                <g key={lvl}>
                  <line
                    x1={padLeft}
                    x2={chartW - padRight}
                    y1={y}
                    y2={y}
                    stroke={palette.track}
                    strokeWidth="1"
                    strokeDasharray={lvl === 0 ? undefined : '3 4'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fill={visibleSeries.normal ? normalInk : palette.mutedText}
                    className="text-[10px] font-mono tabular-nums"
                  >
                    {formatCompactCount(leftVal)}
                  </text>
                  {scaleMode === 'dual' && (
                    <text
                      x={chartW - padRight + 8}
                      y={y + 3.5}
                      textAnchor="start"
                      fill={
                        visibleSeries.suspicious
                          ? suspiciousInk
                          : attemptInk
                      }
                      className="text-[10px] font-mono tabular-nums"
                    >
                      {formatCompactCount(rightVal)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Peak Anomaly Vertical Reference */}
            {visibleSeries.suspicious &&
              suspiciousPts[peakSuspiciousIdx] && (
                <g>
                  <line
                    x1={suspiciousPts[peakSuspiciousIdx].x}
                    x2={suspiciousPts[peakSuspiciousIdx].x}
                    y1={padTop}
                    y2={baselineY}
                    stroke={suspiciousColor}
                    strokeOpacity="0.3"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                </g>
              )}

            {/* Area Fills */}
            {visibleSeries.normal && normalPts.length > 1 && (
              <path
                d={traceSmoothArea(normalPts, baselineY)}
                fill={`url(#normalGrad-${uid})`}
              />
            )}
            {visibleSeries.suspicious && suspiciousPts.length > 1 && (
              <path
                d={traceSmoothArea(suspiciousPts, baselineY)}
                fill={`url(#suspiciousGrad-${uid})`}
              />
            )}

            {/* Trend Lines */}
            {visibleSeries.normal && normalPts.length > 1 && (
              <path
                d={traceSmoothLine(normalPts)}
                fill="none"
                stroke={normalColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {visibleSeries.attempts && attemptPts.length > 1 && (
              <path
                d={traceSmoothLine(attemptPts)}
                fill="none"
                stroke={attemptColor}
                strokeWidth="2"
                strokeDasharray="6 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {visibleSeries.suspicious && suspiciousPts.length > 1 && (
              <path
                d={traceSmoothLine(suspiciousPts)}
                fill="none"
                stroke={suspiciousColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Data Node Markers & X-Axis Labels */}
            {points.map((pt, idx) => {
              const showEveryOther = points.length > 12 && idx % 2 === 1;
              const isActive = activeIdx === idx;
              const isPeak = idx === peakSuspiciousIdx;
              const nx = normalPts[idx].x;

              return (
                <g key={`${pt.label}-${idx}`}>
                  {(!showEveryOther || isActive) && (
                    <text
                      x={nx}
                      y={chartH - 8}
                      textAnchor="middle"
                      fill={
                        isActive ? palette.primaryText : palette.mutedText
                      }
                      className={`text-[10px] font-mono tabular-nums ${
                        isActive ? 'font-bold' : ''
                      }`}
                    >
                      {pt.label}
                    </text>
                  )}

                  {visibleSeries.normal && (isActive || isPeak) && (
                    <circle
                      cx={normalPts[idx].x}
                      cy={normalPts[idx].y}
                      r={isActive ? 4.5 : 3}
                      fill={normalColor}
                      stroke={palette.surfaceBg}
                      strokeWidth="1.5"
                    />
                  )}

                  {visibleSeries.attempts && isActive && (
                    <circle
                      cx={attemptPts[idx].x}
                      cy={attemptPts[idx].y}
                      r={4}
                      fill={attemptColor}
                      stroke={palette.surfaceBg}
                      strokeWidth="1.5"
                    />
                  )}

                  {visibleSeries.suspicious && (isActive || isPeak) && (
                    <circle
                      cx={suspiciousPts[idx].x}
                      cy={suspiciousPts[idx].y}
                      r={isActive ? 5 : 4}
                      fill={suspiciousColor}
                      stroke={palette.surfaceBg}
                      strokeWidth="1.5"
                    />
                  )}
                </g>
              );
            })}

            {/* Active Scrub Crosshair */}
            {activeIdx !== null && normalPts[activeIdx] && (
              <line
                x1={normalPts[activeIdx].x}
                x2={normalPts[activeIdx].x}
                y1={padTop}
                y2={baselineY}
                stroke={palette.primaryText}
                strokeOpacity="0.28"
                strokeWidth="1"
              />
            )}
          </svg>
        </div>
      )}

      {/* Attempt Mockup Data Table (rendered in full Volume & Risk workspace) */}
      {!compact && attemptLogs.length > 0 && (
        <div className="pt-4 border-t border-[var(--border-default)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Attempt Mockup Feed
            </h3>
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {attemptLogs.length} simulated clusters · {scenarioMeta.label}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-[11px] font-semibold text-[var(--text-muted)]">
                  <th className="py-2 pr-3 whitespace-nowrap">Attempt ID</th>
                  <th className="py-2 px-3 whitespace-nowrap">Time</th>
                  <th className="py-2 px-3 whitespace-nowrap">Merchant</th>
                  <th className="py-2 px-3 whitespace-nowrap">Rail</th>
                  <th className="py-2 px-3">Detected Pattern</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">
                    Attempts
                  </th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">
                    Exposure
                  </th>
                  <th className="py-2 pl-3 text-right whitespace-nowrap">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)] text-xs">
                {attemptLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-[var(--hover-row)] transition-colors"
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                      {log.id}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {log.time}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {log.merchantName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[var(--accent-cyan-ink)] whitespace-nowrap">
                      {log.rail}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                      {log.pattern}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                      {log.attemptCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                      ${log.amountUsd.toLocaleString()}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      <span
                        className="glass-badge bg-white/10"
                        style={{
                          color:
                            log.outcome === 'Blocked'
                              ? suspiciousInk
                              : log.outcome === 'Challenged'
                                ? attemptInk
                                : palette.cyanInk,
                        }}
                      >
                        <span className="glass-dot" aria-hidden="true" />
                        <span>{log.outcome}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
