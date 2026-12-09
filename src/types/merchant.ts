export type MerchantType = 'In-store' | 'Online';
export type RegisterType = 'MMP' | 'Onsite' | 'Landing Page';
export type NameStatus = 'VERIFIED' | 'UNVERIFIED';
export type InviteStatus = 'Active' | 'Pending';
export type GatewayStatus = 'Active' | 'Frozen';
export type YesNo = 'Yes' | 'No';

export interface Merchant {
  id: number;
  merchant_name_en: string;
  merchant_name_kh: string;
  trading_name_en: string;
  trading_name_kh: string;
  merchant_type: MerchantType;
  business_category: string;
  outlets: number;
  cif: string;
  new_cif: string;
  usd_account: string;
  khr_account: string;
  register_type: RegisterType;
  register_by: string;
  register_date: string;
  created_by: string;
  name_status: NameStatus;
  invite_status: InviteStatus;
  status: string;
  gateway_status: GatewayStatus;
  terminate_by: string;
  terminate_date: string;
  terminate_reason: string;
  allow_tip: YesNo;
  enable_remark: YesNo;
  tag: string;
  dormancy_period: string;
  dormancy_date: string;
  company_phone: string;
  company_email: string;
  phone: string;
  email: string;
  contact_title: string;
  contact_given_name: string;
  contact_family_name: string;
  contact_position: string;
  refer_by: string;
  referral_id: string;
  cif_referrer: string;
  address: string;
  address_kh: string;
  website: string;
}

export interface MerchantFilters {
  search: string;
  merchantType: 'ALL' | MerchantType;
  registerType: 'ALL' | RegisterType;
  nameStatus: 'ALL' | NameStatus;
  inviteStatus: 'ALL' | InviteStatus;
  category: 'ALL' | string;
}

export type MakerCheckerRequestType =
  | 'PROFILE_EDIT'
  | 'GATEWAY_FREEZE'
  | 'GATEWAY_UNFREEZE'
  | 'KYC_VERIFY';

export type MakerCheckerStatus = 'Pending' | 'Approved' | 'Rejected';

export interface MakerCheckerChange {
  field: keyof Merchant;
  label: string;
  before: string;
  after: string;
}

export interface MakerCheckerRequest {
  id: string;
  merchantId: number;
  merchantNameEn: string;
  cif: string;
  type: MakerCheckerRequestType;
  summary: string;
  changes: MakerCheckerChange[];
  patch: Partial<Merchant>;
  requestedBy: string;
  requestedAt: string;
  status: MakerCheckerStatus;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}

export type WorkspaceView =
  | 'portfolio'
  | 'merchants'
  | 'onboarding'
  | 'monitoring'
  | 'support'
  | 'projects'
  | 'kpi'
  | 'reports'
  | 'settlements'
  | 'users'
  | 'audit'
  | 'settings';

export type ExecutivePeriod =
  | 'This Month'
  | 'Today'
  | 'This Week'
  | 'This Quarter';

export type OnboardingStage =
  | 'Draft'
  | 'Underwriting Review'
  | 'Inspection'
  | 'Agreement Signed'
  | 'Active Production';

export type InspectionType =
  | 'Online'
  | 'Onsite'
  | 'Skip Inspection'
  | 'VIP';

export type RiskRating = 'Low' | 'Medium' | 'High';

export interface OnboardingMerchantProfile {
  merchant_mid: string;
  merchant_name: string;
  merchant_entity?: string;
  merchant_id: number;
  jira_ticket?: string;
  merchant_bussiness_type?: string;
  cif?: number;
  registration_type?: string;
  is_online?: 0 | 1;
}

export interface OnboardingOutletDetails {
  outlet_id: number;
  outlet_name: string;
  mcc?: string;
  outlet_city_province?: string;
  outlet_address?: string;
  outlet_phone?: string;
  latitude?: number;
  longitude?: number;
}

export type CardPaymentScheme =
  | 'Visa'
  | 'MasterCard'
  | 'UPI'
  | 'JCB'
  | 'WeChat'
  | 'Alipay';

export interface OnboardingBankingAndFinancial {
  aba_account?: string;
  merchant_currency?: string;
  settlement_period?: string;
  accept_bakong?: 0 | 1;
  card_enabled?: 0 | 1;
  card_schemes?: Record<CardPaymentScheme, boolean>;
}

export interface OnboardingContactInfo {
  phone_number?: string;
  email?: string;
}

export interface OnboardingSystemAndHierarchy {
  status?: number;
  parent?: string;
  pos_parent?: string;
  tag?: string;
  termination?: string;
  deleted?: 0 | 1;
  tid?: string;
}

export interface OnboardingTimestamps {
  crdate?: string;
  dormancy_live_date?: string;
  inspection_type?: InspectionType;
  inspection_date?: string;
}

