import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import type {
  Merchant,
  PaymentRailMetric,
  SuspiciousAttemptLog,
  TransactionActivityPoint,
  TransactionAttemptScenario,
  TransactionTrendTimeframe,
  VelocityAlert,
} from '../types/merchant';
import { formatUsdCompact } from '../utils/operationsLogic';
import { toReadableAccentText, type ThemeMode } from '../utils/themeLogic';
import type { CustomTransactionAttemptInput } from '../utils/transactionTrendLogic';
import { TransactionActivityTrendChart } from './TransactionActivityTrendChart';

interface VolumeRiskViewProps {
  rails: PaymentRailMetric[];
  alerts: VelocityAlert[];
  merchants: Merchant[];
  trendPoints: TransactionActivityPoint[];
  attemptLogs: SuspiciousAttemptLog[];
  trendTimeframe: TransactionTrendTimeframe;
  trendScenario: TransactionAttemptScenario;
  customInputCount?: number;
  theme?: ThemeMode;
  requireMakerCheckerForFreeze?: boolean;
  onChangeTrendTimeframe: (timeframe: TransactionTrendTimeframe) => void;
  onChangeTrendScenario: (scenario: TransactionAttemptScenario) => void;
  onRegenerateTrendMockup: () => void;
  onAddCustomInput?: (input: Omit<CustomTransactionAttemptInput, 'id'>) => void;
  onClearCustomInputs?: () => void;
  onToggleGatewayFreeze: (merchant: Merchant) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onInspectMerchant: (merchant: Merchant) => void;
}

