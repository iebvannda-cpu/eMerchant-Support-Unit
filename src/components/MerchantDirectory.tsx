import {
  Filter,
  Search,
  X,
} from 'lucide-react';
import type {
  InviteStatus,
  Merchant,
  MerchantFilters,
  MerchantType,
  NameStatus,
  RegisterType,
} from '../types/merchant';
import { LiquidGlassButton } from './LiquidGlassButton';
import { TypeableSelect } from './TypeableSelect';

interface MerchantDirectoryProps {
  merchants: Merchant[];
  totalCount: number;
  filters: MerchantFilters;
  onChangeFilters: (next: MerchantFilters) => void;
  onResetFilters: () => void;
  onSelectMerchant?: (merchant: Merchant) => void;
  selectedMerchantId?: number | null;
}

export function MerchantDirectory({
  merchants,
  totalCount,
  filters,
  onChangeFilters,
  onResetFilters,
}: MerchantDirectoryProps) {
  const hasActiveFilters =
    filters.search !== '' ||
    filters.merchantType !== 'ALL' ||
    filters.registerType !== 'ALL' ||
    filters.nameStatus !== 'ALL' ||
    filters.inviteStatus !== 'ALL' ||
    filters.category !== 'ALL';

  return (
    <section
      aria-label="Merchant Master Directory"
      className="glass-card overflow-hidden"
    >
      {/* Filter Bar Header */}
      <div className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)] flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              <span>Merchant Master Directory</span>
            </h2>
            <span
              data-testid="filtered-count-badge"
              className="glass-badge bg-white/10 text-[var(--text-secondary)] tabular-nums"
            >
              <span className="glass-dot text-[var(--accent-lime-ink)]" aria-hidden="true" />
              <span>
                Showing {merchants.length} of {totalCount}
              </span>
            </span>
            {filters.category !== 'ALL' && (
              <span className="glass-badge bg-sky-500/15 text-[var(--accent-cyan-ink)] border-sky-400/35">
                <span className="glass-dot" aria-hidden="true" />
                <span>Category: {filters.category}</span>
              </span>
            )}
          </div>

          {hasActiveFilters && (
            <LiquidGlassButton
              size="sm"
              onClick={onResetFilters}
            >
              <X className="w-3.5 h-3.5 text-[var(--accent-pink-ink)]" />
              <span>Reset Filters</span>
            </LiquidGlassButton>
          )}
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="filter-search" className="sr-only">
              Search merchant name, CIF, phone, or email
            </label>
            <div className="snail-btn-wrap" data-block="true">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none z-10"
                aria-hidden="true"
              />
              <input
                id="filter-search"
                type="text"
                value={filters.search}
                onChange={(e) =>
                  onChangeFilters({ ...filters, search: e.target.value })
                }
                placeholder="Search Name, CIF, Phone..."
                className="snail-btn snail-input"
              />
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label htmlFor="filter-type" className="sr-only">
              Filter by merchant type
            </label>
            <div className="snail-btn-wrap" data-block="true">
              <TypeableSelect
                id="filter-type"
                ariaLabel="Filter by merchant type"
                value={filters.merchantType}
                onChange={(val) =>
                  onChangeFilters({
                    ...filters,
                    merchantType: val as 'ALL' | MerchantType,
                  })
                }
                options={[
                  { value: 'ALL', label: 'All Merchant Types' },
                  { value: 'In-store', label: 'In-store' },
                  { value: 'Online', label: 'Online' },
                ]}
                className="snail-btn snail-select"
              />
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label htmlFor="filter-reg" className="sr-only">
              Filter by onboarding channel
            </label>
            <div className="snail-btn-wrap" data-block="true">
              <TypeableSelect
                id="filter-reg"
                ariaLabel="Filter by onboarding channel"
                value={filters.registerType}
                onChange={(val) =>
                  onChangeFilters({
                    ...filters,
                    registerType: val as 'ALL' | RegisterType,
                  })
                }
                options={[
                  { value: 'ALL', label: 'All Onboarding Channels' },
                  { value: 'MMP', label: 'MMP' },
                  { value: 'Onsite', label: 'Onsite' },
                  { value: 'Landing Page', label: 'Landing Page' },
                ]}
                className="snail-btn snail-select"
              />
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label htmlFor="filter-namestatus" className="sr-only">
              Filter by verification status
            </label>
            <div className="snail-btn-wrap" data-block="true">
              <TypeableSelect
                id="filter-namestatus"
                ariaLabel="Filter by verification status"
                value={filters.nameStatus}
                onChange={(val) =>
                  onChangeFilters({
                    ...filters,
                    nameStatus: val as 'ALL' | NameStatus,
                  })
                }
                options={[
                  { value: 'ALL', label: 'All Verification Statuses' },
                  { value: 'VERIFIED', label: 'VERIFIED' },
                  { value: 'UNVERIFIED', label: 'UNVERIFIED' },
                ]}
                className="snail-btn snail-select"
              />
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label htmlFor="filter-invitestatus" className="sr-only">
              Filter by invite status
            </label>
            <div className="snail-btn-wrap" data-block="true">
              <TypeableSelect
                id="filter-invitestatus"
                ariaLabel="Filter by invite status"
                value={filters.inviteStatus}
                onChange={(val) =>
                  onChangeFilters({
                    ...filters,
                    inviteStatus: val as 'ALL' | InviteStatus,
                  })
                }
                options={[
                  { value: 'ALL', label: 'All Invite Statuses' },
                  { value: 'Active', label: 'Active' },
                  { value: 'Pending', label: 'Pending' },
                ]}
                className="snail-btn snail-select"
              />
              <div className="snail-btn-shadow" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>

    </section>
  );
}
