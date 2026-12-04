import { Award, Minus, Plus, Trophy, Users } from 'lucide-react';
import type { TeamKpiUnit } from '../types/merchant';
import { computeTeamKpiLeaderboard } from '../utils/operationsLogic';

interface TeamKpiTrackerViewProps {
  units: TeamKpiUnit[];
  onAdjustPoints: (unitId: string, delta: number) => void;
}

const RATING_STYLE: Record<string, string> = {
  Elite: 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/40',
  Exceeds: 'bg-sky-500/15 text-[var(--accent-cyan-ink)] border-sky-500/40',
  'On Target':
    'bg-amber-500/15 text-[var(--accent-amber-ink)] border-amber-500/40',
  'Needs Focus':
    'bg-pink-500/15 text-[var(--accent-pink-ink)] border-pink-500/40',
};

export function TeamKpiTrackerView({
  units,
  onAdjustPoints,
}: TeamKpiTrackerViewProps) {
  const leaderboard = computeTeamKpiLeaderboard(units);
  const avgCompletion =
    leaderboard.length > 0
      ? Math.round(
          (leaderboard.reduce((sum, x) => sum + x.score.completionPct, 0) /
            leaderboard.length) *
            10,
        ) / 10
      : 0;
  const totalHeadcount = units.reduce((sum, u) => sum + u.headcount, 0);

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Composite Team KPI Score
          </span>
          <p className="text-3xl font-extrabold text-[var(--accent-lime-ink)] tabular-nums mt-2">
            {avgCompletion}%
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            Capped unit score plus SLA bonus
          </p>
        </div>

        <div className="glass-card p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Operational Sub-Units
          </span>
          <p className="text-3xl font-extrabold text-[var(--text-primary)] tabular-nums mt-2">
            {units.length} Units
          </p>
          <p className="text-[11px] font-medium text-[var(--accent-cyan-ink)] mt-1">
            {totalHeadcount} total acquiring specialists
          </p>
        </div>

        <div className="glass-card p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Top Ranked Sub-Unit
          </span>
          <p className="text-xl font-extrabold text-[var(--text-primary)] mt-2 truncate">
            {leaderboard[0]?.unit.unitName ?? '—'}
          </p>
          <p className="text-[11px] font-medium text-[var(--accent-amber-ink)] mt-1 tabular-nums">
            {leaderboard[0]?.score.completionPct ?? 0}% capped achievement ·{' '}
            {leaderboard[0]?.score.rating ?? ''}
          </p>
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
