import {
  ALL_SUB_CATEGORIES,
  CATEGORY_TO_SUBCATEGORIES,
  SUB_CATEGORY_ITEMS,
  SUPPORT_COMMUNICATION_TYPES,
  SUPPORT_PRIORITY_LEVELS,
  SUPPORT_STATUS_OPTIONS,
  SUPPORT_TASK_CATEGORIES,
} from '../data/supportHierarchy';
import type {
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

export const DEFAULT_SUPPORT_KEY_FILTERS: SupportKeyFilters = {
  search: '',
  taskCategory: 'ALL',
  priority: 'ALL',
  status: 'ALL',
  slaStatus: 'ALL',
  sortBy: 'CREATED_DESC',
  overSlaOnly: false,
};

export interface SupportSlaRule {
  priority: SupportKeyPriority;
  targetLabel: string;
  modeLabel: string;
  description: string;
  targetMs: number;
  workingDays: number | null;
  badgeHex: string;
}

export const SUPPORT_SLA_RULES: Record<SupportKeyPriority, SupportSlaRule> = {
  Critical: {
    priority: 'Critical',
    targetLabel: '2 Hours',
    modeLabel: '24/7 immediate',
    description: 'Solution within 2 Hours (24/7 immediate countdown)',
    targetMs: 2 * 60 * 60 * 1000,
    workingDays: null,
    badgeHex: '#DC2626',
  },
  High: {
    priority: 'High',
    targetLabel: '24 Hours',
    modeLabel: 'Calendar day',
    description: 'Solution within 24 Hours (Calendar day countdown)',
    targetMs: 24 * 60 * 60 * 1000,
    workingDays: null,
    badgeHex: '#EA580C',
  },
  Medium: {
    priority: 'Medium',
    targetLabel: '2 Working Days',
    modeLabel: 'Excludes Sat/Sun',
    description: 'Solution within 2 Working Days (Excludes Sat/Sun)',
    targetMs: 2 * 24 * 60 * 60 * 1000,
    workingDays: 2,
    badgeHex: '#D97706',
  },
  Low: {
    priority: 'Low',
    targetLabel: '5 Working Days',
    modeLabel: 'Excludes Sat/Sun',
    description: 'Solution within 5 Working Days Maximum (Excludes Sat/Sun)',
    targetMs: 5 * 24 * 60 * 60 * 1000,
    workingDays: 5,
    badgeHex: '#2563EB',
  },
};

export const APPROACHING_BREACH_WINDOW_MS = 30 * 60 * 1000;

export interface SupportKeyTicketDraft {
  communicationType: SupportKeyCommunicationType;
  priority: SupportKeyPriority;
  taskCategory: SupportKeyTaskCategory;
  subCategory: string;
  itemIssue: string;
  merchantId: string;
  merchantName: string;
  terminalId: string;
  accountNumber: string;
  contactNumber: string;
  description: string;
  status: SupportKeyStatus;
}

export function formatSupportTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatSupportDateStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate(),
  )}`;
}

export function generateNextSupportKeyTicketId(
  existingTickets: SupportKeyTicket[],
  date: Date = new Date(),
): string {
  const stamp = formatSupportDateStamp(date);
  const prefix = `TCK-${stamp}-`;
  let maxSeq = 0;

  for (const t of existingTickets) {
    if (t.id.startsWith(prefix)) {
      const seq = Number.parseInt(t.id.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function getSubCategoriesForTaskCategory(
  category: SupportKeyTaskCategory,
): string[] {
  return CATEGORY_TO_SUBCATEGORIES[category] ?? ALL_SUB_CATEGORIES;
}

export function getItemsForSubCategory(subCategory: string): string[] {
  return SUB_CATEGORY_ITEMS[subCategory] ?? [];
}

export function createInitialSupportKeyDraft(
  category: SupportKeyTaskCategory = '24/7 Support',
): SupportKeyTicketDraft {
  const subCategories = getSubCategoriesForTaskCategory(category);
  const firstSub = subCategories[0] ?? ALL_SUB_CATEGORIES[0];
  const firstItem = getItemsForSubCategory(firstSub)[0] ?? '';

  return {
    communicationType: 'Phone call',
    priority: 'Medium',
    taskCategory: category,
    subCategory: firstSub,
    itemIssue: firstItem,
    merchantId: '',
    merchantName: '',
    terminalId: '',
    accountNumber: '',
    contactNumber: '',
    description: '',
    status: 'Open',
  };
}

export function validateSupportKeyTicketInput(
  draft: SupportKeyTicketDraft,
): { valid: boolean; errors: Partial<Record<keyof SupportKeyTicketDraft, string>> } {
  const errors: Partial<Record<keyof SupportKeyTicketDraft, string>> = {};

  if (!draft.merchantId.trim()) {
    errors.merchantId = 'Merchant ID (MID) is required';
  }
  if (!draft.merchantName.trim()) {
    errors.merchantName = 'Merchant Name is required';
  }
  if (!draft.subCategory.trim()) {
    errors.subCategory = 'Sub-Category is required';
  }
  if (!draft.itemIssue.trim()) {
    errors.itemIssue = 'Item / Issue is required';
  }
  if (!draft.description.trim()) {
    errors.description = 'Issue description or escalation notes are required';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function parseSupportTimestamp(ts: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(
    ts.trim(),
  );
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? '0');
  const d = new Date(year, month, day, hour, minute, second);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export function addWorkingDays(startDate: Date, workingDays: number): Date {
  const result = new Date(startDate.getTime());
  const dayOfWeek = result.getDay();

  // Weekend creation starts counting from Monday 00:00:00
  if (dayOfWeek === 6) {
    result.setDate(result.getDate() + 2);
    result.setHours(0, 0, 0, 0);
  } else if (dayOfWeek === 0) {
    result.setDate(result.getDate() + 1);
    result.setHours(0, 0, 0, 0);
  }

  let remaining = workingDays;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return result;
}

export function computeSlaDueDate(
  createdAt: string,
  priority: SupportKeyPriority,
): Date | null {
  const createdMs = parseSupportTimestamp(createdAt);
  if (createdMs === null) return null;
  const rule = SUPPORT_SLA_RULES[priority];
  if (rule.workingDays !== null) {
    return addWorkingDays(new Date(createdMs), rule.workingDays);
  }
  return new Date(createdMs + rule.targetMs);
}

export function formatSlaCountdownCounter(remainingMs: number): string {
  const isNegative = remainingMs < 0;
  const absSeconds = Math.floor(Math.abs(remainingMs) / 1000);
  const days = Math.floor(absSeconds / 86400);
  const hours = Math.floor((absSeconds % 86400) / 3600);
  const minutes = Math.floor((absSeconds % 3600) / 60);
  const seconds = absSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const sign = isNegative ? '-' : '';

  if (days > 0) {
    return `${sign}${days}d ${pad(hours)}h ${pad(minutes)}m`;
  }
  return `${sign}${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

export interface SupportTicketSlaEvaluation {
  rule: SupportSlaRule;
  dueDate: Date | null;
  dueMs: number | null;
  dueTimestamp: string;
  dueDatePart: string;
  dueTimePart: string;
  remainingMs: number;
  remainingRatio: number;
  status: SupportSlaStatus;
  countdownText: string;
  isApproachingBreachHighlight: boolean;
}

export function evaluateSupportTicketSla(
  ticket: SupportKeyTicket,
  now: Date = new Date(),
): SupportTicketSlaEvaluation {
  const rule = SUPPORT_SLA_RULES[ticket.priority];
  const dueDate = computeSlaDueDate(ticket.createdAt, ticket.priority);
  const dueMs = dueDate ? dueDate.getTime() : null;
  const dueTimestamp = dueDate ? formatSupportTimestamp(dueDate) : 'N/A';
  const [dueDatePart = 'N/A', dueTimePart = ''] = dueTimestamp.split(' ');
  const isCompleted =
    ticket.status === 'Resolved' || ticket.status === 'Closed';

  if (dueMs === null) {
    return {
      rule,
      dueDate: null,
      dueMs: null,
      dueTimestamp: 'N/A',
      dueDatePart: 'N/A',
      dueTimePart: '',
      remainingMs: 0,
      remainingRatio: 1,
      status: isCompleted ? 'Cleared' : 'Normal',
      countdownText: isCompleted ? 'Cleared' : 'N/A',
      isApproachingBreachHighlight: false,
    };
  }

  const remainingMs = dueMs - now.getTime();
  const remainingRatio = remainingMs / rule.targetMs;

  if (isCompleted) {
    return {
      rule,
      dueDate,
      dueMs,
      dueTimestamp,
      dueDatePart,
      dueTimePart,
      remainingMs,
      remainingRatio,
      status: 'Cleared',
      countdownText: 'Cleared',
      isApproachingBreachHighlight: false,
    };
  }

  let status: SupportSlaStatus = 'Normal';
  if (remainingMs <= 0) {
    status = 'Overdue';
  } else if (remainingRatio <= 0.2) {
    status = 'Warning';
  }

  const isApproachingBreachHighlight =
    (ticket.priority === 'Critical' || ticket.priority === 'High') &&
    remainingMs > 0 &&
    remainingMs < APPROACHING_BREACH_WINDOW_MS;

  return {
    rule,
    dueDate,
    dueMs,
    dueTimestamp,
    dueDatePart,
    dueTimePart,
    remainingMs,
    remainingRatio,
    status,
    countdownText: formatSlaCountdownCounter(remainingMs),
    isApproachingBreachHighlight,
  };
}

export function isSupportKeyTicketOverSla(
  ticket: SupportKeyTicket,
  now: Date = new Date(),
): boolean {
  return evaluateSupportTicketSla(ticket, now).status === 'Overdue';
}

export function getSupportKeyOverdueMinutes(
  ticket: SupportKeyTicket,
  now: Date = new Date(),
): number {
  const evaluation = evaluateSupportTicketSla(ticket, now);
  if (evaluation.status !== 'Overdue') return 0;
  return Math.max(1, Math.floor(Math.abs(evaluation.remainingMs) / 60_000));
}

export function filterSupportKeyTickets(
  tickets: SupportKeyTicket[],
  filters: SupportKeyFilters,
  now: Date = new Date(),
): SupportKeyTicket[] {
  const query = filters.search.trim().toLowerCase();
  const activeSlaFilter: SupportSlaFilter =
    filters.overSlaOnly && filters.slaStatus === 'ALL'
      ? 'SLA_BREACHED'
      : filters.slaStatus;

  const filtered = tickets.filter((ticket) => {
    if (
      filters.taskCategory !== 'ALL' &&
      ticket.taskCategory !== filters.taskCategory
    ) {
      return false;
    }
    if (filters.priority !== 'ALL' && ticket.priority !== filters.priority) {
      return false;
    }
    if (filters.status !== 'ALL' && ticket.status !== filters.status) {
      return false;
    }
    if (activeSlaFilter !== 'ALL') {
      const sla = evaluateSupportTicketSla(ticket, now);
      if (activeSlaFilter === 'SLA_BREACHED' && sla.status !== 'Overdue') {
        return false;
      }
      if (activeSlaFilter === 'SLA_WARNING' && sla.status !== 'Warning') {
        return false;
      }
      if (activeSlaFilter === 'ON_TRACK' && sla.status !== 'Normal') {
        return false;
      }
    }
    if (query) {
      const haystack = [
        ticket.id,
        ticket.merchantId,
        ticket.merchantName,
        ticket.terminalId,
        ticket.loggedBy,
        ticket.accountNumber,
        ticket.contactNumber,
        ticket.taskCategory,
        ticket.subCategory,
        ticket.itemIssue,
        ticket.description,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const sortBy: SupportKeySortBy = filters.sortBy ?? 'CREATED_DESC';
  if (sortBy === 'CREATED_DESC') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    const slaA = evaluateSupportTicketSla(a, now);
    const slaB = evaluateSupportTicketSla(b, now);
    const completedA = slaA.status === 'Cleared' ? 1 : 0;
    const completedB = slaB.status === 'Cleared' ? 1 : 0;
    if (completedA !== completedB) return completedA - completedB;

    if (sortBy === 'SLA_DUE_ASC') {
      return (slaA.dueMs ?? Number.MAX_SAFE_INTEGER) - (slaB.dueMs ?? Number.MAX_SAFE_INTEGER);
    }
    return slaA.remainingMs - slaB.remainingMs;
  });
}

export function computeSupportKeyKpis(
  tickets: SupportKeyTicket[],
  now: Date = new Date(),
) {
  let open = 0;
  let processing = 0;
  let escalated = 0;
  let resolved = 0;
  let closed = 0;
  let criticalActive = 0;
  let overSla = 0;
  let slaWarning = 0;
  let onTrack = 0;

  for (const t of tickets) {
    if (t.status === 'Open') open += 1;
    else if (t.status === 'Processing') processing += 1;
    else if (t.status === 'Escalated') escalated += 1;
    else if (t.status === 'Resolved') resolved += 1;
    else if (t.status === 'Closed') closed += 1;

    if (
      t.priority === 'Critical' &&
      t.status !== 'Resolved' &&
      t.status !== 'Closed'
    ) {
      criticalActive += 1;
    }

    const sla = evaluateSupportTicketSla(t, now);
    if (sla.status === 'Overdue') overSla += 1;
    else if (sla.status === 'Warning') slaWarning += 1;
    else if (sla.status === 'Normal') onTrack += 1;
  }

  return {
    total: tickets.length,
    open,
    processing,
    escalated,
    resolved,
    closed,
    activeCount: open + processing + escalated,
    completedCount: resolved + closed,
    criticalActive,
    overSla,
    slaWarning,
    onTrack,
  };
}

const CSV_HEADERS = [
  'Ticket ID',
  'Logged By',
  'Created At',
  'Updated At',
  'Communication Type',
  'Priority',
  'Task Category',
  'Sub-Category',
  'Item / Issue',
  'MID',
  'Merchant Name',
  'TID',
  'Account Number',
  'Contact Number',
  'Status',
  'Issue Description',
] as const;

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildSupportKeyTicketsCsv(tickets: SupportKeyTicket[]): string {
  const lines = [
    CSV_HEADERS.map((h) => escapeCsvCell(h)).join(','),
    ...tickets.map((t) =>
      [
        t.id,
        t.loggedBy,
        t.createdAt,
        t.updatedAt,
        t.communicationType,
        t.priority,
        t.taskCategory,
        t.subCategory,
        t.itemIssue,
        t.merchantId,
        t.merchantName,
        t.terminalId,
        t.accountNumber,
        t.contactNumber,
        t.status,
        t.description,
      ]
        .map((cell) => escapeCsvCell(String(cell ?? '')))
        .join(','),
    ),
  ];
  return lines.join('\r\n');
}

export function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

function matchEnum<T extends string>(
  raw: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const normalized = raw.trim().toLowerCase();
  const found = allowed.find((item) => item.toLowerCase() === normalized);
  return found ?? fallback;
}

export function parseSupportKeyTicketsCsv(
  csvText: string,
  existingTickets: SupportKeyTicket[],
  defaultStaffName: string,
): SupportKeyTicket[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headerRow = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (candidates: string[], fallbackIndex: number): number => {
    for (const c of candidates) {
      const found = headerRow.findIndex((h) => h === c || h.includes(c));
      if (found !== -1) return found;
    }
    return fallbackIndex;
  };

  const colMap = {
    id: idx(['ticket id', 'id'], 0),
    loggedBy: idx(['logged by', 'staff'], 1),
    createdAt: idx(['created at', 'created'], 2),
    updatedAt: idx(['updated at', 'updated'], 3),
    communicationType: idx(['communication type', 'communication'], 4),
    priority: idx(['priority'], 5),
    taskCategory: idx(['task category', 'category'], 6),
    subCategory: idx(['sub-category', 'subcategory', 'sub category'], 7),
    itemIssue: idx(['item / issue', 'item', 'issue'], 8),
    merchantId: idx(['mid', 'merchant id'], 9),
    merchantName: idx(['merchant name'], 10),
    terminalId: idx(['tid', 'terminal id'], 11),
    accountNumber: idx(['account number', 'account'], 12),
    contactNumber: idx(['contact number', 'contact', 'phone'], 13),
    status: idx(['status'], 14),
    description: idx(['issue description', 'description', 'notes'], 15),
  };

  const workingList = [...existingTickets];
  const parsed: SupportKeyTicket[] = [];
  const now = new Date();
  const nowStamp = formatSupportTimestamp(now);

  for (const dataRow of rows.slice(1)) {
    const getCell = (colIdx: number) => (dataRow[colIdx] ?? '').trim();
    const rawMid = getCell(colMap.merchantId);
    const rawName = getCell(colMap.merchantName);
    if (!rawMid && !rawName) continue;

    const rawId = getCell(colMap.id).replace(/[^a-zA-Z0-9_-]/g, '');
    const ticketId =
      rawId && /^TCK-[a-zA-Z0-9_-]+$/.test(rawId)
        ? rawId
        : generateNextSupportKeyTicketId(workingList, now);

    const taskCategory = matchEnum(
      getCell(colMap.taskCategory),
      SUPPORT_TASK_CATEGORIES,
      '24/7 Support',
    );
    const validSubs = getSubCategoriesForTaskCategory(taskCategory);
    const rawSub = getCell(colMap.subCategory);
    const matchedSub = validSubs.find(
      (s) => s.toLowerCase() === rawSub.toLowerCase(),
    );
    const subCategory =
      matchedSub ??
      validSubs[0] ??
      ALL_SUB_CATEGORIES[0];

    const subItems = getItemsForSubCategory(subCategory);
    const rawItem = getCell(colMap.itemIssue);
    const matchedItem = subItems.find(
      (item) => item.toLowerCase() === rawItem.toLowerCase(),
    );
    const itemIssue =
      matchedItem ??
      (matchedSub && rawItem
        ? rawItem
        : subItems[0] || 'Merchant & Technical Issue Inquiry');

    const ticket: SupportKeyTicket = {
      id: ticketId,
      loggedBy: getCell(colMap.loggedBy) || defaultStaffName,
      createdAt: getCell(colMap.createdAt) || nowStamp,
      updatedAt: getCell(colMap.updatedAt) || nowStamp,
      communicationType: matchEnum(
        getCell(colMap.communicationType),
        SUPPORT_COMMUNICATION_TYPES,
        'Phone call',
      ),
      priority: matchEnum(
        getCell(colMap.priority),
        SUPPORT_PRIORITY_LEVELS,
        'Medium',
      ),
      taskCategory,
      subCategory,
      itemIssue,
      merchantId: rawMid || 'MID-UNSPECIFIED',
      merchantName: rawName || 'Imported Merchant',
      terminalId: getCell(colMap.terminalId) || 'N/A',
      accountNumber: getCell(colMap.accountNumber) || 'N/A',
      contactNumber: getCell(colMap.contactNumber) || 'N/A',
      status: matchEnum(
        getCell(colMap.status).trim().toLowerCase() === 'pending'
          ? 'Processing'
          : getCell(colMap.status),
        SUPPORT_STATUS_OPTIONS,
        'Open',
      ),
      description:
        getCell(colMap.description) ||
        `${taskCategory} — ${subCategory}: ${itemIssue}`,
    };

    workingList.unshift(ticket);
    parsed.push(ticket);
  }

  return parsed;
}
