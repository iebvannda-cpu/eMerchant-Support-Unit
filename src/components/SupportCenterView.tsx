import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HoverSlideButton } from './HoverSlideButton';
import {
  SUPPORT_COMMUNICATION_TYPES,
  SUPPORT_PRIORITY_LEVELS,
  SUPPORT_STATUS_OPTIONS,
  SUPPORT_TASK_CATEGORIES,
} from '../data/supportHierarchy';
import type {
  Merchant,
  SupportKeyCommunicationType,
  SupportKeyFilters,
  SupportKeyPriority,
  SupportKeySortBy,
  SupportKeyStatus,
  SupportKeyTaskCategory,
  SupportKeyTicket,
  SupportSlaFilter,
  SupportSlaStatus,
} from '../types/merchant';
import {
  buildSupportKeyTicketsCsv,
  computeSupportKeyKpis,
  createInitialSupportKeyDraft,
  DEFAULT_SUPPORT_KEY_FILTERS,
  evaluateSupportTicketSla,
  filterSupportKeyTickets,
  formatSupportTimestamp,
  generateNextSupportKeyTicketId,
  getItemsForSubCategory,
  getSubCategoriesForTaskCategory,
  parseSupportKeyTicketsCsv,
  validateSupportKeyTicketInput,
  type SupportKeyTicketDraft,
} from '../utils/supportKeyLogic';

interface SupportCenterViewProps {
  keyTickets: SupportKeyTicket[];
  merchants: Merchant[];
  staffName: string;
  onSaveKeyTicket: (ticket: SupportKeyTicket, isEdit: boolean) => void;
  onImportKeyTickets: (tickets: SupportKeyTicket[], fileName: string) => void;
  onDeleteKeyTicket: (ticketId: string) => void;
  onInspectMerchant: (merchantId: number) => void;
  onNotify: (message: string) => void;
}

const KEY_PRIORITY_BADGE: Record<SupportKeyPriority, string> = {
  Critical: 'bg-red-500/20 text-red-700 dark:text-red-300',
  High: 'bg-orange-500/20 text-orange-700 dark:text-orange-300',
  Medium: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  Low: 'bg-sky-500/20 text-sky-700 dark:text-sky-300',
};

const SLA_STATUS_BADGE: Record<SupportSlaStatus, string> = {
  Normal:
    'bg-emerald-500/15 text-emerald-700 dark:text-[#4ade80]',
  Warning:
    'bg-amber-500/20 text-amber-800 animate-pulse motion-reduce:animate-none dark:text-[#fbbf24]',
  Overdue:
    'bg-red-500/20 text-red-700 dark:text-[#fca5a5]',
  Cleared:
    'bg-[var(--bg-control)] text-[var(--accent-lime-ink)]',
};

const SLA_STATUS_LABEL: Record<SupportSlaStatus, string> = {
  Normal: 'On Track',
  Warning: 'SLA Warning',
  Overdue: 'Overdue',
  Cleared: 'Cleared',
};

const KEY_STATUS_BADGE: Record<SupportKeyStatus, string> = {
  Open: 'bg-sky-500/15 text-[var(--accent-cyan-ink)]',
  Processing:
    'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  Escalated: 'bg-pink-500/15 text-[var(--accent-pink-ink)]',
  Resolved: 'bg-lime-500/15 text-[var(--accent-lime-ink)]',
  Closed:
    'bg-slate-500/15 text-slate-700 dark:text-[#a0a5af]',
};

