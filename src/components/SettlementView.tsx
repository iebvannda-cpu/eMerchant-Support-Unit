import { Copy, Eye, Landmark } from 'lucide-react';
import type { Merchant } from '../types/merchant';

interface SettlementViewProps {
  merchants: Merchant[];
  onSelectMerchant: (merchant: Merchant) => void;
  onNotify: (message: string) => void;
}

export function SettlementView({
  merchants,
  onSelectMerchant,
  onNotify,
}: SettlementViewProps) {
  const dualCurrencyCount = merchants.filter(
    (m) => m.usd_account !== 'N/A' && m.khr_account !== 'N/A',
  ).length;
  const usdOnlyCount = merchants.filter(
    (m) => m.usd_account !== 'N/A' && m.khr_account === 'N/A',
  ).length;
  const dormantCount = merchants.filter(
    (m) => m.dormancy_period !== '0 Days',
  ).length;

  const copyAccount = async (val: string) => {
    if (val === 'N/A') return;
    try {
      await navigator.clipboard.writeText(val);
      onNotify(`Copied "${val}" to clipboard`);
    } catch {
      onNotify(`Account "${val}" ready to copy`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Dual-Currency (USD + KHR)
          </span>
          <p className="text-3xl font-extrabold text-[var(--text-primary)] tabular-nums mt-2">
            {dualCurrencyCount}
          </p>
          <p className="text-xs font-medium text-[var(--accent-lime-ink)] mt-2">
            Merchants with both USD and KHR settlement routing
          </p>
        </div>
        <div className="glass-card p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            USD-Only Settlement
          </span>
          <p className="text-3xl font-extrabold text-[var(--text-primary)] tabular-nums mt-2">
            {usdOnlyCount}
          </p>
          <p className="text-xs font-medium text-[var(--accent-cyan-ink)] mt-2">
            Eligible for KHR settlement expansion
          </p>
        </div>
        <div className="glass-card p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Dormancy Watchlist
          </span>
          <p className="text-3xl font-extrabold text-[var(--accent-amber-ink)] tabular-nums mt-2">
            {dormantCount}
          </p>
          <p className="text-xs font-medium text-[var(--accent-pink-ink)] mt-2">
            Entities with non-zero dormancy period flags
          </p>
        </div>
      </div>

      <section className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
            <span>Settlement Routing &amp; CIF Migration Matrix</span>
          </h2>
          <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-muted)] tabular-nums">
            <span
              className="glass-dot text-[var(--accent-cyan-ink)]"
              aria-hidden="true"
            />
            {merchants.length} Entities
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--bg-thead)] text-[var(--text-muted)] font-semibold">
                <th className="py-3 px-4">Merchant</th>
                <th className="py-3 px-3">CIF / Migration</th>
                <th className="py-3 px-3">USD Account</th>
                <th className="py-3 px-3">KHR Account</th>
                <th className="py-3 px-3">Segment Tag</th>
                <th className="py-3 px-3">Dormancy</th>
                <th className="py-3 px-4 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {merchants.map((m) => (
                <tr
                  key={m.id}
                  className="hover:bg-[var(--hover-row)] transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-bold text-[var(--text-primary)]">
                      {m.merchant_name_en}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {m.trading_name_en}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-[var(--text-secondary)]">
                    {m.new_cif}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2 font-mono tabular-nums font-semibold text-[var(--accent-lime-ink)]">
                      <span>{m.usd_account}</span>
                      <button
                        type="button"
                        onClick={() => copyAccount(m.usd_account)}
                        aria-label={`Copy USD account for ${m.merchant_name_en}`}
                        className="glass-capsule-btn p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-cyan-ink)]"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {m.khr_account !== 'N/A' ? (
                      <div className="flex items-center gap-2 font-mono tabular-nums font-semibold text-[var(--accent-cyan-ink)]">
                        <span>{m.khr_account}</span>
                        <button
                          type="button"
                          onClick={() => copyAccount(m.khr_account)}
                          aria-label={`Copy KHR account for ${m.merchant_name_en}`}
                          className="glass-capsule-btn p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-cyan-ink)]"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-[var(--text-faint)]">
                        N/A
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span className="glass-badge bg-pink-500/10 text-[var(--accent-pink-ink)]">
                      <span className="glass-dot" aria-hidden="true" />
                      {m.tag}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">
                    <span
                      className={`glass-badge ${
                        m.dormancy_period === '0 Days'
                          ? 'bg-[var(--bg-control)] text-[var(--text-muted)]'
                          : 'bg-amber-500/15 text-[var(--accent-amber-ink)]'
                      }`}
                    >
                      <span className="glass-dot" aria-hidden="true" />
                      {m.dormancy_period}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectMerchant(m)}
                      className="glass-capsule-btn glass-capsule-btn-sky px-3 py-1.5 text-[11px] font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect</span>
                    </button>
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
