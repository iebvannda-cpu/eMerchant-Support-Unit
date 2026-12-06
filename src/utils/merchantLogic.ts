import type {
  MakerCheckerRequest,
  Merchant,
  MerchantFilters,
  RegisterType,
} from '../types/merchant';
import { sanitizeWebsiteField } from './urlSecurity';

export const DEFAULT_FILTERS: MerchantFilters = {
  search: '',
  merchantType: 'ALL',
  registerType: 'ALL',
  nameStatus: 'ALL',
  inviteStatus: 'ALL',
  category: 'ALL',
};

export function hasConfiguredAccount(value: string | undefined | null): boolean {
  const trimmed = String(value ?? '').trim();
  return trimmed !== '' && trimmed.toUpperCase() !== 'N/A';
}

export function filterMerchants(
  merchants: Merchant[],
  filters: MerchantFilters,
): Merchant[] {
  const query = filters.search.trim().toLowerCase();

  return merchants.filter((m) => {
    const matchesSearch =
      !query ||
      m.merchant_name_en.toLowerCase().includes(query) ||
      m.merchant_name_kh.toLowerCase().includes(query) ||
      m.trading_name_en.toLowerCase().includes(query) ||
      m.trading_name_kh.toLowerCase().includes(query) ||
      m.cif.toLowerCase().includes(query) ||
      m.new_cif.toLowerCase().includes(query) ||
      m.phone.toLowerCase().includes(query) ||
      m.company_phone.toLowerCase().includes(query) ||
      m.email.toLowerCase().includes(query) ||
      m.company_email.toLowerCase().includes(query);

    const matchesType =
      filters.merchantType === 'ALL' || m.merchant_type === filters.merchantType;

    const matchesReg =
      filters.registerType === 'ALL' || m.register_type === filters.registerType;

    const matchesNameStatus =
      filters.nameStatus === 'ALL' || m.name_status === filters.nameStatus;

    const matchesInviteStatus =
      filters.inviteStatus === 'ALL' || m.invite_status === filters.inviteStatus;

    const matchesCategory =
      filters.category === 'ALL' || m.business_category === filters.category;

    return (
      matchesSearch &&
      matchesType &&
      matchesReg &&
      matchesNameStatus &&
      matchesInviteStatus &&
      matchesCategory
    );
  });
}

export interface PortfolioKpis {
  totalMerchants: number;
  activeMerchants: number;
  frozenMerchants: number;
  totalOutlets: number;
  avgOutlets: string;
  instoreCount: number;
  onlineCount: number;
  instorePct: number;
  onlinePct: number;
  verifiedCount: number;
  verificationRate: number;
}

export function computePortfolioKpis(merchants: Merchant[]): PortfolioKpis {
  const totalMerchants = merchants.length;
  const activeMerchants = merchants.filter(
    (m) => m.gateway_status === 'Active',
  ).length;
  const frozenMerchants = totalMerchants - activeMerchants;
  const totalOutlets = merchants.reduce((acc, m) => acc + m.outlets, 0);
  const avgOutlets =
    totalMerchants > 0 ? (totalOutlets / totalMerchants).toFixed(2) : '0.00';

  const instoreCount = merchants.filter(
    (m) => m.merchant_type === 'In-store',
  ).length;
  const onlineCount = merchants.filter(
    (m) => m.merchant_type === 'Online',
  ).length;
  const instorePct =
    totalMerchants > 0 ? Math.round((instoreCount / totalMerchants) * 100) : 0;
  const onlinePct =
    totalMerchants > 0 ? Math.round((onlineCount / totalMerchants) * 100) : 0;

  const verifiedCount = merchants.filter(
    (m) => m.name_status === 'VERIFIED',
  ).length;
  const verificationRate =
    totalMerchants > 0 ? Math.round((verifiedCount / totalMerchants) * 100) : 0;

  return {
    totalMerchants,
    activeMerchants,
    frozenMerchants,
    totalOutlets,
    avgOutlets,
    instoreCount,
    onlineCount,
    instorePct,
    onlinePct,
    verifiedCount,
    verificationRate,
  };
}

