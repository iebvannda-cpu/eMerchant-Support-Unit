import type { PortfolioKpis, PortfolioSnapshot } from '../utils/merchantLogic';

interface KpiCardsProps {
  kpis: PortfolioKpis;
  snapshot: PortfolioSnapshot;
}

export function KpiCards({ kpis, snapshot }: KpiCardsProps) {
  const activePct =
    kpis.totalMerchants > 0
      ? Math.round((kpis.activeMerchants / kpis.totalMerchants) * 100)
      : 0;

  return (
    <section
      aria-label="Portfolio summary metrics"
      className="grid grid-cols-1 md:grid-cols-3 gap-4"
    >
      {/* Card 1: Total Active Merchants */}
      <div className="glass-card p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Total Active Merchants
          </span>
        </div>

        <div className="mt-4 flex items-baseline gap-6">
          <div>
            <span
              data-testid="kpi-total-merchants"
              className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums block"
            >
              {kpis.totalMerchants}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
              managed entities
            </span>
          </div>
          <div>
            <span className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums block">
              {kpis.activeMerchants}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
              active gateway
            </span>
          </div>
        </div>

        <div className="mt-5">
          <span className="glass-badge bg-lime-500/12 text-[var(--accent-lime-ink)] border-lime-500/30 tabular-nums">
            <span className="glass-dot" aria-hidden="true" />
            <span>
              +{activePct}% gateway operational ({kpis.frozenMerchants} frozen)
            </span>
          </span>
        </div>
      </div>

      {/* Card 2: Managed Outlets */}
      <div className="glass-card p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Managed Outlets
          </span>
        </div>

        <div className="mt-4 flex items-baseline gap-6">
          <div>
            <span
              data-testid="kpi-total-outlets"
              className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums block"
            >
              {kpis.totalOutlets}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
              total outlets
            </span>
          </div>
          <div>
            <span className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums block">
              {kpis.avgOutlets}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
              avg / merchant
            </span>
          </div>
        </div>

        <div className="mt-5">
          <span className="glass-badge bg-sky-500/12 text-[var(--accent-cyan-ink)] border-sky-400/30 tabular-nums">
            <span className="glass-dot" aria-hidden="true" />
            <span>
              Channel Mix: {kpis.instorePct}% In-store · {kpis.onlinePct}% Online
            </span>
          </span>
        </div>
      </div>

      {/* Card 3: KYC & Invite Clearance */}
      <div className="glass-card p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            KYC &amp; Invite Clearance
          </span>
        </div>

        <div className="mt-4 flex items-baseline gap-6">
          <div>
            <span
              data-testid="kpi-verification-rate"
              className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums block"
            >
              {kpis.verificationRate}%
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
              name verified
            </span>
          </div>
          <div>
            <span className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums block">
              {snapshot.activeInviteCount}/{kpis.totalMerchants}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">
              active invites
            </span>
          </div>
        </div>

        <div className="mt-5">
          <span className="glass-badge bg-pink-500/12 text-[var(--accent-pink-ink)] border-pink-400/30 tabular-nums">
            <span className="glass-dot" aria-hidden="true" />
            <span>
              Dual-Currency: {snapshot.dualCurrencyCount} of {kpis.totalMerchants} USD + KHR
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}
