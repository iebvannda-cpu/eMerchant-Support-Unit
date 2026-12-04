import { History } from 'lucide-react';
import type { AuditLogEntry } from '../types/merchant';

interface AuditTrailViewProps {
  logs: AuditLogEntry[];
}

export function AuditTrailView({ logs }: AuditTrailViewProps) {
  return (
    <section className="glass-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--accent-lime-ink)]" />
            <span>Operational Audit Trail</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Chronological log of onboarding, profile edits, Maker-Checker
            decisions, and CSV exports
          </p>
        </div>
        <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-muted)] font-mono tabular-nums">
          <span
            className="glass-dot text-[var(--accent-lime-ink)]"
            aria-hidden="true"
          />
          {logs.length} Events
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--border-default)] bg-[var(--bg-thead)] text-[var(--text-muted)] font-semibold">
              <th className="py-3 px-4 whitespace-nowrap">Event ID</th>
              <th className="py-3 px-3 whitespace-nowrap">Timestamp</th>
              <th className="py-3 px-3 whitespace-nowrap">Actor</th>
              <th className="py-3 px-3 whitespace-nowrap">Action</th>
              <th className="py-3 px-3 whitespace-nowrap">Target</th>
              <th className="py-3 px-4">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-default)]">
            {logs.map((log) => (
              <tr
                key={log.id}
                className="hover:bg-[var(--hover-row)] transition-colors"
              >
                <td className="py-3 px-4 font-mono font-semibold text-[var(--accent-cyan-ink)] whitespace-nowrap">
                  {log.id}
                </td>
                <td className="py-3 px-3 font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                  {log.timestamp}
                </td>
                <td className="py-3 px-3 text-[var(--text-secondary)] font-medium whitespace-nowrap">
                  {log.actor}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-primary)]">
                    <span
                      className="glass-dot text-[var(--accent-cyan-ink)]"
                      aria-hidden="true"
                    />
                    {log.action}
                  </span>
                </td>
                <td className="py-3 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                  {log.target}
                </td>
                <td className="py-3 px-4 text-[var(--text-muted)]">
                  {log.detail}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