export interface ChartDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function computeOnboardingChartData(merchants: Merchant[]): ChartDatum[] {
  const counts: Record<RegisterType, number> = {
    MMP: 0,
    Onsite: 0,
    'Landing Page': 0,
  };

  for (const m of merchants) {
    counts[m.register_type] += 1;
  }

  return [
    { key: 'MMP', label: 'MMP Portal', value: counts.MMP, color: '#9BE92B' },
    { key: 'Onsite', label: 'Onsite Agent', value: counts.Onsite, color: '#29C7F5' },
    {
      key: 'Landing Page',
      label: 'Landing Page',
      value: counts['Landing Page'],
      color: '#E83E91',
    },
  ];
}

const CATEGORY_PALETTE = ['#9BE92B', '#29C7F5', '#F59E0B', '#E83E91', '#38BDF8', '#A3E635'];

export function computeIndustryChartData(merchants: Merchant[]): ChartDatum[] {
  const counts = new Map<string, number>();
  for (const m of merchants) {
    counts.set(m.business_category, (counts.get(m.business_category) ?? 0) + 1);
  }

  return Array.from(counts.entries()).map(([category, value], idx) => ({
    key: category,
    label: category,
    value,
    color: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
  }));
}

export function computeStatusFunnelData(merchants: Merchant[]): ChartDatum[] {
  const verified = merchants.filter((m) => m.name_status === 'VERIFIED').length;
  const unverified = merchants.filter((m) => m.name_status === 'UNVERIFIED').length;
  const active = merchants.filter((m) => m.invite_status === 'Active').length;
  const pending = merchants.filter((m) => m.invite_status === 'Pending').length;

  return [
    { key: 'VERIFIED', label: 'Verified Name', value: verified, color: '#9BE92B' },
    { key: 'UNVERIFIED', label: 'Unverified', value: unverified, color: '#F59E0B' },
    { key: 'Active', label: 'Active Invite', value: active, color: '#29C7F5' },
    { key: 'Pending', label: 'Pending Invite', value: pending, color: '#E83E91' },
  ];
}

export interface RhythmDayItem {
  day: string;
  rings: [number, number, number];
  statusLabel: string;
  tone: 'lime' | 'amber' | 'cyan' | 'magenta';
  highlighted: boolean;
}

export function computeWeeklyRhythm(merchants: Merchant[]): RhythmDayItem[] {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const total = Math.max(1, merchants.length);
  const verifiedRatio =
    merchants.filter((m) => m.name_status === 'VERIFIED').length / total;
  const activeInviteRatio =
    merchants.filter((m) => m.invite_status === 'Active').length / total;
  const activeGatewayRatio =
    merchants.filter((m) => m.gateway_status === 'Active').length / total;

  const totalOutlets = merchants.reduce((sum, m) => sum + m.outlets, 0);
  const peakIdx = totalOutlets % 2 === 0 ? 4 : 2;

  return days.map((day, idx) => {
    const wave = ((idx * 3 + totalOutlets) % 5) * 0.08;
    const outer = Math.min(0.95, Math.max(0.28, verifiedRatio - idx * 0.04 + wave));
    const middle = Math.min(0.92, Math.max(0.24, activeInviteRatio - idx * 0.03 + wave));
    const inner = Math.min(0.9, Math.max(0.2, activeGatewayRatio * 0.85 - idx * 0.03));

    if (idx === 0) {
      return {
        day,
        rings: [Math.max(0.8, outer), Math.max(0.75, middle), Math.max(0.7, inner)],
        statusLabel: 'strongest',
        tone: 'lime',
        highlighted: true,
      };
    }
    if (idx === 1) {
      return {
        day,
        rings: [outer, middle, 0],
        statusLabel: 'strongest',
        tone: 'lime',
        highlighted: false,
      };
    }
    if (idx === 2) {
      return {
        day,
        rings: [0, middle, inner],
        statusLabel: 'kyc surge',
        tone: 'amber',
        highlighted: false,
      };
    }
    if (idx === peakIdx) {
      return {
        day,
        rings: [Math.max(0.75, outer), Math.max(0.7, middle), Math.max(0.65, inner)],
        statusLabel: 'peak day',
        tone: 'magenta',
        highlighted: false,
      };
    }
    return {
      day,
      rings: [outer, idx < 5 ? middle : 0, 0],
      statusLabel: 'steady',
      tone: 'cyan',
      highlighted: false,
    };
  });
}

