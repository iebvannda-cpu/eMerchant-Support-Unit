import { useState, type PointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  Merchant,
  MerchantFilters,
  MerchantType,
  RegisterType,
} from '../types/merchant';
import {
  computeOutletTrend,
  computePortfolioKpis,
  computeSectorOutletBars,
  computeTopMerchantEntities,
  type ChartDatum,
} from '../utils/merchantLogic';
import {
  getThemeChartPalette,
  toReadableAccentText,
  type ThemeMode,
} from '../utils/themeLogic';

interface AnalyticsChartsProps {
  merchants: Merchant[];
  onboardingData: ChartDatum[];
  filters: MerchantFilters;
  theme?: ThemeMode;
  onToggleRegisterType: (reg: RegisterType) => void;
  onToggleCategory: (category: string) => void;
  onToggleMerchantType: (type: MerchantType) => void;
  onSelectMerchant: (merchant: Merchant) => void;
}

type TrendCoord = {
  label: string;
  value: number;
  displayValue: string;
  x: number;
  y: number;
};

function catmullRomSegments(pt: TrendCoord[]) {
  return pt.slice(0, -1).map((p1, i) => {
    const p0 = pt[i - 1] ?? p1;
    const p2 = pt[i + 1];
    const p3 = pt[i + 2] ?? p2;
    return {
      p1,
      p2,
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    };
  });
}

function traceCatmullRom(pt: TrendCoord[]) {
  if (pt.length === 0) return '';
  let d = `M${pt[0].x.toFixed(2)} ${pt[0].y.toFixed(2)}`;
  for (const g of catmullRomSegments(pt)) {
    d += ` C${g.c1.x.toFixed(2)} ${g.c1.y.toFixed(2)} ${g.c2.x.toFixed(2)} ${g.c2.y.toFixed(2)} ${g.p2.x.toFixed(2)} ${g.p2.y.toFixed(2)}`;
  }
  return d;
}

function evaluateCatmullRom(pt: TrendCoord[], u: number) {
  const seg = catmullRomSegments(pt);
  if (seg.length === 0) return pt[0] ?? { x: 0, y: 0 };
  const i = Math.min(seg.length - 1, Math.max(0, Math.floor(u)));
  const g = seg[i];
  const t = Math.min(1, Math.max(0, u - i));
  const m = 1 - t;
  return {
    x: m ** 3 * g.p1.x + 3 * m * m * t * g.c1.x + 3 * m * t * t * g.c2.x + t ** 3 * g.p2.x,
    y: m ** 3 * g.p1.y + 3 * m * m * t * g.c1.y + 3 * m * t * t * g.c2.y + t ** 3 * g.p2.y,
  };
}

