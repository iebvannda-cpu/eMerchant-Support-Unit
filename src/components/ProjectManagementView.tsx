import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CircleDashed,
  Clock,
  FolderKanban,
  GitBranch,
  Layers,
  Plus,
  UserCheck,
} from 'lucide-react';
import type {
  ProjectInitiative,
  ProjectRisk,
  ProjectStatus,
} from '../types/merchant';
import {
  computeProjectStatusBreakdown,
  matchesProjectBreakdownBucket,
  type ProjectBreakdownBucket,
} from '../utils/operationsLogic';

interface ProjectManagementViewProps {
  projects: ProjectInitiative[];
  onCycleStatus: (projectId: string) => void;
  onAdvanceProgress: (projectId: string) => void;
}

const RISK_BADGE: Record<ProjectRisk, string> = {
  Low: 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35',
  Medium: 'bg-amber-500/15 text-[var(--accent-amber-ink)] border-amber-500/35',
  'At-Risk': 'bg-pink-500/15 text-[var(--accent-pink-ink)] border-pink-500/35',
};

const STATUS_BADGE: Record<ProjectStatus, string> = {
  'Not Start/Todo':
    'bg-slate-200 text-slate-700 dark:bg-[#24272d] dark:text-[#a0a5af]',
  'On Track': 'bg-lime-500/15 text-[var(--accent-lime-ink)]',
  'In Review': 'bg-sky-500/15 text-[var(--accent-cyan-ink)]',
  Dependency: 'bg-amber-500/15 text-[var(--accent-amber-ink)]',
  Blocked: 'bg-pink-500/15 text-[var(--accent-pink-ink)]',
  Completed: 'bg-slate-200 text-slate-800 dark:bg-white/10 dark:text-white',
};