export interface TrendPoint {
  label: string;
  value: number;
  displayValue: string;
}

export function computeOutletTrend(merchants: Merchant[]): TrendPoint[] {
  if (merchants.length === 0) {
    return [
      { label: 'Mon', value: 0, displayValue: '0' },
      { label: 'Tue', value: 0, displayValue: '0' },
      { label: 'Wed', value: 0, displayValue: '0' },
      { label: 'Thu', value: 0, displayValue: '0' },
    ];
  }

  const sorted = [...merchants].sort((a, b) =>
    a.register_date.localeCompare(b.register_date),
  );

  let cumulative = 0;
  return sorted.slice(-7).map((m) => {
    cumulative += m.outlets;
    const shortName =
      m.merchant_name_en.length > 9
        ? `${m.merchant_name_en.slice(0, 8)}…`
        : m.merchant_name_en;
    return {
      label: shortName,
      value: cumulative,
      displayValue: `${cumulative} nodes`,
    };
  });
}

export interface SectorVolumeBar {
  key: string;
  shortLabel: string;
  fullLabel: string;
  value: number;
  color: string;
  filterKind: 'category' | 'registerType' | 'merchantType';
}

export function computeSectorOutletBars(merchants: Merchant[]): SectorVolumeBar[] {
  const byCategory = new Map<string, number>();
  for (const m of merchants) {
    byCategory.set(
      m.business_category,
      (byCategory.get(m.business_category) ?? 0) + m.outlets,
    );
  }

  const bars: SectorVolumeBar[] = Array.from(byCategory.entries()).map(
    ([cat, outlets], idx) => ({
      key: cat,
      shortLabel: cat.split(' ')[0],
      fullLabel: cat,
      value: outlets,
      color: ['#F59E0B', '#9BE92B', '#29C7F5', '#E83E91'][idx % 4],
      filterKind: 'category',
    }),
  );

  const instoreOutlets = merchants
    .filter((m) => m.merchant_type === 'In-store')
    .reduce((sum, m) => sum + m.outlets, 0);
  const onlineOutlets = merchants
    .filter((m) => m.merchant_type === 'Online')
    .reduce((sum, m) => sum + m.outlets, 0);
  const mmpOutlets = merchants
    .filter((m) => m.register_type === 'MMP')
    .reduce((sum, m) => sum + m.outlets, 0);

  bars.push(
    {
      key: 'In-store',
      shortLabel: 'In-store',
      fullLabel: 'In-store POS Outlets',
      value: instoreOutlets,
      color: '#E83E91',
      filterKind: 'merchantType',
    },
    {
      key: 'Online',
      shortLabel: 'Online',
      fullLabel: 'Online Gateway Outlets',
      value: onlineOutlets,
      color: '#F59E0B',
      filterKind: 'merchantType',
    },
    {
      key: 'MMP',
      shortLabel: 'MMP',
      fullLabel: 'MMP Channel Outlets',
      value: mmpOutlets,
      color: '#29C7F5',
      filterKind: 'registerType',
    },
  );

  return bars.slice(0, 7);
}

export interface TopMerchantEntity {
  merchant: Merchant;
  readinessDots: number;
  accentColor: string;
}

