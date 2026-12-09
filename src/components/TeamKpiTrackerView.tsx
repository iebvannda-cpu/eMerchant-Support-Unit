import { useId, useMemo, useState, type PointerEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarRange,
  FolderKanban,
  Layers,
  ListChecks,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import type { SupportKeyTicket, TeamKpiUnit } from '../types/merchant';
import {
  buildStaffKpiTrendDataset,
  computeTargetVsActualKpiComparison,
  computeTeamKpiCardMetrics,
  computeTeamKpiLeaderboard,
  type StaffTrendTimeframe,
} from '../utils/operationsLogic';
import { getThemeChartPalette, type ThemeMode } from '../utils/themeLogic';

interface TeamKpiTrackerViewProps {
  units: TeamKpiUnit[];
  keyTickets?: SupportKeyTicket[];
  theme?: ThemeMode;
  onAdjustPoints: (unitId: string, delta: number) => void;
}

const TARGET_BENCHMARK_PRESETS = [85, 90, 95, 100] as const;

const STAFF_TREND_TIMEFRAMES: Array<{
  id: StaffTrendTimeframe;
  label: string;
}> = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom' },
];

function buildSmoothLinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  let d = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function buildSmoothAreaPath(
  points: Array<{ x: number; y: number }>,
  baselineY: number,
): string {
  if (points.length === 0) return '';
  const line = buildSmoothLinePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line} L${last.x.toFixed(2)} ${baselineY.toFixed(2)} L${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

function niceAxisCeil(maxVal: number): number {
  if (maxVal <= 4) return 4;
  if (maxVal <= 8) return 8;
  if (maxVal <= 12) return 12;
  if (maxVal <= 20) return 20;
  return Math.ceil(maxVal / 4) * 4;
}

const RATING_STYLE: Record<string, string> = {
  Elite: 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/40',
  Exceeds: 'bg-sky-500/15 text-[var(--accent-cyan-ink)] border-sky-500/40',
  'On Target':
    'bg-amber-500/15 text-[var(--accent-amber-ink)] border-amber-500/40',
  'Needs Focus':
    'bg-pink-500/15 text-[var(--accent-pink-ink)] border-pink-500/40',
};

function formatSignedPct(value: number): string {
  if (value > 0) return `+${value.toFixed(1)}%`;
  return `${value.toFixed(1)}%`;
}

export function TeamKpiTrackerView({
  units,
  keyTickets = [],
  theme = 'dark',
  onAdjustPoints,
}: TeamKpiTrackerViewProps) {
  const uid = useId().replace(/:/g, '');
  const chartPalette = getThemeChartPalette(theme);
  const [targetKpiPct, setTargetKpiPct] = useState<number>(95);
  const [trendTimeframe, setTrendTimeframe] =
    useState<StaffTrendTimeframe>('day');
  const [customStartDate, setCustomStartDate] = useState<string>('2026-11-08');
  const [customEndDate, setCustomEndDate] = useState<string>('2026-12-07');
  const [trendSeed, setTrendSeed] = useState<number>(0);
  const [focusedStaffId, setFocusedStaffId] = useState<string>('ALL');
  const [showAllStaffCurves, setShowAllStaffCurves] = useState<boolean>(true);
  const [showTargetCurve, setShowTargetCurve] = useState<boolean>(true);
  const [showOverSlaCurve, setShowOverSlaCurve] = useState<boolean>(true);
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);

  const leaderboard = computeTeamKpiLeaderboard(units);
  const metrics = computeTeamKpiCardMetrics(units, keyTickets);
  const comparison = computeTargetVsActualKpiComparison(units, targetKpiPct);
  const staffTrend = useMemo(
    () =>
      buildStaffKpiTrendDataset({
        units,
        timeframe: trendTimeframe,
        customStart: customStartDate,
        customEnd: customEndDate,
        variationSeed: trendSeed,
      }),
    [units, trendTimeframe, customStartDate, customEndDate, trendSeed],
  );

  // Palette colors matching the dual-axis spline area chart aesthetic
  const actualGreen = theme === 'dark' ? '#9be92b' : '#16a34a';
  const actualGreenInk = theme === 'dark' ? '#9be92b' : '#15803d';
  const targetAmber = theme === 'dark' ? '#f59e0b' : '#d97706';
  const targetAmberInk = theme === 'dark' ? '#fbbf24' : '#b45309';
  const overSlaRed = theme === 'dark' ? '#f43f5e' : '#dc2626';
  const overSlaRedInk = theme === 'dark' ? '#fb7185' : '#dc2626';

  // Resolve primary wave series (All 5 Staffs composite or focused single staff)
  const focusedStaff =
    focusedStaffId === 'ALL'
      ? null
      : (staffTrend.series.find((s) => s.staffId === focusedStaffId) ?? null);
  const primaryActualValues = focusedStaff
    ? focusedStaff.values
    : staffTrend.teamAvgValues;
  const primaryOverSlaValues = focusedStaff
    ? focusedStaff.overSlaValues
    : staffTrend.totalOverSlaValues;
  const primaryPeakOverSlaIdx = primaryOverSlaValues.reduce(
    (best, val, idx, arr) => (val > arr[best] ? idx : best),
    0,
  );

  // Dual-axis spline SVG geometry matching the reference picture
  const lineW = 920;
  const lineH = 256;
  const linePadL = 48;
  const linePadR = 48;
  const linePadT = 18;
  const linePadB = 32;
  const linePlotW = lineW - linePadL - linePadR;
  const linePlotH = lineH - linePadT - linePadB;
  const lineBaselineY = linePadT + linePlotH;
  const gridLevels = [0, 0.25, 0.5, 0.75, 1];

  const maxOverSlaAxis = niceAxisCeil(
    Math.max(4, ...primaryOverSlaValues) * 1.15,
  );

  const xForTrendIdx = (idx: number) => {
    const total = staffTrend.labels.length;
    if (total <= 1) return linePadL + linePlotW / 2;
    return linePadL + (idx / (total - 1)) * linePlotW;
  };
  const yForKpiPct = (pct: number) => {
    const clamped = Math.min(100, Math.max(0, pct));
    return lineBaselineY - (clamped / 100) * linePlotH;
  };
  const yForOverSla = (count: number) => {
    const clamped = Math.min(maxOverSlaAxis, Math.max(0, count));
    return lineBaselineY - (clamped / maxOverSlaAxis) * linePlotH;
  };

  const primaryActualPts = primaryActualValues.map((val, idx) => ({
    x: xForTrendIdx(idx),
    y: yForKpiPct(val),
  }));
  const primaryOverSlaPts = primaryOverSlaValues.map((val, idx) => ({
    x: xForTrendIdx(idx),
    y: yForOverSla(val),
  }));
  const targetBenchmarkPts = staffTrend.labels.map((_, idx) => ({
    x: xForTrendIdx(idx),
    y: yForKpiPct(targetKpiPct),
  }));

  const inspectedIdx =
    hoveredTrendIdx !== null && hoveredTrendIdx < staffTrend.labels.length
      ? hoveredTrendIdx
      : primaryPeakOverSlaIdx;

  const checkpointActualPct = primaryActualValues[inspectedIdx] ?? 0;
  const checkpointOverSla = primaryOverSlaValues[inspectedIdx] ?? 0;
  const checkpointVariancePct =
    Math.round((checkpointActualPct - targetKpiPct) * 10) / 10;
  const checkpointAttainmentPct =
    targetKpiPct > 0
      ? Math.round((checkpointActualPct / targetKpiPct) * 1000) / 10
      : 100;
  const checkpointMetCount = staffTrend.series.filter(
    (s) => (s.values[inspectedIdx] ?? s.latestScore) >= targetKpiPct,
  ).length;
  const checkpointTargetStatus =
    checkpointVariancePct > 0
      ? 'Above Target'
      : checkpointVariancePct === 0
        ? 'On Target'
        : 'Below Target';

  const handleTrendPointerScrub = (e: PointerEvent<SVGSVGElement>) => {
    if (staffTrend.labels.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / (rect.width || 1)) * lineW;
    const ratio = Math.min(1, Math.max(0, (relX - linePadL) / (linePlotW || 1)));
    const nearest = Math.round(ratio * (staffTrend.labels.length - 1));
    setHoveredTrendIdx(nearest);
  };

  return (
    <div className="space-y-4">
      {/* Single-line 6-card KPI summary strip */}
      <section
        aria-label="Team KPI score and SLA summary"
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3"
      >
        {/* Card 1: Total Score & Number Category */}
        <div className="glass-card p-3.5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
              Score &amp; Category
            </span>
            <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-lime-ink)] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5">
            <div className="min-w-0">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Total Score
              </span>
              <p className="text-base font-extrabold text-[var(--accent-lime-ink)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.category.totalScore.toLocaleString()}
                <span className="text-[10px] font-semibold text-[var(--text-muted)] ml-0.5">
                  pts
                </span>
              </p>
            </div>
            <div className="min-w-0 border-l border-[var(--border-default)] pl-2">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Category
              </span>
              <p className="text-base font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.category.activeCount}
                <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                  /{metrics.category.catalogCount}
                </span>
              </p>
            </div>
          </div>

          <p
            className="text-[10px] text-[var(--text-muted)] mt-2.5 pt-2 border-t border-[var(--border-default)] truncate tabular-nums"
            title={
              metrics.category.activeCount > 0
                ? `Top: ${metrics.category.topName} · ${metrics.category.topScore} pts (${metrics.category.topCount})`
                : 'No categorized tickets'
            }
          >
            {metrics.category.activeCount > 0 ? (
              <>
                Top:{' '}
                <span className="font-semibold text-[var(--text-secondary)]">
                  {metrics.category.topName}
                </span>
              </>
            ) : (
              'No categories logged'
            )}
          </p>
        </div>

        {/* Card 2: Total Score & Number Sub-Category */}
        <div className="glass-card p-3.5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
              Score &amp; Sub-Category
            </span>
            <Layers className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5">
            <div className="min-w-0">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Total Score
              </span>
              <p className="text-base font-extrabold text-[var(--accent-cyan-ink)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.subCategory.totalScore.toLocaleString()}
                <span className="text-[10px] font-semibold text-[var(--text-muted)] ml-0.5">
                  pts
                </span>
              </p>
            </div>
            <div className="min-w-0 border-l border-[var(--border-default)] pl-2">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Sub-Cat
              </span>
              <p className="text-base font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.subCategory.activeCount}
                <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                  /{metrics.subCategory.catalogCount}
                </span>
              </p>
            </div>
          </div>

          <p
            className="text-[10px] text-[var(--text-muted)] mt-2.5 pt-2 border-t border-[var(--border-default)] truncate tabular-nums"
            title={
              metrics.subCategory.activeCount > 0
                ? `Top: ${metrics.subCategory.topName} · ${metrics.subCategory.topScore} pts (${metrics.subCategory.topCount})`
                : 'No sub-categories logged'
            }
          >
            {metrics.subCategory.activeCount > 0 ? (
              <>
                Top:{' '}
                <span className="font-semibold text-[var(--text-secondary)]">
                  {metrics.subCategory.topName}
                </span>
              </>
            ) : (
              'No sub-categories logged'
            )}
          </p>
        </div>

        {/* Card 3: Total Score & Number of ITEMS */}
        <div className="glass-card p-3.5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
              Score &amp; ITEMS
            </span>
            <ListChecks className="w-3.5 h-3.5 text-[var(--accent-amber-ink)] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5">
            <div className="min-w-0">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Total Score
              </span>
              <p className="text-base font-extrabold text-[var(--accent-amber-ink)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.items.totalScore.toLocaleString()}
                <span className="text-[10px] font-semibold text-[var(--text-muted)] ml-0.5">
                  pts
                </span>
              </p>
            </div>
            <div className="min-w-0 border-l border-[var(--border-default)] pl-2">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                ITEMS
              </span>
              <p className="text-base font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.items.loggedCount.toLocaleString()}
                <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                  /{metrics.items.catalogCount}
                </span>
              </p>
            </div>
          </div>

          <p
            className="text-[10px] text-[var(--text-muted)] mt-2.5 pt-2 border-t border-[var(--border-default)] truncate tabular-nums"
            title={
              metrics.items.loggedCount > 0
                ? `Top: ${metrics.items.topName} · ${metrics.items.topScore} pts`
                : 'No items logged'
            }
          >
            {metrics.items.loggedCount > 0 ? (
              <>
                Top:{' '}
                <span className="font-semibold text-[var(--text-secondary)]">
                  {metrics.items.topName}
                </span>
              </>
            ) : (
              'No items logged'
            )}
          </p>
        </div>

        {/* Card 4: Top Staff Score & Number */}
        <div className="glass-card p-3.5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
              Top Staff Score
            </span>
            <UserCheck className="w-3.5 h-3.5 text-[var(--accent-lime-ink)] shrink-0" />
          </div>

          <div className="mt-2 min-w-0">
            <p
              className="text-xs font-bold text-[var(--text-primary)] truncate"
              title={metrics.topStaff?.staffName ?? 'No Staff Logged'}
            >
              {metrics.topStaff?.staffName ?? 'No Staff Logged'}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5 tabular-nums whitespace-nowrap">
              <span className="text-base font-extrabold text-[var(--accent-lime-ink)]">
                {metrics.topStaff?.totalScore.toLocaleString() ?? 0}
                <span className="text-[10px] font-semibold text-[var(--text-muted)] ml-0.5">
                  pts
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                · {metrics.topStaff?.ticketCount.toLocaleString() ?? 0} items
              </span>
            </div>
          </div>

          <p className="text-[10px] text-[var(--text-muted)] mt-2.5 pt-2 border-t border-[var(--border-default)] truncate tabular-nums">
            {metrics.topStaff
              ? `Base ${metrics.topStaff.baseScore} + ${metrics.topStaff.slaBonus} SLA · ${metrics.totalStaffCount} staff`
              : 'Log tickets to rank staff'}
          </p>
        </div>

        {/* Card 5: Score + SLA Bonus */}
        <div className="glass-card p-3.5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
              Score + SLA Bonus
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5">
            <div className="min-w-0">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Score + SLA
              </span>
              <p className="text-base font-extrabold text-[var(--accent-cyan-ink)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.scorePlusSla.combinedTotalScore.toLocaleString()}
                <span className="text-[10px] font-semibold text-[var(--text-muted)] ml-0.5">
                  pts
                </span>
              </p>
            </div>
            <div className="min-w-0 border-l border-[var(--border-default)] pl-2">
              <span className="text-[10px] text-[var(--text-muted)] block truncate">
                Avg KPI
              </span>
              <p className="text-base font-extrabold text-[var(--accent-lime-ink)] tabular-nums mt-0.5 whitespace-nowrap">
                {metrics.scorePlusSla.avgCompletionPct}%
              </p>
            </div>
          </div>

          <p className="text-[10px] text-[var(--text-muted)] mt-2.5 pt-2 border-t border-[var(--border-default)] truncate tabular-nums">
            Base {metrics.scorePlusSla.cappedBaseTotal} +{' '}
            <span className="font-semibold text-[var(--accent-cyan-ink)]">
              {metrics.scorePlusSla.totalSlaBonus} SLA
            </span>
          </p>
        </div>

        {/* Card 6: Top Over SLA Staff */}
        <div className="glass-card p-3.5 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
              Top Over SLA Staff
            </span>
            <AlertTriangle
              className={`w-3.5 h-3.5 shrink-0 ${
                metrics.topOverSlaStaff
                  ? 'text-[var(--accent-pink-ink)]'
                  : 'text-[var(--accent-lime-ink)]'
              }`}
            />
          </div>

          <div className="mt-2 min-w-0">
            <p
              className="text-xs font-bold text-[var(--text-primary)] truncate"
              title={metrics.topOverSlaStaff?.staffName ?? 'All On Track'}
            >
              {metrics.topOverSlaStaff?.staffName ?? 'All On Track'}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5 tabular-nums whitespace-nowrap">
              <span
                className={`text-base font-extrabold ${
                  metrics.topOverSlaStaff
                    ? 'text-[var(--accent-pink-ink)]'
                    : 'text-[var(--accent-lime-ink)]'
                }`}
              >
                {metrics.topOverSlaStaff?.overSlaCount.toLocaleString() ?? 0}
                <span className="text-[10px] font-semibold text-[var(--text-muted)] ml-0.5">
                  Over
                </span>
              </span>
              {metrics.topOverSlaStaff && (
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  / {metrics.topOverSlaStaff.ticketCount} items
                </span>
              )}
            </div>
          </div>

          <p className="text-[10px] text-[var(--text-muted)] mt-2.5 pt-2 border-t border-[var(--border-default)] truncate tabular-nums">
            {metrics.topOverSlaStaff
              ? `${metrics.totalOverSlaTickets} overdue · ${metrics.overSlaStaffCount} staff`
              : 'Zero overdue SLA breaches'}
          </p>
        </div>
      </section>

      {/* Target KPI vs Actual KPI Comparison (%) */}
      <section
        aria-label="Target KPI versus Actual KPI percentage comparison"
        className="glass-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-default)]">
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--accent-cyan-ink)] shrink-0" />
              <span>Target KPI vs Actual KPI Comparison (%)</span>
            </h2>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Compare each operational unit&apos;s actual KPI achievement
              against the active target benchmark
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
              Target Benchmark
            </span>
            <div
              role="group"
              aria-label="Select target KPI benchmark percentage"
              className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[var(--bg-control)] border border-[var(--border-default)]"
            >
              {TARGET_BENCHMARK_PRESETS.map((preset) => {
                const active = targetKpiPct === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTargetKpiPct(preset)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {preset}%
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Summary comparison metrics strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="min-w-0">
            <span className="text-[11px] text-[var(--text-muted)] block">
              Target KPI
            </span>
            <p className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
              {comparison.targetPct.toFixed(1)}%
            </p>
            <span className="text-[11px] text-[var(--text-muted)]">
              Active benchmark ceiling
            </span>
          </div>

          <div className="min-w-0 sm:border-l sm:border-[var(--border-default)] sm:pl-4">
            <span className="text-[11px] text-[var(--text-muted)] block">
              Actual KPI
            </span>
            <p className="text-xl font-extrabold text-[var(--accent-lime-ink)] tabular-nums mt-0.5">
              {comparison.overallActualPct.toFixed(1)}%
            </p>
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Across {comparison.totalUnits} operational units
            </span>
          </div>

          <div className="min-w-0 sm:border-l sm:border-[var(--border-default)] sm:pl-4">
            <span className="text-[11px] text-[var(--text-muted)] block">
              Variance (Actual − Target)
            </span>
            <p
              className={`text-xl font-extrabold tabular-nums mt-0.5 ${
                comparison.overallVariancePct >= 0
                  ? 'text-[var(--accent-lime-ink)]'
                  : 'text-[var(--accent-pink-ink)]'
              }`}
            >
              {formatSignedPct(comparison.overallVariancePct)}
            </p>
            <span className="text-[11px] text-[var(--text-secondary)] font-medium">
              {comparison.overallStatus}
            </span>
          </div>

          <div className="min-w-0 sm:border-l sm:border-[var(--border-default)] sm:pl-4">
            <span className="text-[11px] text-[var(--text-muted)] block">
              Target Attainment
            </span>
            <p className="text-xl font-extrabold text-[var(--accent-cyan-ink)] tabular-nums mt-0.5">
              {comparison.overallAchievementPct.toFixed(1)}%
            </p>
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {comparison.unitsMeetingTarget} of {comparison.totalUnits} units
              met target
            </span>
          </div>
        </div>
      </section>

      {/* 5-Staff KPI Performance Trend vs Target KPI (Dual-Axis Smooth Area Spline) */}
      <section
        aria-label="5-Staff KPI trending line chart comparing with Target KPI"
        className="glass-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-default)]">
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent-lime-ink)] shrink-0" />
              <span>5-Staff KPI Trend vs Target KPI</span>
            </h2>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {staffTrend.rangeCaption} ·{' '}
              {focusedStaff
                ? `Focused: ${focusedStaff.staffName} (${focusedStaff.unitName})`
                : 'Showing 5-Staff Composite & Individual Curves'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Day / Week / Monthly / Quarterly / Yearly / Custom filter bar */}
            <div
              role="group"
              aria-label="Filter staff trend by timeframe"
              className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[var(--bg-control)] border border-[var(--border-default)] overflow-x-auto max-w-full"
            >
              {STAFF_TREND_TIMEFRAMES.map((tf) => {
                const active = trendTimeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => {
                      setTrendTimeframe(tf.id);
                      setHoveredTrendIdx(null);
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setTrendSeed((prev) => prev + 1)}
              title="Generate fresh 5-staff mockup trend curve"
              className="glass-capsule-btn px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Mockup</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Selector + Compare Target KPI Benchmark */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
              <CalendarRange className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
              <span>Date Range</span>
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>From</span>
              <input
                type="date"
                aria-label="Custom trend start date"
                value={customStartDate}
                onChange={(e) => {
                  setCustomStartDate(e.target.value);
                  setTrendTimeframe('custom');
                  setHoveredTrendIdx(null);
                }}
                className="h-8 px-2.5 rounded-lg bg-[var(--bg-control)] border border-[var(--border-default)] text-xs font-medium text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[var(--accent-cyan-ink)]"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>To</span>
              <input
                type="date"
                aria-label="Custom trend end date"
                value={customEndDate}
                onChange={(e) => {
                  setCustomEndDate(e.target.value);
                  setTrendTimeframe('custom');
                  setHoveredTrendIdx(null);
                }}
                className="h-8 px-2.5 rounded-lg bg-[var(--bg-control)] border border-[var(--border-default)] text-xs font-medium text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[var(--accent-cyan-ink)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
              Compare Target KPI
            </span>
            <div
              role="group"
              aria-label="Target KPI benchmark for staff trend"
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--bg-control)] border border-[var(--border-default)]"
            >
              {TARGET_BENCHMARK_PRESETS.map((preset) => {
                const active = targetKpiPct === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTargetKpiPct(preset)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--accent-amber-ink)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {preset}%
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 5-Staff Selector Strip (All 5 Staffs + Individual Staff Focus) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <button
            type="button"
            onClick={() => setFocusedStaffId('ALL')}
            aria-pressed={focusedStaffId === 'ALL'}
            className={`text-left px-3 py-2 rounded-xl border transition-colors min-w-0 ${
              focusedStaffId === 'ALL'
                ? 'bg-[var(--bg-surface)] border-[var(--accent-lime-ink)] shadow-sm'
                : 'bg-[var(--bg-control)]/55 border-[var(--border-default)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                All 5 Staffs
              </span>
              <span
                className="text-xs font-extrabold tabular-nums shrink-0"
                style={{ color: actualGreenInk }}
              >
                {(staffTrend.teamAvgValues[inspectedIdx] ?? 0).toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-1.5 mt-1 text-[10px] tabular-nums">
              <span className="text-[var(--text-muted)] truncate">
                {checkpointMetCount}/5 met
              </span>
              <span
                className="font-semibold shrink-0"
                style={{ color: overSlaRedInk }}
              >
                {staffTrend.totalOverSlaValues[inspectedIdx] ?? 0} over
              </span>
            </div>
          </button>

          {staffTrend.series.map((s) => {
            const active = focusedStaffId === s.staffId;
            const pointScore = s.values[inspectedIdx] ?? s.latestScore;
            const vsTarget = Math.round((pointScore - targetKpiPct) * 10) / 10;
            const meetsTarget = vsTarget >= 0;
            return (
              <button
                key={s.staffId}
                type="button"
                onClick={() =>
                  setFocusedStaffId((prev) =>
                    prev === s.staffId ? 'ALL' : s.staffId,
                  )
                }
                aria-pressed={active}
                className={`text-left px-3 py-2 rounded-xl border transition-colors min-w-0 ${
                  active
                    ? 'bg-[var(--bg-surface)] border-[var(--accent-lime-ink)] shadow-sm'
                    : 'bg-[var(--bg-control)]/55 border-[var(--border-default)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {s.staffName}
                    </span>
                  </span>
                  <span className="text-xs font-extrabold tabular-nums text-[var(--text-primary)] shrink-0">
                    {pointScore.toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-1 text-[10px] tabular-nums">
                  <span className="text-[var(--text-muted)] truncate">
                    {s.overSlaValues[inspectedIdx] ?? 0} over SLA
                  </span>
                  <span
                    className={`font-bold shrink-0 ${
                      meetsTarget
                        ? 'text-[var(--accent-lime-ink)]'
                        : 'text-[var(--accent-pink-ink)]'
                    }`}
                  >
                    {formatSignedPct(vsTarget)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Series Legend Controls + Live Scrub Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: actualGreenInk }}>
              <span
                className="w-3 h-0.5 rounded-full inline-block"
                style={{ backgroundColor: actualGreen }}
              />
              {focusedStaff ? `${focusedStaff.staffName} KPI %` : 'Actual Staff KPI %'}
            </span>

            <button
              type="button"
              onClick={() => setShowTargetCurve((prev) => !prev)}
              aria-pressed={showTargetCurve}
              className={`inline-flex items-center gap-1.5 font-semibold transition-opacity ${
                showTargetCurve ? 'opacity-100' : 'opacity-40'
              }`}
              style={{ color: targetAmberInk }}
            >
              <span
                className="w-3.5 border-t-2 border-dashed inline-block"
                style={{ borderColor: targetAmber }}
              />
              Target KPI ({targetKpiPct}%)
            </button>

            <button
              type="button"
              onClick={() => setShowOverSlaCurve((prev) => !prev)}
              aria-pressed={showOverSlaCurve}
              className={`inline-flex items-center gap-1.5 font-semibold transition-opacity ${
                showOverSlaCurve ? 'opacity-100' : 'opacity-40'
              }`}
              style={{ color: overSlaRedInk }}
            >
              <span
                className="w-3 h-0.5 rounded-full inline-block"
                style={{ backgroundColor: overSlaRed }}
              />
              Over SLA Cases
            </button>

            {focusedStaffId === 'ALL' && (
              <button
                type="button"
                onClick={() => setShowAllStaffCurves((prev) => !prev)}
                aria-pressed={showAllStaffCurves}
                className={`inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] transition-opacity ${
                  showAllStaffCurves ? 'opacity-100' : 'opacity-45'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] inline-block" />
                5-Staff Curves
              </button>
            )}
          </div>

          <div className="text-[11px] tabular-nums text-[var(--text-muted)] flex flex-wrap items-center gap-2">
            <span className="font-bold text-[var(--text-primary)]">
              {staffTrend.labels[inspectedIdx] ?? '—'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold" style={{ color: actualGreenInk }}>
              Actual {checkpointActualPct.toFixed(1)}%
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold" style={{ color: targetAmberInk }}>
              Target {targetKpiPct}% ({formatSignedPct(checkpointVariancePct)} ·{' '}
              {checkpointTargetStatus})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold" style={{ color: overSlaRedInk }}>
              Over SLA {checkpointOverSla}
            </span>
            <span aria-hidden="true">·</span>
            <span>{checkpointAttainmentPct.toFixed(1)}% attain.</span>
          </div>
        </div>

        {/* Dual-Axis Smooth Area-Spline SVG Chart (matching reference picture) */}
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${lineW} ${lineH}`}
            className="w-full h-64 overflow-visible cursor-crosshair touch-pan-y select-none"
            role="img"
            aria-label="Smooth area spline chart comparing 5-staff actual KPI percentage, dashed Target KPI line, and Over-SLA cases"
            onPointerMove={handleTrendPointerScrub}
            onPointerDown={handleTrendPointerScrub}
            onPointerLeave={() => setHoveredTrendIdx(null)}
          >
            <defs>
              <linearGradient
                id={`staffActualGrad-${uid}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={actualGreen}
                  stopOpacity={theme === 'dark' ? '0.22' : '0.16'}
                />
                <stop offset="100%" stopColor={actualGreen} stopOpacity="0" />
              </linearGradient>

              <linearGradient
                id={`staffOverSlaGrad-${uid}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={overSlaRed}
                  stopOpacity={theme === 'dark' ? '0.24' : '0.18'}
                />
                <stop offset="100%" stopColor={overSlaRed} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Dotted Horizontal Gridlines + Dual Left (Green KPI %) & Right (Red Over SLA) Axes */}
            {gridLevels.map((lvl) => {
              const y = lineBaselineY - lvl * linePlotH;
              const leftPctVal = Math.round(lvl * 100);
              const rightSlaVal = Math.round(lvl * maxOverSlaAxis);
              return (
                <g key={lvl}>
                  <line
                    x1={linePadL}
                    x2={lineW - linePadR}
                    y1={y}
                    y2={y}
                    stroke={chartPalette.track}
                    strokeWidth="1"
                    strokeDasharray={lvl === 0 ? undefined : '3 4'}
                  />
                  <text
                    x={linePadL - 10}
                    y={y + 3.5}
                    textAnchor="end"
                    fill={actualGreenInk}
                    className="text-[10px] font-mono tabular-nums"
                  >
                    {leftPctVal}%
                  </text>
                  {showOverSlaCurve && (
                    <text
                      x={lineW - linePadR + 10}
                      y={y + 3.5}
                      textAnchor="start"
                      fill={overSlaRedInk}
                      className="text-[10px] font-mono tabular-nums"
                    >
                      {rightSlaVal}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Peak Over-SLA Vertical Pale-Red Dashed Marker (like 02:00 in reference picture) */}
            {showOverSlaCurve && primaryOverSlaPts[primaryPeakOverSlaIdx] && (
              <line
                x1={primaryOverSlaPts[primaryPeakOverSlaIdx].x}
                x2={primaryOverSlaPts[primaryPeakOverSlaIdx].x}
                y1={linePadT}
                y2={lineBaselineY}
                stroke={overSlaRed}
                strokeOpacity="0.32"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
            )}

            {/* Smooth Gradient Area Fills */}
            {primaryActualPts.length > 1 && (
              <path
                d={buildSmoothAreaPath(primaryActualPts, lineBaselineY)}
                fill={`url(#staffActualGrad-${uid})`}
              />
            )}
            {showOverSlaCurve && primaryOverSlaPts.length > 1 && (
              <path
                d={buildSmoothAreaPath(primaryOverSlaPts, lineBaselineY)}
                fill={`url(#staffOverSlaGrad-${uid})`}
              />
            )}

            {/* Subtle 5 Individual Staff Splines when viewing All 5 Staffs */}
            {focusedStaffId === 'ALL' &&
              showAllStaffCurves &&
              staffTrend.series.map((s) => {
                const pts = s.values.map((val, idx) => ({
                  x: xForTrendIdx(idx),
                  y: yForKpiPct(val),
                }));
                return (
                  <path
                    key={`curve-${s.staffId}`}
                    d={buildSmoothLinePath(pts)}
                    fill="none"
                    stroke={s.color}
                    strokeOpacity={theme === 'dark' ? '0.45' : '0.38'}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

            {/* Primary Green Actual KPI Smooth Spline */}
            {primaryActualPts.length > 1 && (
              <path
                d={buildSmoothLinePath(primaryActualPts)}
                fill="none"
                stroke={actualGreen}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Dashed Amber/Orange Target KPI Line */}
            {showTargetCurve && targetBenchmarkPts.length > 1 && (
              <path
                d={buildSmoothLinePath(targetBenchmarkPts)}
                fill="none"
                stroke={targetAmber}
                strokeWidth="2.1"
                strokeDasharray="6 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Crimson Over-SLA Smooth Spline */}
            {showOverSlaCurve && primaryOverSlaPts.length > 1 && (
              <path
                d={buildSmoothLinePath(primaryOverSlaPts)}
                fill="none"
                stroke={overSlaRed}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Active Scrub Vertical Crosshair */}
            {hoveredTrendIdx !== null && primaryActualPts[hoveredTrendIdx] && (
              <line
                x1={primaryActualPts[hoveredTrendIdx].x}
                x2={primaryActualPts[hoveredTrendIdx].x}
                y1={linePadT}
                y2={lineBaselineY}
                stroke={chartPalette.primaryText}
                strokeOpacity="0.28"
                strokeWidth="1"
              />
            )}

            {/* X-Axis Monospace Labels & Clean White-Ringed Marker Dots ONLY on Peak / Active Point */}
            {staffTrend.labels.map((label, idx) => {
              const x = xForTrendIdx(idx);
              const isActive = hoveredTrendIdx === idx;
              const isPeak = idx === primaryPeakOverSlaIdx;
              const showMarker = isActive || (hoveredTrendIdx === null && isPeak);
              return (
                <g key={`${label}-${idx}`}>
                  <text
                    x={x}
                    y={lineH - 8}
                    textAnchor="middle"
                    fill={
                      isActive
                        ? chartPalette.primaryText
                        : chartPalette.mutedText
                    }
                    className={`text-[10px] font-mono tabular-nums ${
                      isActive ? 'font-bold' : ''
                    }`}
                  >
                    {label}
                  </text>

                  {showMarker && primaryActualPts[idx] && (
                    <circle
                      cx={primaryActualPts[idx].x}
                      cy={primaryActualPts[idx].y}
                      r={isActive ? 4.5 : 3.5}
                      fill={actualGreen}
                      stroke={chartPalette.surfaceBg}
                      strokeWidth="1.75"
                    />
                  )}

                  {showTargetCurve && isActive && targetBenchmarkPts[idx] && (
                    <circle
                      cx={targetBenchmarkPts[idx].x}
                      cy={targetBenchmarkPts[idx].y}
                      r={4}
                      fill={targetAmber}
                      stroke={chartPalette.surfaceBg}
                      strokeWidth="1.75"
                    />
                  )}

                  {showOverSlaCurve && showMarker && primaryOverSlaPts[idx] && (
                    <circle
                      cx={primaryOverSlaPts[idx].x}
                      cy={primaryOverSlaPts[idx].y}
                      r={isActive ? 5 : 4.25}
                      fill={overSlaRed}
                      stroke={chartPalette.surfaceBg}
                      strokeWidth="1.75"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      <section className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-default)] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[var(--accent-amber-ink)]" />
            <span>5-Unit Performance &amp; Points Capping Leaderboard</span>
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Scores are capped at each unit&apos;s target ceiling before adding SLA bonuses
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--bg-thead)] border-b border-[var(--border-default)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Operational Sub-Unit</th>
                <th className="py-3 px-4">Lead / Staff</th>
                <th className="py-3 px-4">Score Breakdown</th>
                <th className="py-3 px-4">Effective Score</th>
                <th className="py-3 px-4">Leaderboard Rating</th>
                <th className="py-3 px-4 text-right">Adjust Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)] text-xs">
              {leaderboard.map(({ unit, score }, idx) => (
                <tr
                  key={unit.id}
                  className="hover:bg-[var(--hover-row)] transition-colors"
                >
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-extrabold tabular-nums ${
                        idx === 0
                          ? 'bg-[#9be92b] text-[#0b0c0e]'
                          : 'bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-default)]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-[var(--text-primary)]">
                      {unit.unitName}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Target: {unit.turnaroundTarget}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="text-[var(--text-secondary)] block">
                      {unit.lead}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Users className="w-3 h-3" />
                      {unit.headcount} members
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    <span className="text-[var(--text-primary)] font-semibold">
                      {score.rawPoints}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {' '}
                      → cap {unit.pointCap}
                    </span>
                    <span className="text-[var(--accent-cyan-ink)]">
                      {' '}
                      (+{unit.slaBonus} SLA)
                    </span>
                    {score.isCapped && (
                      <span className="ml-2 glass-badge bg-amber-500/15 text-[var(--accent-amber-ink)] text-[10px]">
                        <span className="glass-dot" aria-hidden="true" />
                        CAPPED
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-[var(--chart-track)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#84cc16] dark:bg-[#9be92b] transition-all duration-300"
                          style={{ width: `${score.completionPct}%` }}
                        />
                      </div>
                      <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                        {score.completionPct}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`glass-badge ${RATING_STYLE[score.rating]}`}>
                      <span className="glass-dot" aria-hidden="true" />
                      <Award className="w-3 h-3" />
                      {score.rating}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease points for ${unit.unitName}`}
                        onClick={() => onAdjustPoints(unit.id, -3)}
                        className="glass-capsule-btn p-2 text-[var(--text-secondary)]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Increase points for ${unit.unitName}`}
                        onClick={() => onAdjustPoints(unit.id, 3)}
                        className="glass-capsule-btn glass-capsule-btn-lime p-2"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