export function ProjectManagementView({
  projects,
  onCycleStatus,
  onAdvanceProgress,
}: ProjectManagementViewProps) {
  const [bucketFilter, setBucketFilter] =
    useState<ProjectBreakdownBucket>('ALL');

  const avgProgress =
    projects.length > 0
      ? Math.round(
          projects.reduce((sum, p) => sum + p.progress, 0) / projects.length,
        )
      : 0;
  const atRiskCount = projects.filter(
    (p) => p.risk === 'At-Risk' || p.status === 'Blocked',
  ).length;

  const breakdown = useMemo(
    () => computeProjectStatusBreakdown(projects),
    [projects],
  );

  const visibleProjects = useMemo(
    () =>
      projects.filter((p) => matchesProjectBreakdownBucket(p, bucketFilter)),
    [projects, bucketFilter],
  );

  const statusCards: Array<{
    key: ProjectBreakdownBucket;
    label: string;
    count: number;
    caption: string;
    accent: string;
    icon: typeof Layers;
  }> = [
    {
      key: 'ALL',
      label: 'Total Projects',
      count: breakdown.total,
      caption: 'All portfolio initiatives',
      accent: 'text-[var(--text-primary)]',
      icon: Layers,
    },
    {
      key: 'COMPLETED',
      label: 'Completed',
      count: breakdown.completed,
      caption: 'Delivered to production',
      accent: 'text-[var(--accent-lime-ink)]',
      icon: CheckCircle2,
    },
    {
      key: 'IN_PROCESS',
      label: 'In Process',
      count: breakdown.inProcess,
      caption: 'On track & in review',
      accent: 'text-[var(--accent-cyan-ink)]',
      icon: Clock,
    },
    {
      key: 'NOT_STARTED',
      label: 'Not Start/Todo',
      count: breakdown.notStarted,
      caption: 'Queued for kickoff',
      accent: 'text-[var(--text-muted)]',
      icon: CircleDashed,
    },
    {
      key: 'DEPENDENCY',
      label: 'Dependency',
      count: breakdown.dependency,
      caption: 'Awaiting external / API gate',
      accent: 'text-[var(--accent-amber-ink)]',
      icon: GitBranch,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Project Status Breakdown Bar: Total Projects, Completed, In Process, Not Start/Todo, Dependency */}
      <div
        aria-label="Project status breakdown"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        {statusCards.map((card) => {
          const Icon = card.icon;
          const isSelected = bucketFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              data-active={isSelected ? 'true' : undefined}
              onClick={() =>
                setBucketFilter((prev) =>
                  prev === card.key && card.key !== 'ALL' ? 'ALL' : card.key,
                )
              }
              className="text-left p-4 glass-card-interactive"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)] truncate">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
              </div>
              <p
                className={`text-2xl font-extrabold tabular-nums mt-2 ${card.accent}`}
              >
                {card.count}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                {card.caption}
              </p>
            </button>
          );
        })}
      </div>

      <section className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-default)] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[var(--accent-lime-ink)]" />
            <span>
              Operational Initiative Tracker ({visibleProjects.length} of{' '}
              {projects.length})
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-muted)]">
              <span
                className="glass-dot text-[var(--text-primary)]"
                aria-hidden="true"
              />
              Active:{' '}
              <strong className="text-[var(--text-primary)]">
                {projects.length - breakdown.completed}
              </strong>
            </span>
            <span className="glass-badge bg-sky-500/10 text-[var(--accent-cyan-ink)]">
              <span className="glass-dot" aria-hidden="true" />
              Avg Completion: <strong>{avgProgress}%</strong>
            </span>
            <span className="glass-badge bg-pink-500/10 text-[var(--accent-pink-ink)]">
              <span className="glass-dot" aria-hidden="true" />
              At-Risk: <strong>{atRiskCount}</strong>
            </span>
          </div>
        </div>

        {visibleProjects.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm text-[var(--text-muted)]">
              No projects currently match this status filter.
            </p>
            <button
              type="button"
              onClick={() => setBucketFilter('ALL')}
              className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              Show All Projects
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
            {visibleProjects.map((prj) => (
              <div
                key={prj.id}
                className="glass-subcard p-4 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[var(--accent-cyan-ink)]">
                      {prj.code}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className={`glass-badge ${RISK_BADGE[prj.risk]}`}>
                        <span className="glass-dot" aria-hidden="true" />
                        {prj.risk} Risk
                      </span>
                      <button
                        type="button"
                        onClick={() => onCycleStatus(prj.id)}
                        className={`glass-badge cursor-pointer transition-transform hover:scale-105 active:scale-95 ${STATUS_BADGE[prj.status]}`}
                      >
                        <span className="glass-dot" aria-hidden="true" />
                        {prj.status}
                      </button>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-[var(--text-primary)] mt-2">
                    {prj.name}
                  </h3>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-muted)] mt-2">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
                      {prj.lead}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
                      Target {prj.targetDate}
                    </span>
                  </div>

                  {prj.dependency && (
                    <p className="text-[11px] font-medium text-[var(--accent-amber-ink)] mt-2 flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 shrink-0" />
                      <span>Dependency: {prj.dependency}</span>
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[var(--text-muted)]">
                      Milestone Completion
                    </span>
                    <span className="font-bold text-[var(--text-primary)] tabular-nums">
                      {prj.progress}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--chart-track)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        prj.risk === 'At-Risk'
                          ? 'bg-[#e83e91]'
                          : prj.status === 'Dependency' || prj.risk === 'Medium'
                            ? 'bg-[#f59e0b]'
                            : 'bg-[#84cc16] dark:bg-[#9be92b]'
                      }`}
                      style={{ width: `${prj.progress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Unit: {prj.unit}
                    </span>
                    <button
                      type="button"
                      disabled={prj.progress >= 100}
                      onClick={() => onAdvanceProgress(prj.id)}
                      className="glass-capsule-btn glass-capsule-btn-lime px-3 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="w-3 h-3" />
                      <span>+10% Progress</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