export function computeTopMerchantEntities(
  merchants: Merchant[],
): TopMerchantEntity[] {
  const colors = ['#9BE92B', '#29C7F5', '#F59E0B'];
  return [...merchants]
    .sort((a, b) => b.outlets - a.outlets)
    .slice(0, 3)
    .map((merchant, idx) => {
      let score = 0;
      if (merchant.gateway_status === 'Active') score += 1;
      if (merchant.name_status === 'VERIFIED') score += 1;
      if (merchant.invite_status === 'Active') score += 1;
      if (hasConfiguredAccount(merchant.khr_account)) score += 1;
      if (merchant.allow_tip === 'Yes' || merchant.enable_remark === 'Yes') {
        score += 1;
      }
      return {
        merchant,
        readinessDots: Math.max(1, Math.min(5, score)),
        accentColor: colors[idx % colors.length],
      };
    });
}

export interface PortfolioSnapshot {
  activeInviteCount: number;
  dualCurrencyCount: number;
  topChannel: string;
  topCategory: string;
}

export function computePortfolioSnapshot(
  merchants: Merchant[],
): PortfolioSnapshot {
  const activeInviteCount = merchants.filter(
    (m) => m.invite_status === 'Active',
  ).length;
  const dualCurrencyCount = merchants.filter(
    (m) =>
      hasConfiguredAccount(m.usd_account) &&
      hasConfiguredAccount(m.khr_account),
  ).length;

  const channelCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  for (const m of merchants) {
    channelCounts.set(
      m.register_type,
      (channelCounts.get(m.register_type) ?? 0) + 1,
    );
    categoryCounts.set(
      m.business_category,
      (categoryCounts.get(m.business_category) ?? 0) + 1,
    );
  }

  let topChannel = 'N/A';
  let bestChannel = -1;
  for (const [k, v] of channelCounts.entries()) {
    if (v > bestChannel) {
      bestChannel = v;
      topChannel = k;
    }
  }

  let topCategory = 'N/A';
  let bestCategory = -1;
  for (const [k, v] of categoryCounts.entries()) {
    if (v > bestCategory) {
      bestCategory = v;
      topCategory = k;
    }
  }

  return {
    activeInviteCount,
    dualCurrencyCount,
    topChannel,
    topCategory,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildMerchantExportRows(
  merchants: Merchant[],
): Array<Record<string, string | number>> {
  return merchants.map((m) => {
    const record: Record<string, string | number> = {};
    for (const [header, field] of EXCEL_TEMPLATE_HEADERS) {
      if (field === 'status') {
        record[header] = m.status || m.gateway_status;
      } else {
        record[header] = m[field] ?? '';
      }
    }
    return record;
  });
}

export function buildMerchantsCsv(merchants: Merchant[]): string {
  const headers = EXCEL_TEMPLATE_HEADERS.map(([label]) => label);

  const rows = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const m of merchants) {
    rows.push(
      EXCEL_TEMPLATE_HEADERS.map(([, field]) => {
        const val = field === 'status' ? m.status || m.gateway_status : m[field];
        return typeof val === 'number' ? String(val) : escapeCsvCell(val ?? '');
      }).join(','),
    );
  }

  return rows.join('\n');
}

export interface NewMerchantInput {
  merchant_name_en: string;
  merchant_name_kh: string;
  trading_name_en: string;
  merchant_type: Merchant['merchant_type'];
  business_category: string;
  outlets: number;
  cif: string;
  usd_account: string;
  khr_account: string;
  register_type: RegisterType;
  phone: string;
  email: string;
  contact_given_name: string;
  contact_family_name: string;
  contact_position: string;
  address: string;
  website: string;
  allow_tip: Merchant['allow_tip'];
  enable_remark: Merchant['enable_remark'];
}

export type ValidationErrors = Partial<Record<keyof NewMerchantInput, string>>;

export function validateNewMerchantInput(
  input: NewMerchantInput,
  existingMerchants: Merchant[],
): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!input.merchant_name_en.trim()) {
    errors.merchant_name_en = 'English merchant name is required.';
  }
  if (!input.trading_name_en.trim()) {
    errors.trading_name_en = 'Trading name is required.';
  }
  if (!input.business_category.trim()) {
    errors.business_category = 'Business category is required.';
  }
  const cleanCif = input.cif.trim();
  if (!/^\d{6,10}$/.test(cleanCif)) {
    errors.cif = 'CIF must be 6 to 10 digits.';
  } else if (existingMerchants.some((m) => m.cif === cleanCif)) {
    errors.cif = 'A merchant with this CIF already exists.';
  }
  if (!input.usd_account.trim()) {
    errors.usd_account = 'USD settlement account is required.';
  }
  if (!Number.isFinite(input.outlets) || input.outlets < 1) {
    errors.outlets = 'Managed outlets must be at least 1.';
  }
  if (!input.phone.trim()) {
    errors.phone = 'Contact phone number is required.';
  }
  if (!input.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'A valid official email address is required.';
  }
  if (!input.contact_given_name.trim()) {
    errors.contact_given_name = 'Contact given name is required.';
  }
  if (!input.contact_family_name.trim()) {
    errors.contact_family_name = 'Contact family name is required.';
  }

  return errors;
}