export interface OnboardingInspectionRecord {
  merchant_profile: OnboardingMerchantProfile;
  outlet_details: OnboardingOutletDetails;
  banking_and_financial: OnboardingBankingAndFinancial;
  contact_info?: OnboardingContactInfo;
  system_and_hierarchy?: OnboardingSystemAndHierarchy;
  timestamps?: OnboardingTimestamps;
}

export interface OnboardingPipelineItem {
  id: string;
  merchantId: number;
  merchantNameEn: string;
  merchantNameKh: string;
  cif: string;
  channel: RegisterType;
  merchantType: MerchantType;
  stage: OnboardingStage;
  riskRating: RiskRating;
  kycStatus: NameStatus;
  assignee: string;
  submittedAt: string;
  notes: string;
  inspectionRecord?: OnboardingInspectionRecord;
}

export type PaymentRailId = 'ABA KHQR' | 'CyberSource' | 'MPGS' | 'PayWay API';

export interface PaymentRailMetric {
  id: PaymentRailId;
  monthlyVolumeUsd: number;
  txCount: number;
  approvalRate: number;
  chargebackRate: number;
  avgLatencyMs: number;
  accentColor: string;
}

export interface VelocityAlert {
  id: string;
  merchantId: number;
  merchantNameEn: string;
  cif: string;
  rail: PaymentRailId;
  trigger: string;
  severity: 'Critical' | 'Warning';
  metricValue: string;
  detectedAt: string;
  acknowledged: boolean;
}

export type SupportChannel = 'Hotline Phone' | 'Telegram Bot' | 'Email Ticket';
export type TicketPriority = 'P1 Critical' | 'P2 High' | 'P3 Normal';
export type TicketStatus = 'Open' | 'In Progress' | 'Escalated' | 'Resolved';

export interface SupportTicket {
  id: string;
  merchantId: number;
  merchantNameEn: string;
  channel: SupportChannel;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  assignedAgent: string;
  slaRemainingSec: number;
  createdAt: string;
}

export type ProjectRisk = 'Low' | 'Medium' | 'At-Risk';
export type ProjectStatus =
  | 'Not Start/Todo'
  | 'On Track'
  | 'In Review'
  | 'Dependency'
  | 'Blocked'
  | 'Completed';

export interface ProjectInitiative {
  id: string;
  name: string;
  code: string;
  lead: string;
  targetDate: string;
  progress: number;
  risk: ProjectRisk;
  status: ProjectStatus;
  unit: string;
  dependency?: string;
}

export interface TeamKpiUnit {
  id: string;
  unitName:
    | 'Underwriting'
    | 'Report & Creation'
    | 'Monitoring Suspicious'
    | 'Card Support & Dev'
    | 'Support Project Mgmt';
  lead: string;
  headcount: number;
  achievedPoints: number;
  pointCap: number;
  slaBonus: number;
  turnaroundTarget: string;
}

export type SupportKeyCommunicationType =
  | 'Phone call'
  | 'Telegram'
  | 'Email'
  | 'Internal Referral';

export type SupportKeyPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type SupportKeyTaskCategory =
  | '24/7 Support'
  | 'CREDIT CARD'
  | 'KHQR'
  | 'POS'
  | 'PayWay Online'
  | 'QR API'
  | 'SOUNDBOX'
  | 'Self-Service (ATM / CRM)';

export type SupportKeyStatus =
  | 'Open'
  | 'Processing'
  | 'Escalated'
  | 'Resolved'
  | 'Closed';

export interface SupportKeyTicket {
  id: string;
  loggedBy: string;
  createdAt: string;
  updatedAt: string;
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

export type SupportSlaStatus = 'Normal' | 'Warning' | 'Overdue' | 'Cleared';

export type SupportSlaFilter =
  | 'ALL'
  | 'SLA_BREACHED'
  | 'SLA_WARNING'
  | 'ON_TRACK';

export type SupportKeySortBy =
  | 'CREATED_DESC'
  | 'SLA_DUE_ASC'
  | 'SLA_REMAINING_ASC';

export interface SupportKeyFilters {
  search: string;
  taskCategory: 'ALL' | SupportKeyTaskCategory;
  priority: 'ALL' | SupportKeyPriority;
  status: 'ALL' | SupportKeyStatus;
  slaStatus: SupportSlaFilter;
  sortBy: SupportKeySortBy;
  overSlaOnly?: boolean;
}

export type TransactionTrendTimeframe = '24H' | '7D' | '30D';

export type TransactionAttemptScenario =
  | 'baseline'
  | 'card_testing'
  | 'velocity_spike'
  | 'account_takeover';

export interface TransactionActivityPoint {
  label: string;
  timestampLabel: string;
  normalCount: number;
  suspiciousCount: number;
  attemptCount: number;
  normalVolumeUsd: number;
  suspiciousVolumeUsd: number;
  flaggedReason?: string;
}

export interface SuspiciousAttemptLog {
  id: string;
  time: string;
  rail: PaymentRailId;
  merchantName: string;
  pattern: string;
  attemptCount: number;
  outcome: 'Blocked' | 'Flagged' | 'Challenged';
  amountUsd: number;
}