export function SupportCenterView({
  keyTickets,
  merchants,
  staffName,
  onSaveKeyTicket,
  onImportKeyTickets,
  onDeleteKeyTicket,
  onInspectMerchant,
  onNotify,
}: SupportCenterViewProps) {
  const [nowClock, setNowClock] = useState<string>(() =>
    formatSupportTimestamp(new Date()),
  );

  // Module 1: Key Input Form State
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [editingCreatedAt, setEditingCreatedAt] = useState<string | null>(null);
  const [draft, setDraft] = useState<SupportKeyTicketDraft>(() =>
    createInitialSupportKeyDraft('24/7 Support'),
  );
  const [formErrors, setFormErrors] = useState<
    Partial<Record<keyof SupportKeyTicketDraft, string>>
  >({});

  // Module 2: Search & Filter State
  const [filters, setFilters] = useState<SupportKeyFilters>(
    DEFAULT_SUPPORT_KEY_FILTERS,
  );
  const [summaryTicket, setSummaryTicket] = useState<SupportKeyTicket | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<SupportKeyTicket | null>(
    null,
  );
  const [elapsedTick, setElapsedTick] = useState(0);

  const formRef = useRef<HTMLElement | null>(null);
  const midInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedTick((prev) => prev + 1);
      setNowClock(formatSupportTimestamp(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const nextTicketId = useMemo(
    () => generateNextSupportKeyTicketId(keyTickets),
    [keyTickets],
  );
  const activeTicketId = editingTicketId ?? nextTicketId;
  const activeCreatedTimestamp = editingCreatedAt ?? nowClock;

  const availableSubCategories = useMemo(() => {
    const base = getSubCategoriesForTaskCategory(draft.taskCategory);
    if (draft.subCategory && !base.includes(draft.subCategory)) {
      return [draft.subCategory, ...base];
    }
    return base;
  }, [draft.taskCategory, draft.subCategory]);

  const availableItems = useMemo(() => {
    const base = getItemsForSubCategory(draft.subCategory);
    if (draft.itemIssue && !base.includes(draft.itemIssue)) {
      return [draft.itemIssue, ...base];
    }
    return base;
  }, [draft.subCategory, draft.itemIssue]);

  const evalNow = useMemo(() => new Date(), [elapsedTick]);

  const filteredKeyTickets = useMemo(
    () => filterSupportKeyTickets(keyTickets, filters, evalNow),
    [keyTickets, filters, evalNow],
  );
  const keyKpis = useMemo(
    () => computeSupportKeyKpis(keyTickets, evalNow),
    [keyTickets, evalNow],
  );

  const hasActiveKeyFilters =
    filters.search.trim() !== '' ||
    filters.taskCategory !== 'ALL' ||
    filters.priority !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.slaStatus !== 'ALL' ||
    Boolean(filters.overSlaOnly);

  const resetFormToNew = (focusMid = false) => {
    setEditingTicketId(null);
    setEditingCreatedAt(null);
    setDraft(createInitialSupportKeyDraft('24/7 Support'));
    setFormErrors({});
    if (focusMid) {
      window.setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        midInputRef.current?.focus();
      }, 40);
    }
  };

  const handleTaskCategoryChange = (nextCategory: SupportKeyTaskCategory) => {
    const nextSubs = getSubCategoriesForTaskCategory(nextCategory);
    const nextSub = nextSubs.includes(draft.subCategory)
      ? draft.subCategory
      : (nextSubs[0] ?? '');
    const nextItems = getItemsForSubCategory(nextSub);
    const nextItem = nextItems.includes(draft.itemIssue)
      ? draft.itemIssue
      : (nextItems[0] ?? '');

    setDraft((prev) => ({
      ...prev,
      taskCategory: nextCategory,
      subCategory: nextSub,
      itemIssue: nextItem,
    }));
    setFormErrors((prev) => ({
      ...prev,
      subCategory: undefined,
      itemIssue: undefined,
    }));
  };

  const handleSubCategoryChange = (nextSub: string) => {
    const nextItems = getItemsForSubCategory(nextSub);
    setDraft((prev) => ({
      ...prev,
      subCategory: nextSub,
      itemIssue: nextItems[0] ?? '',
    }));
    setFormErrors((prev) => ({
      ...prev,
      subCategory: undefined,
      itemIssue: undefined,
    }));
  };

  const handleQuickFillMerchant = (merchantIdStr: string) => {
    if (!merchantIdStr) return;
    const found = merchants.find((m) => String(m.id) === merchantIdStr);
    if (!found) return;

    setDraft((prev) => ({
      ...prev,
      merchantId: found.cif ? `MID-${found.cif}` : `MID-${found.id}`,
      merchantName: found.merchant_name_en,
      accountNumber:
        found.usd_account && found.usd_account !== 'N/A'
          ? found.usd_account
          : found.khr_account,
      contactNumber:
        found.phone && found.phone !== 'N/A'
          ? found.phone
          : found.company_phone,
    }));
    setFormErrors((prev) => ({
      ...prev,
      merchantId: undefined,
      merchantName: undefined,
    }));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateSupportKeyTicketInput(draft);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      onNotify('Please complete required ticket metadata and issue notes');
      return;
    }

    const nowStamp = formatSupportTimestamp(new Date());
    const isEdit = editingTicketId !== null;
    const savedTicket: SupportKeyTicket = {
      id: activeTicketId,
      loggedBy: staffName,
      createdAt: editingCreatedAt ?? nowStamp,
      updatedAt: nowStamp,
      communicationType: draft.communicationType,
      priority: draft.priority,
      taskCategory: draft.taskCategory,
      subCategory: draft.subCategory,
      itemIssue: draft.itemIssue,
      merchantId: draft.merchantId.trim(),
      merchantName: draft.merchantName.trim(),
      terminalId: draft.terminalId.trim() || 'N/A',
      accountNumber: draft.accountNumber.trim() || 'N/A',
      contactNumber: draft.contactNumber.trim() || 'N/A',
      description: draft.description.trim(),
      status: draft.status,
    };

    onSaveKeyTicket(savedTicket, isEdit);
    resetFormToNew(false);
  };

  const handleStartEdit = (ticket: SupportKeyTicket) => {
    setEditingTicketId(ticket.id);
    setEditingCreatedAt(ticket.createdAt);
    setDraft({
      communicationType: ticket.communicationType,
      priority: ticket.priority,
      taskCategory: ticket.taskCategory,
      subCategory: ticket.subCategory,
      itemIssue: ticket.itemIssue,
      merchantId: ticket.merchantId,
      merchantName: ticket.merchantName,
      terminalId: ticket.terminalId === 'N/A' ? '' : ticket.terminalId,
      accountNumber: ticket.accountNumber === 'N/A' ? '' : ticket.accountNumber,
      contactNumber: ticket.contactNumber === 'N/A' ? '' : ticket.contactNumber,
      description: ticket.description,
      status: ticket.status,
    });
    setFormErrors({});
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleExportCsv = () => {
    const targetList =
      filteredKeyTickets.length > 0 ? filteredKeyTickets : keyTickets;
    if (targetList.length === 0) {
      onNotify('No support tickets available to export');
      return;
    }
    const csv = buildSupportKeyTicketsCsv(targetList);
    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Support_24x7_Tickets_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    onNotify(`Exported ${targetList.length} support ticket(s) to CSV`);
  };

  const handleCsvFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseSupportKeyTicketsCsv(text, keyTickets, staffName);
      if (imported.length === 0) {
        onNotify(`No valid ticket rows found in "${file.name}"`);
        return;
      }
      onImportKeyTickets(imported, file.name);
    } catch {
      onNotify(`Unable to parse "${file.name}". Please verify CSV encoding.`);
    }
  };

  const handleCopySummary = async (ticket: SupportKeyTicket) => {
    const text = [
      `Ticket ID: ${ticket.id}`,
      `Status: ${ticket.status} | Priority: ${ticket.priority}`,
      `Channel: ${ticket.communicationType} | Logged By: ${ticket.loggedBy}`,
      `Category: ${ticket.taskCategory} > ${ticket.subCategory} > ${ticket.itemIssue}`,
      `Merchant: ${ticket.merchantName} (${ticket.merchantId})`,
      `TID: ${ticket.terminalId} | Account: ${ticket.accountNumber} | Contact: ${ticket.contactNumber}`,
      `Created: ${ticket.createdAt}`,
      `Notes: ${ticket.description}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied summary for ${ticket.id}`);
    } catch {
      onNotify(`Summary ready for ${ticket.id}`);
    }
  };

  const findLinkedPortfolioMerchant = (ticket: SupportKeyTicket) => {
    const midClean = ticket.merchantId
      .replace(/^MID-/i, '')
      .trim()
      .toLowerCase();
    const nameClean = ticket.merchantName.trim().toLowerCase();
    return merchants.find(
      (m) =>
        m.cif.toLowerCase() === midClean ||
        String(m.id) === midClean ||
        m.merchant_name_en.toLowerCase() === nameClean,
    );
  };

  return (
    <div className="space-y-4">
      {/* Workspace Header Controls */}
      <section className="glass-card p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
            24/7 Merchant Support &amp; Ticket Key Input Workspace
          </h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)]">
            <span>
              Staff: <strong className="text-[var(--text-primary)]">{staffName}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[var(--accent-cyan-ink)]">
              {nowClock}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="glass-capsule-btn px-3.5 py-2 text-[var(--text-secondary)] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="glass-capsule-btn px-3.5 py-2 text-[var(--text-secondary)] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
            <span>Import CSV</span>
          </button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleCsvFileSelected(e)}
            className="hidden"
            aria-label="Import support tickets CSV file"
          />
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section
            aria-label="24/7 Ticket Key Input Metrics"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
          >
            <div className="glass-card p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Total Tickets
              </span>
              <p className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mt-1">
                {keyKpis.total}
              </p>
            </div>
            <div className="glass-card p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Open
              </span>
              <p className="text-2xl font-extrabold text-[var(--accent-cyan-ink)] tabular-nums mt-1">
                {keyKpis.open}
              </p>
            </div>
            <div className="glass-card p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Processing
              </span>
              <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-300 tabular-nums mt-1">
                {keyKpis.processing}
              </p>
            </div>
            <div className="glass-card p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Escalated
              </span>
              <p className="text-2xl font-extrabold text-[var(--accent-pink-ink)] tabular-nums mt-1">
                {keyKpis.escalated}
              </p>
            </div>
            <div className="glass-card p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Resolved / Closed
              </span>
              <p className="text-2xl font-extrabold text-[var(--accent-lime-ink)] tabular-nums mt-1">
                {keyKpis.completedCount}
              </p>
            </div>
            <div className="glass-card p-4">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                Over SLA
              </span>
              <p className="text-2xl font-extrabold text-[var(--status-red-ink)] tabular-nums mt-1">
                {keyKpis.overSla}
              </p>
            </div>
          </section>

          {/* Priority Levels Strip */}
          <section
            aria-label="Priority Levels"
            className="glass-card px-5 py-3 flex flex-wrap items-center justify-between gap-2.5"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Priority Levels
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {SUPPORT_PRIORITY_LEVELS.map((level) => (
                <span
                  key={level}
                  className={`glass-badge font-bold ${KEY_PRIORITY_BADGE[level]}`}
                >
                  <span className="glass-dot" aria-hidden="true" />
                  {level}
                </span>
              ))}
            </div>
          </section>

          {/* Ticket Key Input Form */}
          <section
            ref={formRef}
            aria-label="24/7 Key Input Support Form"
            className="glass-card overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--border-default)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {editingTicketId
                    ? `Editing Ticket ${editingTicketId}`
                    : 'Log Support Ticket'}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)] mt-1">
                  <span className="font-mono font-bold text-[var(--accent-lime-ink)] tabular-nums">
                    {activeTicketId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{staffName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[var(--accent-cyan-ink)] tabular-nums">
                    {activeCreatedTimestamp}
                  </span>
                </div>
              </div>
              {editingTicketId && (
                <button
                  type="button"
                  onClick={() => resetFormToNew(false)}
                  className="glass-capsule-btn px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-5">
              {/* 1. Interaction & Priority Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label
                    htmlFor="sk-comm-type"
                    className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                  >
                    Communication Type
                  </label>
                  <select
                    id="sk-comm-type"
                    value={draft.communicationType}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        communicationType: e.target
                          .value as SupportKeyCommunicationType,
                      }))
                    }
                    className="w-full px-3.5 py-2 glass-input-pill text-xs"
                  >
                    {SUPPORT_COMMUNICATION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="sk-priority"
                    className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                  >
                    Priority Level
                  </label>
                  <select
                    id="sk-priority"
                    value={draft.priority}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        priority: e.target.value as SupportKeyPriority,
                      }))
                    }
                    className="w-full px-3.5 py-2 glass-input-pill text-xs"
                  >
                    {SUPPORT_PRIORITY_LEVELS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 2. Categorization */}
              <div className="pt-4 border-t border-[var(--border-default)] space-y-3">
                <span className="block text-xs font-bold text-[var(--text-primary)]">
                  Issue Categorization
                </span>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="sk-task-category"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Task Category
                    </label>
                    <select
                      id="sk-task-category"
                      value={draft.taskCategory}
                      onChange={(e) =>
                        handleTaskCategoryChange(
                          e.target.value as SupportKeyTaskCategory,
                        )
                      }
                      className="w-full px-3.5 py-2 glass-input-pill text-xs"
                    >
                      {SUPPORT_TASK_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sk-sub-category"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Sub-Category
                    </label>
                    <select
                      id="sk-sub-category"
                      value={draft.subCategory}
                      onChange={(e) => handleSubCategoryChange(e.target.value)}
                      className="w-full px-3.5 py-2 glass-input-pill text-xs"
                    >
                      {availableSubCategories.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                    {formErrors.subCategory && (
                      <p className="text-[11px] text-[var(--status-red-ink)] mt-1">
                        {formErrors.subCategory}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="sk-item-issue"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Item / Issue
                    </label>
                    <select
                      id="sk-item-issue"
                      value={draft.itemIssue}
                      onChange={(e) => {
                        setDraft((prev) => ({
                          ...prev,
                          itemIssue: e.target.value,
                        }));
                        setFormErrors((prev) => ({
                          ...prev,
                          itemIssue: undefined,
                        }));
                      }}
                      className="w-full px-3.5 py-2 glass-input-pill text-xs"
                    >
                      {availableItems.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    {formErrors.itemIssue && (
                      <p className="text-[11px] text-[var(--status-red-ink)] mt-1">
                        {formErrors.itemIssue}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Merchant Metadata Inputs */}
              <div className="pt-4 border-t border-[var(--border-default)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Merchant Metadata
                  </span>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="sk-merchant-quickfill"
                      className="text-[11px] text-[var(--text-muted)]"
                    >
                      Quick-Fill:
                    </label>
                    <select
                      id="sk-merchant-quickfill"
                      defaultValue=""
                      onChange={(e) => {
                        handleQuickFillMerchant(e.target.value);
                        e.target.value = '';
                      }}
                      className="glass-input-pill px-3.5 py-1.5 text-[11px] text-[var(--text-secondary)]"
                    >
                      <option value="">Select from Merchant Directory...</option>
                      {merchants.slice(0, 40).map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          {m.merchant_name_en} (CIF {m.cif})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  <div>
                    <label
                      htmlFor="sk-mid"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Merchant ID (MID) *
                    </label>
                    <input
                      ref={midInputRef}
                      id="sk-mid"
                      type="text"
                      placeholder="e.g. MID-10004921"
                      value={draft.merchantId}
                      onChange={(e) => {
                        setDraft((prev) => ({
                          ...prev,
                          merchantId: e.target.value,
                        }));
                        setFormErrors((prev) => ({
                          ...prev,
                          merchantId: undefined,
                        }));
                      }}
                      className={`w-full px-3.5 py-2 glass-input-pill text-xs ${
                        formErrors.merchantId ? '!border-[#e83e91]' : ''
                      }`}
                    />
                    {formErrors.merchantId && (
                      <p className="text-[11px] text-[var(--status-red-ink)] mt-1">
                        {formErrors.merchantId}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="sk-merchant-name"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Merchant Name *
                    </label>
                    <input
                      id="sk-merchant-name"
                      type="text"
                      placeholder="Registered merchant name"
                      value={draft.merchantName}
                      onChange={(e) => {
                        setDraft((prev) => ({
                          ...prev,
                          merchantName: e.target.value,
                        }));
                        setFormErrors((prev) => ({
                          ...prev,
                          merchantName: undefined,
                        }));
                      }}
                      className={`w-full px-3.5 py-2 glass-input-pill text-xs ${
                        formErrors.merchantName ? '!border-[#e83e91]' : ''
                      }`}
                    />
                    {formErrors.merchantName && (
                      <p className="text-[11px] text-[var(--status-red-ink)] mt-1">
                        {formErrors.merchantName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="sk-tid"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Terminal ID (TID)
                    </label>
                    <input
                      id="sk-tid"
                      type="text"
                      placeholder="e.g. TID-POS-9024"
                      value={draft.terminalId}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          terminalId: e.target.value,
                        }))
                      }
                      className="w-full px-3.5 py-2 glass-input-pill text-xs"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sk-account-no"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Account Number
                    </label>
                    <input
                      id="sk-account-no"
                      type="text"
                      placeholder="e.g. 001294821"
                      value={draft.accountNumber}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          accountNumber: e.target.value,
                        }))
                      }
                      className="w-full px-3.5 py-2 glass-input-pill text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sk-contact-no"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Contact Number
                    </label>
                    <input
                      id="sk-contact-no"
                      type="text"
                      placeholder="e.g. +855 12 889 412"
                      value={draft.contactNumber}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          contactNumber: e.target.value,
                        }))
                      }
                      className="w-full px-3.5 py-2 glass-input-pill text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Case Details & Actions */}
              <div className="pt-4 border-t border-[var(--border-default)] grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-8">
                  <label
                    htmlFor="sk-description"
                    className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                  >
                    Issue Description / Escalation Notes *
                  </label>
                  <textarea
                    id="sk-description"
                    rows={3}
                    placeholder="Document merchant report, root cause checks, escalation routing, and next steps..."
                    value={draft.description}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }));
                      setFormErrors((prev) => ({
                        ...prev,
                        description: undefined,
                      }));
                    }}
                    className={`w-full px-4 py-2.5 glass-textarea text-xs ${
                      formErrors.description ? '!border-[#e83e91]' : ''
                    }`}
                  />
                  {formErrors.description && (
                    <p className="text-[11px] text-[var(--status-red-ink)] mt-1">
                      {formErrors.description}
                    </p>
                  )}
                </div>

                <div className="lg:col-span-4 space-y-3">
                  <div>
                    <label
                      htmlFor="sk-status"
                      className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5"
                    >
                      Ticket Status
                    </label>
                    <select
                      id="sk-status"
                      value={draft.status}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          status: e.target.value as SupportKeyStatus,
                        }))
                      }
                      className="w-full px-3.5 py-2 glass-input-pill text-xs"
                    >
                      {SUPPORT_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => resetFormToNew(false)}
                      className="glass-capsule-btn px-4 py-2 text-[var(--text-secondary)] text-xs font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{editingTicketId ? 'Discard' : 'Clear'}</span>
                    </button>

                    <HoverSlideButton
                      type="submit"
                      textOne={editingTicketId ? 'Save Changes' : 'Submit Ticket'}
                      textTwo={editingTicketId ? 'Update!' : 'Log Case!'}
                    />
                  </div>
                </div>
              </div>
            </form>
          </section>

          {/* Module 2: Ticket Logs & Master Data Table */}
          <section
            aria-label="Ticket Logs and Master Data Table"
            className="glass-card overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--border-default)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Ticket Logs &amp; Master Data Table
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                    Showing {filteredKeyTickets.length} of {keyTickets.length}{' '}
                    logged support ticket(s)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                  <input
                    type="search"
                    aria-label="Search tickets by ID, MID, Merchant Name, TID, or Staff"
                    placeholder="Search ID, MID, Merchant, TID, Staff..."
                    value={filters.search}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        search: e.target.value,
                      }))
                    }
                    className="w-full pl-9 pr-3.5 py-1.5 glass-input-pill text-xs"
                  />
                </div>

                <select
                  aria-label="Filter logs by Task Category"
                  value={filters.taskCategory}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      taskCategory: e.target.value as
                        | 'ALL'
                        | SupportKeyTaskCategory,
                    }))
                  }
                  className="glass-input-pill px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <option value="ALL">All Categories</option>
                  {SUPPORT_TASK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter logs by Priority"
                  value={filters.priority}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      priority: e.target.value as 'ALL' | SupportKeyPriority,
                    }))
                  }
                  className="glass-input-pill px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <option value="ALL">All Priorities</option>
                  {SUPPORT_PRIORITY_LEVELS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter logs by Status"
                  value={filters.status}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      status: e.target.value as 'ALL' | SupportKeyStatus,
                    }))
                  }
                  className="glass-input-pill px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <option value="ALL">All Statuses</option>
                  {SUPPORT_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sort ticket logs"
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      sortBy: e.target.value as SupportKeySortBy,
                    }))
                  }
                  className="glass-input-pill px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <option value="CREATED_DESC">Sort: Newest Created</option>
                  <option value="SLA_DUE_ASC">Sort: SLA Due Date</option>
                  <option value="SLA_REMAINING_ASC">
                    Sort: SLA Urgency
                  </option>
                </select>

                {hasActiveKeyFilters && (
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_SUPPORT_KEY_FILTERS)}
                    className="glass-capsule-btn glass-capsule-btn-lime px-3 py-1.5 text-xs font-semibold"
                  >
                    Reset
                  </button>
                )}
              </div>

              {/* SLA Status Quick Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
                <div
                  role="group"
                  aria-label="Filter logs by SLA status"
                  className="glass-tab-bar flex-wrap"
                >
                  {(
                    [
                      { id: 'ALL', label: `All (${keyKpis.total})` },
                      {
                        id: 'SLA_BREACHED',
                        label: `SLA Breached (${keyKpis.overSla})`,
                      },
                      {
                        id: 'SLA_WARNING',
                        label: `SLA Warning (${keyKpis.slaWarning})`,
                      },
                      {
                        id: 'ON_TRACK',
                        label: `On Track (${keyKpis.onTrack})`,
                      },
                    ] as Array<{ id: SupportSlaFilter; label: string }>
                  ).map((btn) => {
                    const active = filters.slaStatus === btn.id;
                    const activeTint =
                      btn.id === 'SLA_BREACHED'
                        ? '!bg-red-500/20 !text-red-700 dark:!text-[#fca5a5] !border-red-500/50'
                        : btn.id === 'SLA_WARNING'
                          ? '!bg-amber-500/20 !text-amber-800 dark:!text-[#fbbf24] !border-amber-500/50'
                          : btn.id === 'ON_TRACK'
                            ? '!bg-emerald-500/20 !text-emerald-700 dark:!text-[#4ade80] !border-emerald-500/50'
                            : '';
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        aria-pressed={active}
                        data-active={active ? 'true' : undefined}
                        onClick={() =>
                          setFilters((prev) => ({
                            ...prev,
                            slaStatus: btn.id,
                            overSlaOnly: false,
                          }))
                        }
                        className={`glass-tab tabular-nums ${
                          active ? activeTint : ''
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {filteredKeyTickets.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  No support tickets match the active search or filters
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Adjust your filters or log a new 24/7 support case above.
                </p>
                <div className="flex justify-center gap-2">
                  {hasActiveKeyFilters && (
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_SUPPORT_KEY_FILTERS)}
                      className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Clear Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => resetFormToNew(true)}
                    className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold"
                  >
                    New Ticket
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-default)] bg-[var(--bg-thead)] text-[11px] font-semibold text-[var(--text-muted)]">
                      <th className="py-3 px-2 whitespace-nowrap">Ticket ID</th>
                      <th className="py-3 px-2 whitespace-nowrap">
                        Merchant &amp; MID / TID
                      </th>
                      <th className="py-3 px-2 whitespace-nowrap">
                        Categorization
                      </th>
                      <th className="py-3 px-2 whitespace-nowrap">Priority</th>
                      <th className="py-3 px-2 whitespace-nowrap">Status</th>
                      <th className="py-3 px-2 whitespace-nowrap">
                        SLA Due Date
                      </th>
                      <th className="py-3 px-2 whitespace-nowrap">
                        SLA Countdown / Status
                      </th>
                      <th className="py-3 px-2 whitespace-nowrap">
                        Staff &amp; Channel
                      </th>
                      <th className="py-3 px-2 text-right whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)] text-xs">
                    {filteredKeyTickets.map((ticket) => {
                      const sla = evaluateSupportTicketSla(ticket, evalNow);
                      return (
                      <tr
                        key={ticket.id}
                        className={
                          sla.isApproachingBreachHighlight
                            ? 'bg-orange-500/12 hover:bg-orange-500/18 ring-1 ring-inset ring-orange-500/45 transition-colors'
                            : 'hover:bg-[var(--hover-row)] transition-colors'
                        }
                      >
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <span className="font-mono text-[11px] font-bold text-[var(--accent-cyan-ink)] tabular-nums block">
                            {ticket.id}
                          </span>
                          {sla.status === 'Overdue' && (
                            <span className="text-[10px] font-bold text-[var(--status-red-ink)]">
                              Over SLA
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 align-top max-w-[145px]">
                          <p className="font-bold text-[var(--text-primary)] truncate" title={ticket.merchantName}>
                            {ticket.merchantName}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums mt-0.5 truncate">
                            {ticket.merchantId} · {ticket.terminalId}
                          </p>
                        </td>
                        <td className="py-3 px-2 align-top max-w-[175px]">
                          <p className="font-semibold text-[var(--text-secondary)] leading-snug truncate" title={`${ticket.taskCategory} · ${ticket.itemIssue}`}>
                            {ticket.taskCategory} ·{' '}
                            <span className="text-[var(--accent-lime-ink)]">
                              {ticket.itemIssue}
                            </span>
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate" title={ticket.subCategory}>
                            {ticket.subCategory}
                          </p>
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <span className={`glass-badge ${KEY_PRIORITY_BADGE[ticket.priority]}`}>
                            <span className="glass-dot" aria-hidden="true" />
                            {ticket.priority}
                          </span>
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <span className={`glass-badge ${KEY_STATUS_BADGE[ticket.status]}`}>
                            <span className="glass-dot" aria-hidden="true" />
                            {ticket.status}
                          </span>
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <p className="font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                            {sla.dueDatePart}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
                            {sla.dueTimePart}
                          </p>
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <span className={`glass-badge ${SLA_STATUS_BADGE[sla.status]}`}>
                            <span className="glass-dot" aria-hidden="true" />
                            {SLA_STATUS_LABEL[sla.status]}
                          </span>
                          <p
                            className={`font-mono text-[11px] font-bold tabular-nums mt-1 ${
                              sla.status === 'Overdue'
                                ? 'text-[var(--status-red-ink)]'
                                : sla.status === 'Warning'
                                  ? 'text-amber-700 dark:text-[#fbbf24]'
                                  : sla.status === 'Cleared'
                                    ? 'text-[var(--accent-lime-ink)]'
                                    : 'text-emerald-700 dark:text-[#4ade80]'
                            }`}
                          >
                            {sla.countdownText}
                          </p>
                          {sla.isApproachingBreachHighlight && (
                            <span className="text-[10px] font-semibold text-orange-700 dark:text-[#fb923c] block">
                              &lt;30m to Breach
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap">
                          <p className="font-medium text-[var(--text-secondary)] text-[11px] truncate max-w-[125px]" title={`${ticket.loggedBy} · ${ticket.communicationType}`}>
                            {ticket.loggedBy} · {ticket.communicationType}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
                            {ticket.createdAt.slice(5)}
                          </p>
                        </td>
                        <td className="py-3 px-2 align-top whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSummaryTicket(ticket)}
                              title="View ticket summary"
                              aria-label={`View summary for ${ticket.id}`}
                              className="glass-capsule-btn glass-capsule-btn-sky p-2"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(ticket)}
                              title="Edit ticket"
                              aria-label={`Edit ${ticket.id}`}
                              className="glass-capsule-btn p-2 text-[var(--accent-lime-ink)]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ticket)}
                              title="Delete ticket"
                              aria-label={`Delete ${ticket.id}`}
                              className="glass-capsule-btn glass-capsule-btn-rose p-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

      {/* Ticket Summary Modal */}
      {summaryTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="summary-modal-title"
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl glass-modal rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-3">
              <div>
                <h4
                  id="summary-modal-title"
                  className="text-sm font-bold text-[var(--text-primary)] font-mono"
                >
                  {summaryTicket.id} · Support Case Summary
                </h4>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Logged by {summaryTicket.loggedBy} · Created{' '}
                  {summaryTicket.createdAt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryTicket(null)}
                aria-label="Close summary modal"
                className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 divide-y divide-[var(--border-default)] text-xs">
              <div className="pb-3.5 space-y-2">
                {(() => {
                  const summarySla = evaluateSupportTicketSla(summaryTicket, evalNow);
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`glass-badge px-2.5 py-1 ${KEY_PRIORITY_BADGE[summaryTicket.priority]}`}>
                          <span className="glass-dot" aria-hidden="true" />
                          {summaryTicket.priority}
                        </span>
                        <span className={`glass-badge px-2.5 py-1 ${KEY_STATUS_BADGE[summaryTicket.status]}`}>
                          <span className="glass-dot" aria-hidden="true" />
                          {summaryTicket.status}
                        </span>
                        <span className={`glass-badge px-2.5 py-1 ${SLA_STATUS_BADGE[summarySla.status]}`}>
                          <span className="glass-dot" aria-hidden="true" />
                          {SLA_STATUS_LABEL[summarySla.status]}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-[11px] text-[var(--text-muted)] block">
                          Due: {summarySla.dueTimestamp}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            summarySla.status === 'Overdue'
                              ? 'text-[var(--status-red-ink)]'
                              : summarySla.status === 'Warning'
                                ? 'text-amber-700 dark:text-[#fbbf24]'
                                : summarySla.status === 'Cleared'
                                  ? 'text-[var(--accent-lime-ink)]'
                                  : 'text-emerald-700 dark:text-[#4ade80]'
                          }`}
                        >
                          {summarySla.countdownText}
                        </span>
                      </div>
                    </div>
                  );
                })()}
                <p className="text-[var(--text-muted)]">
                  Channel: {summaryTicket.communicationType} · Updated{' '}
                  {summaryTicket.updatedAt}
                </p>
              </div>

              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[11px] text-[var(--text-muted)]">Merchant</span>
                  <p className="font-bold text-[var(--text-primary)] mt-0.5">
                    {summaryTicket.merchantName}
                  </p>
                  <p className="text-[11px] font-mono text-[var(--accent-cyan-ink)] mt-0.5">
                    {summaryTicket.merchantId}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Terminal / Settlement / Contact
                  </span>
                  <p className="font-mono text-[var(--text-secondary)] mt-0.5">
                    TID: {summaryTicket.terminalId} · Acct:{' '}
                    {summaryTicket.accountNumber}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {summaryTicket.contactNumber}
                  </p>
                </div>
              </div>

              <div className="py-3.5 space-y-1">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Categorization Path
                </span>
                <p className="font-semibold text-[var(--text-primary)]">
                  {summaryTicket.taskCategory} → {summaryTicket.subCategory}
                </p>
                <p className="font-bold text-[var(--accent-lime-ink)]">
                  {summaryTicket.itemIssue}
                </p>
              </div>

              <div className="pt-3.5 space-y-1">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Issue Description / Escalation Notes
                </span>
                <p className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {summaryTicket.description}
                </p>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[var(--border-default)] flex flex-wrap items-center justify-between gap-2">
              <div>
                {(() => {
                  const matched = findLinkedPortfolioMerchant(summaryTicket);
                  return matched ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSummaryTicket(null);
                        onInspectMerchant(matched.id);
                      }}
                      className="glass-capsule-btn glass-capsule-btn-sky px-3.5 py-1.5 text-xs font-semibold"
                    >
                      Inspect Merchant Profile
                    </button>
                  ) : null;
                })()}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySummary(summaryTicket)}
                  className="glass-capsule-btn px-3.5 py-1.5 text-[var(--text-secondary)] text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Summary</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = summaryTicket;
                    setSummaryTicket(null);
                    handleStartEdit(target);
                  }}
                  className="glass-capsule-btn glass-capsule-btn-lime px-4 py-1.5 text-xs font-bold"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Ticket</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md glass-modal rounded-3xl p-6 space-y-4">
            <div className="space-y-1">
              <h4
                id="delete-modal-title"
                className="text-sm font-bold text-[var(--text-primary)]"
              >
                Delete Support Ticket {deleteTarget.id}?
              </h4>
              <p className="text-xs text-[var(--text-muted)]">
                This removes{' '}
                <strong className="text-[var(--text-primary)]">
                  {deleteTarget.merchantName}
                </strong>{' '}
                ({deleteTarget.itemIssue}) from the 24/7 ticket logs.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteKeyTicket(deleteTarget.id);
                  if (editingTicketId === deleteTarget.id) {
                    resetFormToNew(false);
                  }
                  setDeleteTarget(null);
                }}
                className="glass-capsule-btn glass-capsule-btn-rose px-4 py-2 text-xs font-bold"
              >
                Delete Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