export function applyMakerCheckerDecision(
  merchants: Merchant[],
  requests: MakerCheckerRequest[],
  requestId: string,
  decision: 'Approved' | 'Rejected',
  reviewer = 'Ops Checker (CHK-02)',
  timestamp = new Date().toISOString().slice(0, 16).replace('T', ' '),
): {
  merchants: Merchant[];
  requests: MakerCheckerRequest[];
  appliedRequest: MakerCheckerRequest | null;
} {
  const targetReq = requests.find((r) => r.id === requestId);
  if (!targetReq || targetReq.status !== 'Pending') {
    return { merchants, requests, appliedRequest: null };
  }

  const updatedRequests = requests.map((req) =>
    req.id === requestId
      ? {
          ...req,
          status: decision,
          reviewedBy: reviewer,
          reviewedAt: timestamp,
        }
      : req,
  );

  const normalizedPatch: Partial<Merchant> =
    targetReq.patch.gateway_status && !targetReq.patch.status
      ? { ...targetReq.patch, status: targetReq.patch.gateway_status }
      : targetReq.patch;

  const updatedMerchants =
    decision === 'Approved'
      ? merchants.map((m) =>
          m.id === targetReq.merchantId ? { ...m, ...normalizedPatch } : m,
        )
      : merchants;

  return {
    merchants: updatedMerchants,
    requests: updatedRequests,
    appliedRequest: {
      ...targetReq,
      patch: normalizedPatch,
      status: decision,
      reviewedBy: reviewer,
      reviewedAt: timestamp,
    },
  };
}

export const EXCEL_TEMPLATE_HEADERS: Array<[string, keyof Merchant]> = [
  ['Merchant name (EN)', 'merchant_name_en'],
  ['Merchant name (KH)', 'merchant_name_kh'],
  ['Merchant Type', 'merchant_type'],
  ['Trading name(EN)', 'trading_name_en'],
  ['Trading name(KH)', 'trading_name_kh'],
  ['Address (EN)', 'address'],
  ['Address (KH)', 'address_kh'],
  ['Refer by', 'refer_by'],
  ['Referral ID', 'referral_id'],
  ['CIF Of Referrer', 'cif_referrer'],
  ['Tag', 'tag'],
  ['USD Account', 'usd_account'],
  ['KHR Account', 'khr_account'],
  ['Register date', 'register_date'],
  ['Register by', 'register_by'],
  ['Business category(EN)', 'business_category'],
  ['Number of outlets', 'outlets'],
  ['Website', 'website'],
  ['Company Email', 'company_email'],
  ['Company Phone', 'company_phone'],
  ['Title', 'contact_title'],
  ['Given name', 'contact_given_name'],
  ['Family name', 'contact_family_name'],
  ['Position', 'contact_position'],
  ['Email', 'email'],
  ['Phone', 'phone'],
  ['Status', 'status'],
  ['Terminate by', 'terminate_by'],
  ['Terminate Date', 'terminate_date'],
  ['Terminate Reason', 'terminate_reason'],
  ['Invite status', 'invite_status'],
  ['Name Status', 'name_status'],
  ['Allow Tip', 'allow_tip'],
  ['CIF', 'cif'],
  ['New CIF', 'new_cif'],
  ['Created By', 'created_by'],
  ['Enable payment remark', 'enable_remark'],
  ['Registration Type', 'register_type'],
  ['Dormancy Live Date', 'dormancy_date'],
  ['Dormancy Period', 'dormancy_period'],
];