export function AnalyticsCharts({
  merchants,
  onboardingData,
  filters,
  theme = 'dark',
  onToggleRegisterType,
  onToggleCategory,
  onToggleMerchantType,
  onSelectMerchant,
}: AnalyticsChartsProps) {
  const palette = getThemeChartPalette(theme);
  const [trendScrub, setTrendScrub] = useState<number | null>(null);
  const [hoveredChannel, setHoveredChannel] = useState<string | null>(null);
  const [hoveredType, setHoveredType] = useState<MerchantType | null>(null);
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);
  const kpis = computePortfolioKpis(merchants);
  const trendPoints = computeOutletTrend(merchants);
  const sectorBars = computeSectorOutletBars(merchants);
  const maxBarValue = Math.max(1, ...sectorBars.map((b) => b.value));
  const topEntities = computeTopMerchantEntities(merchants);

  // Precision concentric ring geometry (180x180 viewBox, uniform 10px stroke)
  const channelRingRadii = [74, 58, 42];
  const snapshotRingRadii = [74, 54];
  const maxChannelCount = Math.max(1, kpis.totalMerchants);
  const dialTicks = Array.from({ length: 12 }, (_, idx) => (idx * 30 * Math.PI) / 180);

  // Trend chart SVG coordinate mapping (smooth Catmull-Rom curve)
  const maxTrendVal = Math.max(1, ...trendPoints.map((p) => p.value));
  const chartW = 360;
  const chartH = 128;
  const padX = 24;
  const padTop = 26;
  const padBottom = 14;
  const usableW = chartW - padX * 2;
  const usableH = chartH - padTop - padBottom;

  const coords: TrendCoord[] = trendPoints.map((pt, idx) => {
    const x =
      trendPoints.length > 1
        ? padX + (idx / (trendPoints.length - 1)) * usableW
        : chartW / 2;
    const y = padTop + usableH - (pt.value / maxTrendVal) * usableH;
    return { ...pt, x, y };
  });

  const trendPath = traceCatmullRom(coords);
  const lastTrendIdx = Math.max(0, coords.length - 1);
  const activeScrub =
    trendScrub !== null && coords.length > 1
      ? Math.min(lastTrendIdx, Math.max(0, trendScrub))
      : null;
  const scrubDot =
    activeScrub !== null ? evaluateCatmullRom(coords, activeScrub) : null;
  const scrubNearest =
    activeScrub !== null ? coords[Math.round(activeScrub)] : null;
  const scrubValue =
    activeScrub !== null
      ? (() => {
          const lo = Math.floor(activeScrub);
          const hi = Math.min(lastTrendIdx, Math.ceil(activeScrub));
          const frac = activeScrub - lo;
          return coords[lo].value + (coords[hi].value - coords[lo].value) * frac;
        })()
      : null;

  const handleTrendScrub = (e: PointerEvent<SVGSVGElement>) => {
    if (coords.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / (rect.width || 1)) * chartW;
    const t = Math.min(1, Math.max(0, (relX - padX) / (usableW || 1)));
    setTrendScrub(t * lastTrendIdx);
  };

  return (
    <div className="space-y-4">
      {/* BAND 1: Symmetric 50/50 Split — Concentric Channel Split + Portfolio Snapshot */}
      <section
        aria-label="Channel split and portfolio snapshot"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* Left Card: Concentric Channel & Onboarding Split */}
        <div className="glass-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-secondary)]">
              Channel &amp; Onboarding Split
            </h2>
            <div className="flex items-center gap-2">
              {filters.registerType !== 'ALL' && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleRegisterType(filters.registerType as RegisterType)
                  }
                  className="glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-lime-ink)]"
                >
                  Clear ({filters.registerType})
                </button>
              )}
              <span className="glass-badge bg-white/10 text-[var(--text-muted)] tabular-nums">
                {kpis.totalMerchants} entities
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2 px-1 sm:px-3">
            {/* Triple Concentric Ring SVG */}
            <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
              <svg
                viewBox="0 0 180 180"
                className="w-44 h-44 -rotate-90 overflow-visible"
                role="img"
                aria-label="Concentric onboarding channel ring chart"
              >
                {/* Precision dial calibration ticks */}
                {dialTicks.map((angle, tIdx) => (
                  <line
                    key={tIdx}
                    x1={90 + Math.cos(angle) * 84}
                    y1={90 + Math.sin(angle) * 84}
                    x2={90 + Math.cos(angle) * 88}
                    y2={90 + Math.sin(angle) * 88}
                    stroke={palette.dialTick}
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                ))}

                {onboardingData.slice(0, 3).map((item, idx) => {
                  const r = channelRingRadii[idx];
                  const circ = 2 * Math.PI * r;
                  const ratio =
                    item.value > 0
                      ? Math.min(1, item.value / maxChannelCount)
                      : 0;
                  const targetOffset = circ * (1 - ratio);
                  const isActive =
                    hoveredChannel === item.key ||
                    filters.registerType === item.key;
                  const isDimmed = hoveredChannel
                    ? hoveredChannel !== item.key
                    : filters.registerType !== 'ALL' &&
                      filters.registerType !== item.key;

                  return (
                    <g
                      key={item.key}
                      className="cursor-pointer"
                      style={{
                        opacity: isDimmed ? 0.28 : 1,
                        transition: 'opacity 200ms ease',
                      }}
                      onMouseEnter={() => setHoveredChannel(item.key)}
                      onMouseLeave={() => setHoveredChannel(null)}
                      onClick={() =>
                        onToggleRegisterType(item.key as RegisterType)
                      }
                    >
                      <circle
                        cx="90"
                        cy="90"
                        r={r}
                        fill="none"
                        stroke={palette.track}
                        strokeWidth="10"
                      />
                      {ratio > 0 && (
                        <motion.circle
                          cx="90"
                          cy="90"
                          r={r}
                          fill="none"
                          stroke={item.color}
                          strokeLinecap="round"
                          strokeDasharray={circ}
                          initial={{ strokeDashoffset: circ, strokeWidth: 10 }}
                          animate={{
                            strokeDashoffset: targetOffset,
                            strokeWidth: isActive ? 12 : 10,
                          }}
                          transition={{
                            strokeDashoffset: {
                              duration: 0.95,
                              delay: idx * 0.11,
                              ease: [0.22, 1, 0.36, 1],
                            },
                            strokeWidth: {
                              type: 'spring',
                              stiffness: 360,
                              damping: 26,
                            },
                          }}
                          style={{
                            filter: isActive
                              ? `drop-shadow(0 0 8px ${item.color}66)`
                              : 'none',
                          }}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                <AnimatePresence mode="wait">
                  {(() => {
                    const activeItem = hoveredChannel
                      ? onboardingData.find((d) => d.key === hoveredChannel)
                      : null;
                    if (activeItem) {
                      const pct = Math.round(
                        (activeItem.value / maxChannelCount) * 100,
                      );
                      return (
                        <motion.div
                          key={activeItem.key}
                          initial={{ opacity: 0, scale: 0.88, y: 3 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.92, y: -3 }}
                          transition={{ duration: 0.16 }}
                          className="flex flex-col items-center"
                        >
                          <span
                            className="text-[9px] font-bold tracking-widest uppercase"
                            style={{ color: toReadableAccentText(activeItem.color, theme) }}
                          >
                            {activeItem.key}
                          </span>
                          <span className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                            {pct}%
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            {activeItem.value} of {kpis.totalMerchants}
                          </span>
                        </motion.div>
                      );
                    }
                    return (
                      <motion.div
                        key="kyc-rate"
                        initial={{ opacity: 0, scale: 0.88, y: 3 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.92, y: -3 }}
                        transition={{ duration: 0.16 }}
                        className="flex flex-col items-center"
                      >
                        <span className="text-[9px] font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                          KYC Rate
                        </span>
                        <span className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                          {kpis.verificationRate}%
                        </span>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>
            </div>

            {/* Vertical Bar Channel Legend */}
            <div className="flex-1 w-full space-y-2.5">
              {onboardingData.map((item) => {
                const isSelected = filters.registerType === item.key;
                const isHovered = hoveredChannel === item.key;
                const isDimmed = hoveredChannel
                  ? !isHovered
                  : filters.registerType !== 'ALL' && !isSelected;
                const pct = Math.round((item.value / maxChannelCount) * 100);
                const textInk = toReadableAccentText(item.color, theme);

                return (
                  <motion.button
                    key={item.key}
                    type="button"
                    onMouseEnter={() => setHoveredChannel(item.key)}
                    onMouseLeave={() => setHoveredChannel(null)}
                    onClick={() =>
                      onToggleRegisterType(item.key as RegisterType)
                    }
                    animate={{
                      x: isHovered ? 3 : 0,
                      opacity: isDimmed ? 0.42 : 1,
                    }}
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                    className={`w-full flex items-center gap-3 text-left rounded-2xl px-3 py-1.5 border transition-all duration-300 ${
                      isSelected || isHovered
                        ? 'bg-[var(--bg-control)] border-[var(--glass-border-strong)] shadow-sm'
                        : 'border-transparent hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <motion.span
                      className="w-1 h-9 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                      animate={{
                        scaleY: isHovered || isSelected ? 1.12 : 1,
                        boxShadow:
                          isHovered || isSelected
                            ? `0 0 10px ${item.color}88`
                            : 'none',
                      }}
                      transition={{ duration: 0.18 }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: textInk }}
                        >
                          {item.label}
                        </span>
                        <span
                          className="text-[11px] font-bold tabular-nums shrink-0"
                          style={{ color: textInk }}
                        >
                          {pct}%
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span className="text-lg font-extrabold text-[var(--text-primary)] tabular-nums leading-tight">
                          {item.value}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          / {kpis.totalMerchants} entities
                        </span>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Card: Portfolio Snapshot */}
        <div className="glass-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-secondary)]">
              Portfolio Snapshot
            </h2>
            <div className="flex items-center gap-2">
              {filters.merchantType !== 'ALL' && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleMerchantType(filters.merchantType as MerchantType)
                  }
                  className="glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-cyan-ink)]"
                >
                  Clear ({filters.merchantType})
                </button>
              )}
              <span
                data-testid="kpi-channel-split"
                className="glass-badge bg-white/10 text-[var(--text-muted)] tabular-nums"
              >
                {kpis.instorePct}% / {kpis.onlinePct}%
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2 px-1 sm:px-3">
            {/* Concentric Ring Gauge for In-store POS & Online Gateway */}
            <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
              <svg
                viewBox="0 0 180 180"
                className="w-44 h-44 -rotate-90 overflow-visible"
                role="img"
                aria-label="Portfolio snapshot channel ring chart"
              >
                {dialTicks.map((angle, tIdx) => (
                  <line
                    key={tIdx}
                    x1={90 + Math.cos(angle) * 84}
                    y1={90 + Math.sin(angle) * 84}
                    x2={90 + Math.cos(angle) * 88}
                    y2={90 + Math.sin(angle) * 88}
                    stroke={palette.dialTick}
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                ))}

                {[
                  {
                    key: 'In-store' as MerchantType,
                    label: 'In-store',
                    r: snapshotRingRadii[0],
                    pct: kpis.instorePct,
                    count: kpis.instoreCount,
                    color: '#9be92b',
                  },
                  {
                    key: 'Online' as MerchantType,
                    label: 'Online',
                    r: snapshotRingRadii[1],
                    pct: kpis.onlinePct,
                    count: kpis.onlineCount,
                    color: '#29c7f5',
                  },
                ].map((ring, idx) => {
                  const circ = 2 * Math.PI * ring.r;
                  const ratio = Math.min(1, Math.max(0, ring.pct / 100));
                  const targetOffset = circ * (1 - ratio);
                  const isActive =
                    hoveredType === ring.key ||
                    filters.merchantType === ring.key;
                  const isDimmed = hoveredType
                    ? hoveredType !== ring.key
                    : filters.merchantType !== 'ALL' &&
                      filters.merchantType !== ring.key;

                  return (
                    <g
                      key={ring.key}
                      className="cursor-pointer"
                      style={{
                        opacity: isDimmed ? 0.28 : 1,
                        transition: 'opacity 200ms ease',
                      }}
                      onMouseEnter={() => setHoveredType(ring.key)}
                      onMouseLeave={() => setHoveredType(null)}
                      onClick={() => onToggleMerchantType(ring.key)}
                    >
                      <circle
                        cx="90"
                        cy="90"
                        r={ring.r}
                        fill="none"
                        stroke={palette.track}
                        strokeWidth="10"
                      />
                      {ratio > 0 && (
                        <motion.circle
                          cx="90"
                          cy="90"
                          r={ring.r}
                          fill="none"
                          stroke={ring.color}
                          strokeLinecap="round"
                          strokeDasharray={circ}
                          initial={{ strokeDashoffset: circ, strokeWidth: 10 }}
                          animate={{
                            strokeDashoffset: targetOffset,
                            strokeWidth: isActive ? 12 : 10,
                          }}
                          transition={{
                            strokeDashoffset: {
                              duration: 0.95,
                              delay: 0.1 + idx * 0.14,
                              ease: [0.22, 1, 0.36, 1],
                            },
                            strokeWidth: {
                              type: 'spring',
                              stiffness: 360,
                              damping: 26,
                            },
                          }}
                          style={{
                            filter: isActive
                              ? `drop-shadow(0 0 8px ${ring.color}66)`
                              : 'none',
                          }}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                <AnimatePresence mode="wait">
                  {hoveredType ? (
                    <motion.div
                      key={hoveredType}
                      initial={{ opacity: 0, scale: 0.88, y: 3 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: -3 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col items-center"
                    >
                      <span
                        className="text-[9px] font-bold tracking-widest uppercase"
                        style={{
                          color:
                            hoveredType === 'In-store'
                              ? palette.limeInk
                              : palette.cyanInk,
                        }}
                      >
                        {hoveredType}
                      </span>
                      <span className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                        {hoveredType === 'In-store'
                          ? kpis.instorePct
                          : kpis.onlinePct}
                        %
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {hoveredType === 'In-store'
                          ? kpis.instoreCount
                          : kpis.onlineCount}{' '}
                        of {kpis.totalMerchants}
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="split-center"
                      initial={{ opacity: 0, scale: 0.88, y: 3 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: -3 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col items-center"
                    >
                      <span className="text-[9px] font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                        Split
                      </span>
                      <span className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                        {kpis.instorePct}/{kpis.onlinePct}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Vertical Bar Legend (consistent units & interactive) */}
            <div className="flex-1 w-full space-y-3">
              {[
                {
                  key: 'In-store' as MerchantType,
                  label: 'In-store POS',
                  count: kpis.instoreCount,
                  pct: kpis.instorePct,
                  color: '#9be92b',
                },
                {
                  key: 'Online' as MerchantType,
                  label: 'Online Gateway',
                  count: kpis.onlineCount,
                  pct: kpis.onlinePct,
                  color: '#29c7f5',
                },
              ].map((row) => {
                const isSelected = filters.merchantType === row.key;
                const isHovered = hoveredType === row.key;
                const isDimmed = hoveredType
                  ? !isHovered
                  : filters.merchantType !== 'ALL' && !isSelected;
                const textInk = toReadableAccentText(row.color, theme);

                return (
                  <motion.button
                    key={row.key}
                    type="button"
                    onMouseEnter={() => setHoveredType(row.key)}
                    onMouseLeave={() => setHoveredType(null)}
                    onClick={() => onToggleMerchantType(row.key)}
                    animate={{
                      x: isHovered ? 3 : 0,
                      opacity: isDimmed ? 0.42 : 1,
                    }}
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                    className={`w-full flex items-center gap-3 text-left rounded-2xl px-3 py-1.5 border transition-all duration-300 ${
                      isSelected || isHovered
                        ? 'bg-[var(--bg-control)] border-[var(--glass-border-strong)] shadow-sm'
                        : 'border-transparent hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <motion.span
                      className="w-1 h-9 rounded-full shrink-0"
                      style={{ backgroundColor: row.color }}
                      animate={{
                        scaleY: isHovered || isSelected ? 1.12 : 1,
                        boxShadow:
                          isHovered || isSelected
                            ? `0 0 10px ${row.color}88`
                            : 'none',
                      }}
                      transition={{ duration: 0.18 }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: textInk }}
                        >
                          {row.label}
                        </span>
                        <span
                          className="text-[11px] font-bold tabular-nums shrink-0"
                          style={{ color: textInk }}
                        >
                          {row.pct}%
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span className="text-lg font-extrabold text-[var(--text-primary)] tabular-nums leading-tight">
                          {row.count}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          / {kpis.totalMerchants} entities
                        </span>
                      </div>
                    </div>
                  </motion.button>
                );
              })}

              {/* Proportional Split Scale Bar */}
              <div className="px-2.5 pt-2">
                <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] mb-1.5 tabular-nums">
                  <span>Channel Ratio Scale</span>
                  <span>
                    {kpis.instorePct}% POS · {kpis.onlinePct}% Online
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[var(--chart-track)] overflow-hidden flex gap-0.5">
                  <motion.div
                    className="h-full bg-[#9be92b] rounded-l-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${kpis.instorePct}%` }}
                    transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <motion.div
                    className="h-full bg-[#29c7f5] rounded-r-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${kpis.onlinePct}%` }}
                    transition={{
                      duration: 0.85,
                      delay: 0.08,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 2: 3-Column Bento — (a) Trend Line, (b) Vertical Bars, (c) Top Entities */}
      <section
        aria-label="Portfolio analytics charts"
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {/* (a) Daily / Cumulative Outlet Trend */}
        <div className="glass-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold tracking-[0.04em] text-[var(--text-primary)] whitespace-nowrap">
              OUTLET EXPANSION TREND
            </h2>
            <span className="glass-badge bg-white/10 text-[var(--text-muted)] tabular-nums shrink-0">
              Avg: {kpis.avgOutlets}
            </span>
          </div>

          <div className="w-full pt-1">
            <svg
              viewBox={`0 0 ${chartW} ${chartH + 20}`}
              className="w-full h-40 overflow-visible cursor-crosshair touch-pan-y"
              role="img"
              aria-label="Cumulative outlet expansion trend line chart"
              onPointerMove={handleTrendScrub}
              onPointerDown={handleTrendScrub}
              onPointerLeave={() => setTrendScrub(null)}
            >
              {[0.25, 0.55, 0.85].map((lvl) => (
                <line
                  key={lvl}
                  x1={padX}
                  x2={chartW - padX}
                  y1={padTop + usableH * lvl}
                  y2={padTop + usableH * lvl}
                  stroke={palette.track}
                  strokeWidth="1"
                />
              ))}

              {coords.length > 1 && (
                <path
                  d={trendPath}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {scrubDot && (
                <>
                  <line
                    x1={scrubDot.x}
                    x2={scrubDot.x}
                    y1={padTop}
                    y2={chartH - padBottom}
                    stroke="#F59E0B"
                    strokeOpacity="0.35"
                    strokeWidth="1"
                  />
                  {scrubNearest && scrubValue !== null && (
                    <text
                      x={padX}
                      y={12}
                      fill={palette.amberInk}
                      className="text-[10px] font-semibold tabular-nums"
                    >
                      {scrubNearest.label} · {Math.round(scrubValue)} nodes
                    </text>
                  )}
                </>
              )}

              {coords.map((pt, idx) => (
                <g key={`${pt.label}-${idx}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3.8"
                    fill="#F59E0B"
                    stroke={palette.surfaceBg}
                    strokeWidth="1.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 9}
                    textAnchor="middle"
                    fill={palette.primaryText}
                    className="text-[10px] font-semibold tabular-nums"
                  >
                    {pt.value}
                  </text>
                  <text
                    x={pt.x}
                    y={chartH + 10}
                    textAnchor="middle"
                    fill={palette.mutedText}
                    className="text-[9.5px]"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}

              {scrubDot && (
                <circle
                  cx={scrubDot.x}
                  cy={scrubDot.y}
                  r="4.8"
                  fill={palette.surfaceBg}
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                  className="pointer-events-none"
                />
              )}
            </svg>
          </div>
        </div>

        {/* (b) Sector & Channel Outlets (Interactive Vertical Bars) */}
        <div className="glass-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold tracking-[0.04em] text-[var(--text-primary)] whitespace-nowrap">
              SECTOR &amp; CHANNEL OUTLETS
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              {filters.category !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => onToggleCategory(filters.category)}
                  className="glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-cyan-ink)]"
                >
                  Clear
                </button>
              )}
              <span className="glass-badge bg-white/10 text-[var(--text-muted)] tabular-nums">
                {(() => {
                  const hovered = hoveredBarKey
                    ? sectorBars.find((b) => `${b.filterKind}:${b.key}` === hoveredBarKey)
                    : null;
                  return hovered
                    ? `${hovered.fullLabel} · ${hovered.value}`
                    : `${kpis.totalOutlets} outlets`;
                })()}
              </span>
            </div>
          </div>

          {sectorBars.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-12 text-center">
              No sector outlet metrics available
            </p>
          ) : (
            <div
              className="grid gap-2 items-end h-40 pt-5 pb-1"
              style={{
                gridTemplateColumns: `repeat(${sectorBars.length}, minmax(0, 1fr))`,
              }}
              role="group"
              aria-label="Sector and channel outlets bar chart"
            >
              {sectorBars.map((bar, idx) => {
                const barId = `${bar.filterKind}:${bar.key}`;
                const isSelected =
                  (bar.filterKind === 'category' &&
                    filters.category === bar.key) ||
                  (bar.filterKind === 'merchantType' &&
                    filters.merchantType === bar.key) ||
                  (bar.filterKind === 'registerType' &&
                    filters.registerType === bar.key);
                const isHovered = hoveredBarKey === barId;
                const heightPct =
                  bar.value > 0
                    ? Math.max(12, Math.round((bar.value / maxBarValue) * 100))
                    : 6;

                const handleBarClick = () => {
                  if (bar.filterKind === 'category') {
                    onToggleCategory(bar.key);
                  } else if (bar.filterKind === 'merchantType') {
                    onToggleMerchantType(bar.key as MerchantType);
                  } else {
                    onToggleRegisterType(bar.key as RegisterType);
                  }
                };

                return (
                  <button
                    key={barId}
                    type="button"
                    onClick={handleBarClick}
                    onMouseEnter={() => setHoveredBarKey(barId)}
                    onMouseLeave={() => setHoveredBarKey(null)}
                    aria-pressed={isSelected}
                    aria-label={`${bar.fullLabel}: ${bar.value} outlets`}
                    className="h-full flex flex-col items-center justify-end gap-1.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9be92b] rounded-md"
                  >
                    <span className="text-[10px] font-bold tabular-nums text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                      {bar.value}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center px-1">
                      <motion.div
                        className="w-full max-w-[26px] rounded-t-md transition-opacity"
                        style={{
                          backgroundColor: bar.color,
                          opacity:
                            hoveredBarKey && !isHovered
                              ? 0.35
                              : isSelected || isHovered
                                ? 1
                                : 0.85,
                          boxShadow:
                            isSelected || isHovered
                              ? `0 0 12px ${bar.color}55`
                              : 'none',
                        }}
                        initial={{ height: 0 }}
                        animate={{ height: `${heightPct}%` }}
                        transition={{
                          duration: 0.6,
                          delay: idx * 0.05,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      />
                    </div>
                    <span
                      className={`text-[9.5px] leading-tight truncate max-w-full ${
                        isSelected
                          ? 'text-[var(--accent-lime-ink)] font-bold'
                          : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {bar.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* (c) Top Portfolio Entities with 5-Dot Readiness Meter */}
        <div className="glass-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold tracking-[0.04em] text-[var(--text-primary)]">
              TOP PORTFOLIO ENTITIES
            </h2>
            <span className="glass-badge bg-white/10 text-[var(--text-muted)]">
              Click to inspect
            </span>
          </div>

          <div className="space-y-2.5 my-auto">
            {topEntities.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                No matching merchant entities
              </p>
            ) : (
              topEntities.map(({ merchant, readinessDots, accentColor }) => (
                <button
                  key={merchant.id}
                  type="button"
                  onClick={() => onSelectMerchant(merchant)}
                  className="w-full glass-capsule-btn px-4 py-2.5 !justify-between gap-3 text-left"
                >
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate min-w-0 flex-1">
                    {merchant.merchant_name_en}
                  </span>
                  <span
                    className="text-xs font-bold tabular-nums whitespace-nowrap shrink-0"
                    style={{ color: toReadableAccentText(accentColor, theme) }}
                  >
                    {merchant.outlets} {merchant.outlets === 1 ? 'outlet' : 'outlets'}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] shrink-0">
                    <span>KYC:</span>
                    <span className="inline-flex items-center gap-1" aria-label={`Readiness ${readinessDots} of 5`}>
                      {[1, 2, 3, 4, 5].map((dot) => (
                        <span
                          key={dot}
                          className={`w-2 h-2 rounded-full ${
                            dot <= readinessDots
                              ? 'bg-[#e83e91] shadow-[0_0_6px_rgba(232,62,145,0.65)]'
                              : 'bg-slate-300 dark:bg-[#353841]'
                          }`}
                        />
                      ))}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