export function VolumeRiskView({
  rails,
  alerts,
  merchants,
  trendPoints,
  attemptLogs,
  trendTimeframe,
  trendScenario,
  customInputCount = 0,
  theme = 'dark',
  requireMakerCheckerForFreeze = true,
  onChangeTrendTimeframe,
  onChangeTrendScenario,
  onRegenerateTrendMockup,
  onAddCustomInput,
  onClearCustomInputs,
  onToggleGatewayFreeze,
  onAcknowledgeAlert,
  onInspectMerchant,
}: VolumeRiskViewProps) {
  const totalVolume = rails.reduce((sum, r) => sum + r.monthlyVolumeUsd, 0) || 1;
  const unackedCount = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="space-y-4">
      {/* Payment Rail Breakdowns: ABA KHQR, CyberSource, MPGS, PayWay API */}
      <section
        aria-label="Payment rail volume and health breakdown"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {rails.map((rail) => {
          const sharePct = Math.round(
            (rail.monthlyVolumeUsd / totalVolume) * 100,
          );
          const titleColor = toReadableAccentText(rail.accentColor, theme);
          return (
            <div
              key={rail.id}
              className="glass-card p-5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: titleColor }}
                >
                  {rail.id}
                </span>
                <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-muted)] tabular-nums">
                  <span
                    className="glass-dot"
                    style={{ color: titleColor }}
                    aria-hidden="true"
                  />
                  {sharePct}% share
                </span>
              </div>

              <div className="mt-3">
                <p className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {formatUsdCompact(rail.monthlyVolumeUsd)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                  {rail.txCount.toLocaleString()} tx · {rail.avgLatencyMs}ms avg
                </p>
              </div>

              <div className="mt-4 space-y-2">
                <div className="w-full h-1.5 rounded-full bg-[var(--chart-track)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${sharePct}%`,
                      backgroundColor: rail.accentColor,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="font-semibold text-[var(--accent-lime-ink)]">
                    Auth: {rail.approvalRate}%
                  </span>
                  <span
                    className={
                      rail.chargebackRate >= 0.3
                        ? 'text-[var(--accent-pink-ink)] font-semibold'
                        : 'text-[var(--text-muted)]'
                    }
                  >
                    CB: {rail.chargebackRate}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <TransactionActivityTrendChart
        points={trendPoints}
        attemptLogs={attemptLogs}
        timeframe={trendTimeframe}
        scenario={trendScenario}
        theme={theme}
        merchantNames={merchants.map((m) => m.merchant_name_en)}
        customInputCount={customInputCount}
        onChangeTimeframe={onChangeTrendTimeframe}
        onChangeScenario={onChangeTrendScenario}
        onRegenerateMockup={onRegenerateTrendMockup}
        onAddCustomInput={onAddCustomInput}
        onClearCustomInputs={onClearCustomInputs}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Real-Time Velocity & Chargeback Triggers */}
        <section className="lg:col-span-7 glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent-pink-ink)]" />
              <span>Real-Time Velocity &amp; Chargeback Triggers</span>
            </h2>
            <span className="glass-badge bg-pink-500/15 text-[var(--accent-pink-ink)] tabular-nums">
              <span className="glass-dot" aria-hidden="true" />
              {unackedCount} Active Alerts
            </span>
          </div>

          <div className="divide-y divide-[var(--border-default)]">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--hover-row)] transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`glass-badge uppercase ${
                        alert.severity === 'Critical'
                          ? 'bg-pink-500/15 text-[var(--accent-pink-ink)]'
                          : 'bg-amber-500/15 text-[var(--accent-amber-ink)]'
                      }`}
                    >
                      <span className="glass-dot" aria-hidden="true" />
                      <AlertTriangle className="w-3 h-3" />
                      {alert.severity}
                    </span>
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {alert.merchantNameEn}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--accent-cyan-ink)]">
                      {alert.rail}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {alert.trigger}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    Reading:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {alert.metricValue}
                    </strong>{' '}
                    · {alert.detectedAt}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {alert.acknowledged ? (
                    <span className="glass-badge bg-lime-500/15 text-[var(--accent-lime-ink)]">
                      <span className="glass-dot" aria-hidden="true" />
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Cleared</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAcknowledgeAlert(alert.id)}
                      className="glass-capsule-btn px-3.5 py-1.5 text-[var(--text-primary)] text-xs font-semibold"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Emergency Gateway Freeze / Unfreeze Controls */}
        <section className="lg:col-span-5 glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[var(--accent-amber-ink)]" />
                <span>Emergency Gateway Controls</span>
              </h2>
              <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                {requireMakerCheckerForFreeze
                  ? '4-Eyes Checker approval required'
                  : 'Direct immediate toggle active'}
              </span>
            </div>
            <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-muted)] tabular-nums shrink-0">
              <span
                className="glass-dot text-[var(--accent-pink-ink)]"
                aria-hidden="true"
              />
              {merchants.filter((m) => m.gateway_status === 'Frozen').length}{' '}
              Frozen
            </span>
          </div>

          <div className="divide-y divide-[var(--border-default)]">
            {merchants.map((merchant) => {
              const isFrozen = merchant.gateway_status === 'Frozen';
              return (
                <div
                  key={merchant.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-[var(--hover-row)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {merchant.merchant_name_en}
                      </span>
                      <span
                        className={`glass-badge ${
                          isFrozen
                            ? 'bg-pink-500/15 text-[var(--accent-pink-ink)]'
                            : 'bg-lime-500/15 text-[var(--accent-lime-ink)]'
                        }`}
                      >
                        <span className="glass-dot" aria-hidden="true" />
                        {merchant.gateway_status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                      CIF {merchant.cif} · {merchant.merchant_type} ·{' '}
                      {merchant.outlets} outlets
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectMerchant(merchant)}
                      aria-label={`Inspect ${merchant.merchant_name_en}`}
                      className="glass-capsule-btn p-2 text-[var(--text-secondary)]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleGatewayFreeze(merchant)}
                      className={`glass-capsule-btn px-3.5 py-1.5 text-xs font-bold ${
                        isFrozen
                          ? 'glass-capsule-btn-lime'
                          : 'glass-capsule-btn-rose'
                      }`}
                    >
                      {isFrozen ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unfreeze</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Emergency Freeze</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