function canonicalHeaderKey(key: string): string {
  return key.trim().replace(/\s+/g, ' ').replace(/\s*\(/g, '(').toLowerCase();
}

function parseExcelDateValue(raw: string): string {
  if (!raw) return '';
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial > 20000 && serial < 90000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      return new Date(utcMs).toISOString().slice(0, 10);
    }
  }
  return raw;
}

function normalizeYesNo(raw: string, fallback: 'Yes' | 'No'): 'Yes' | 'No' {
  const val = raw.trim().toLowerCase();
  if (!val) return fallback;
  if (val === 'yes' || val === 'y' || val === 'true' || val === '1' || val === 'enabled') {
    return 'Yes';
  }
  if (val === 'no' || val === 'n' || val === 'false' || val === '0' || val === 'disabled') {
    return 'No';
  }
  return fallback;
}

export function isBlankImportedRow(row: Record<string, unknown>): boolean {
  return Object.values(row).every((v) => String(v ?? '').trim() === '');
}

export function hydrateMerchantRecord(raw: Partial<Merchant> & { id: number }): Merchant {
  const status = raw.status || raw.gateway_status || 'Active';
  const gatewayStatus =
    raw.gateway_status ??
    (['frozen', 'terminated', 'inactive', 'suspended', 'blocked'].includes(
      status.toLowerCase(),
    )
      ? 'Frozen'
      : 'Active');

  return {
    id: raw.id,
    merchant_name_en: raw.merchant_name_en ?? 'Unknown Merchant',
    merchant_name_kh: raw.merchant_name_kh ?? raw.merchant_name_en ?? 'Unknown Merchant',
    trading_name_en: raw.trading_name_en ?? raw.merchant_name_en ?? 'Unknown Merchant',
    trading_name_kh:
      raw.trading_name_kh ?? raw.merchant_name_kh ?? raw.trading_name_en ?? 'N/A',
    merchant_type: raw.merchant_type === 'Online' ? 'Online' : 'In-store',
    business_category: raw.business_category ?? 'Retail & E-Commerce',
    outlets: Math.max(1, Number(raw.outlets) || 1),
    cif: raw.cif ?? String(7000000 + raw.id),
    new_cif: raw.new_cif ?? 'N/A',
    usd_account: raw.usd_account ?? 'N/A',
    khr_account: raw.khr_account ?? 'N/A',
    register_type:
      raw.register_type === 'Onsite' || raw.register_type === 'Landing Page'
        ? raw.register_type
        : 'MMP',
    register_by: raw.register_by ?? 'Ops Specialist',
    register_date: raw.register_date ?? new Date().toISOString().slice(0, 10),
    created_by: raw.created_by ?? raw.register_by ?? 'System Admin',
    name_status: raw.name_status === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED',
    invite_status: raw.invite_status === 'Active' ? 'Active' : 'Pending',
    status,
    gateway_status: gatewayStatus,
    terminate_by: raw.terminate_by ?? 'N/A',
    terminate_date: raw.terminate_date ?? 'N/A',
    terminate_reason: raw.terminate_reason ?? 'N/A',
    allow_tip: raw.allow_tip === 'Yes' ? 'Yes' : 'No',
    enable_remark: raw.enable_remark === 'No' ? 'No' : 'Yes',
    tag: raw.tag ?? 'SME-Standard',
    dormancy_period: raw.dormancy_period ?? '0 Days',
    dormancy_date: raw.dormancy_date ?? 'N/A',
    company_phone: raw.company_phone ?? raw.phone ?? 'N/A',
    company_email: raw.company_email ?? raw.email ?? 'N/A',
    phone: raw.phone ?? raw.company_phone ?? 'N/A',
    email: raw.email ?? raw.company_email ?? 'N/A',
    contact_title: raw.contact_title ?? 'Mr./Ms.',
    contact_given_name: raw.contact_given_name ?? 'Operations',
    contact_family_name: raw.contact_family_name ?? 'Contact',
    contact_position: raw.contact_position ?? 'Authorized Signatory',
    refer_by: raw.refer_by ?? 'N/A',
    referral_id: raw.referral_id ?? 'N/A',
    cif_referrer: raw.cif_referrer ?? 'N/A',
    address: raw.address ?? 'Phnom Penh, Cambodia',
    address_kh: raw.address_kh ?? 'N/A',
    website: sanitizeWebsiteField(raw.website),
  };
}

export function normalizeImportedMerchantRow(
  row: Record<string, unknown>,
  index: number,
): Merchant {
  const normalizedMap: Record<string, string> = Object.create(null);
  for (const [k, v] of Object.entries(row)) {
    const strVal = String(v ?? '').trim();
    normalizedMap[k.trim().toLowerCase()] = strVal;
    normalizedMap[canonicalHeaderKey(k)] = strVal;
  }

  const pick = (...keys: string[]): string => {
    for (const key of keys) {
      const direct = normalizedMap[key.toLowerCase()];
      if (direct !== undefined && direct !== '') return direct;
      const canonical = normalizedMap[canonicalHeaderKey(key)];
      if (canonical !== undefined && canonical !== '') return canonical;
    }
    return '';
  };

  const nameEn =
    pick('Merchant name (EN)', 'merchant_name_en', 'Merchant Name') ||
    `Imported Merchant ${index + 1}`;
  const nameKh = pick('Merchant name (KH)', 'merchant_name_kh') || nameEn;
  const tradingEn =
    pick('Trading name(EN)', 'Trading Name', 'trading_name_en') || nameEn;
  const tradingKh =
    pick('Trading name(KH)', 'trading_name_kh') || nameKh;

  const cif = pick('CIF', 'CIF Number') || String(7000000 + index);
  const rawType = pick('Merchant Type', 'merchant_type').toLowerCase();
  const rawChannel = pick('Registration Type', 'Register Type', 'register_type', 'Channel').toLowerCase();
  const rawNameStatus = pick('Name Status', 'name_status').toUpperCase();
  const rawInviteStatus = pick('Invite status', 'invite_status').toLowerCase();
  const rawStatus = pick('Status', 'Gateway Status', 'gateway_status');
  const statusLower = rawStatus.toLowerCase();
  const isInactiveStatus = [
    'frozen',
    'terminated',
    'inactive',
    'suspended',
    'blocked',
    'disabled',
  ].includes(statusLower);

  const registerType: RegisterType =
    rawChannel.includes('onsite')
      ? 'Onsite'
      : rawChannel.includes('landing') || rawChannel.includes('self')
        ? 'Landing Page'
        : 'MMP';

  const registerBy = pick('Register by', 'register_by') || 'Bulk Excel/CSV Import';
  const contactEmail = pick('Email', 'Official Email');
  const companyEmail = pick('Company Email', 'company_email');
  const contactPhone = pick('Phone', 'Phone Number');
  const companyPhone = pick('Company Phone', 'company_phone');

  const outletsNum = Number(
    pick('Number of outlets', 'Outlets', 'Managed Outlets').replace(/,/g, ''),
  );

  return {
    id: Number(pick('Merchant ID', 'id')) || index + 1,
    merchant_name_en: nameEn,
    merchant_name_kh: nameKh,
    trading_name_en: tradingEn,
    trading_name_kh: tradingKh,
    merchant_type:
      rawType.includes('online') || rawType.includes('e-commerce')
        ? 'Online'
        : 'In-store',
    business_category:
      pick('Business category(EN)', 'Business Category', 'business_category', 'Sector', 'Category') ||
      'Retail & E-Commerce',
    outlets: Number.isFinite(outletsNum) && outletsNum >= 1 ? Math.round(outletsNum) : 1,
    cif,
    new_cif: pick('New CIF', 'new_cif') || `${cif} (Active)`,
    usd_account:
      pick('USD Account', 'usd_account', 'USD Settlement') || '000 000 0000',
    khr_account:
      pick('KHR Account', 'khr_account', 'KHR Settlement') || 'N/A',
    register_type: registerType,
    register_by: registerBy,
    register_date:
      parseExcelDateValue(pick('Register date', 'register_date')) ||
      new Date().toISOString().slice(0, 10),
    created_by: pick('Created By', 'created_by') || registerBy,
    name_status: rawNameStatus === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED',
    invite_status:
      rawInviteStatus === 'active' || rawInviteStatus === 'accepted'
        ? 'Active'
        : 'Pending',
    status: rawStatus || 'Active',
    gateway_status: isInactiveStatus ? 'Frozen' : 'Active',
    terminate_by: pick('Terminate by', 'terminate_by') || 'N/A',
    terminate_date:
      parseExcelDateValue(pick('Terminate Date', 'terminate_date')) || 'N/A',
    terminate_reason: pick('Terminate Reason', 'terminate_reason') || 'N/A',
    allow_tip: normalizeYesNo(pick('Allow Tip', 'allow_tip'), 'No'),
    enable_remark: normalizeYesNo(
      pick('Enable payment remark', 'Enable Remark', 'enable_remark'),
      'Yes',
    ),
    tag: pick('Tag', 'Profile Tags') || 'Imported-Batch',
    dormancy_period: pick('Dormancy Period', 'dormancy_period') || '0 Days',
    dormancy_date:
      parseExcelDateValue(
        pick('Dormancy Live Date', 'Dormancy Date', 'dormancy_date'),
      ) || 'N/A',
    company_phone: companyPhone || contactPhone || 'N/A',
    company_email: companyEmail || contactEmail || 'N/A',
    phone: contactPhone || companyPhone || 'N/A',
    email: contactEmail || companyEmail || 'N/A',
    contact_title: pick('Title', 'Contact Title', 'contact_title') || 'Mr./Ms.',
    contact_given_name:
      pick('Given name', 'Contact Given Name', 'contact_given_name') || 'Operations',
    contact_family_name:
      pick('Family name', 'Contact Family Name', 'contact_family_name') || 'Contact',
    contact_position:
      pick('Position', 'Contact Position', 'contact_position') || 'Authorized Signatory',
    refer_by: pick('Refer by', 'refer_by') || 'Bulk Onboarding',
    referral_id: pick('Referral ID', 'referral_id') || 'N/A',
    cif_referrer: pick('CIF Of Referrer', 'CIF Referrer', 'cif_referrer') || 'N/A',
    address:
      pick('Address (EN)', 'Address', 'Registered Address') || 'Phnom Penh, Cambodia',
    address_kh: pick('Address (KH)', 'address_kh') || 'N/A',
    website: sanitizeWebsiteField(pick('Website', 'Website URL')),
  };
}

export function mergeOrReplaceMerchants(
  existing: Merchant[],
  imported: Merchant[],
  mode: 'merge' | 'replace',
): Merchant[] {
  if (mode === 'replace') {
    return imported.map((item, idx) => ({ ...item, id: idx + 1 }));
  }

  const byCif = new Map<string, Merchant>(
    existing.map((m) => [m.cif, m]),
  );
  let nextId = existing.length > 0 ? Math.max(...existing.map((m) => m.id)) + 1 : 1;

  for (const item of imported) {
    const match = byCif.get(item.cif);
    if (match) {
      byCif.set(item.cif, { ...match, ...item, id: match.id });
    } else {
      byCif.set(item.cif, { ...item, id: nextId++ });
    }
  }

  return Array.from(byCif.values());
}

