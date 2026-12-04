import type {
  AuditLogEntry,
  MakerCheckerRequest,
  Merchant,
  OnboardingInspectionRecord,
  OnboardingPipelineItem,
  ProjectInitiative,
  SupportKeyTicket,
  SupportTicket,
  TeamKpiUnit,
  VelocityAlert,
} from '../types/merchant';
import { sanitizeWebsiteField } from './urlSecurity';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const FIELD_LIMITS = {
  id: 128,
  shortId: 64,
  displayName: 120,
  photoURL: 512,
  email: 200,
  merchantName: 200,
  category: 120,
  cif: 32,
  newCif: 64,
  account: 64,
  dateStr: 32,
  actor: 120,
  status: 40,
  reason: 300,
  tag: 100,
  phone: 64,
  merchantEmail: 160,
  title: 32,
  personName: 100,
  referralId: 80,
  address: 300,
  website: 240,
  summary: 300,
  notes: 400,
  trigger: 240,
  subject: 240,
  dependency: 200,
  itemIssue: 200,
  description: 1000,
} as const;

export function sanitizeId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  const sliced = (cleaned || fallback).slice(0, FIELD_LIMITS.id);
  return ID_PATTERN.test(sliced) ? sliced : fallback;
}

export function clampStr(raw: unknown, maxLen: number, fallback = ''): string {
  const str = String(raw ?? '').trim();
  return (str || fallback.trim()).slice(0, maxLen);
}

export function sanitizeMerchantPayload(
  merchant: Merchant,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: Math.max(1, Math.round(Number(merchant.id) || 1)),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    merchant_name_en: clampStr(merchant.merchant_name_en, FIELD_LIMITS.merchantName, 'Unnamed Merchant'),
    merchant_name_kh: clampStr(merchant.merchant_name_kh, FIELD_LIMITS.merchantName),
    trading_name_en: clampStr(
      merchant.trading_name_en,
      FIELD_LIMITS.merchantName,
      clampStr(merchant.merchant_name_en, FIELD_LIMITS.merchantName, 'Trading Name'),
    ),
    trading_name_kh: clampStr(merchant.trading_name_kh, FIELD_LIMITS.merchantName),
    merchant_type: merchant.merchant_type,
    business_category: clampStr(merchant.business_category, FIELD_LIMITS.category, 'Retail & E-Commerce'),
    outlets: Math.min(100000, Math.max(1, Math.round(Number(merchant.outlets) || 1))),
    cif: clampStr(merchant.cif, FIELD_LIMITS.cif, '0000000'),
    new_cif: clampStr(merchant.new_cif, FIELD_LIMITS.newCif),
    usd_account: clampStr(merchant.usd_account, FIELD_LIMITS.account),
    khr_account: clampStr(merchant.khr_account, FIELD_LIMITS.account),
    register_type: merchant.register_type,
    register_by: clampStr(merchant.register_by, FIELD_LIMITS.actor),
    register_date: clampStr(merchant.register_date, FIELD_LIMITS.dateStr),
    created_by: clampStr(merchant.created_by, FIELD_LIMITS.actor),
    name_status: merchant.name_status,
    invite_status: merchant.invite_status,
    status: clampStr(merchant.status, FIELD_LIMITS.status, 'Active'),
    gateway_status: merchant.gateway_status,
    terminate_by: clampStr(merchant.terminate_by, FIELD_LIMITS.actor),
    terminate_date: clampStr(merchant.terminate_date, FIELD_LIMITS.dateStr),
    terminate_reason: clampStr(merchant.terminate_reason, FIELD_LIMITS.reason),
    allow_tip: merchant.allow_tip,
    enable_remark: merchant.enable_remark,
    tag: clampStr(merchant.tag, FIELD_LIMITS.tag),
    dormancy_period: clampStr(merchant.dormancy_period, FIELD_LIMITS.status),
    dormancy_date: clampStr(merchant.dormancy_date, FIELD_LIMITS.dateStr),
    company_phone: clampStr(merchant.company_phone, FIELD_LIMITS.phone),
    company_email: clampStr(merchant.company_email, FIELD_LIMITS.merchantEmail),
    phone: clampStr(merchant.phone, FIELD_LIMITS.phone),
    email: clampStr(merchant.email, FIELD_LIMITS.merchantEmail),
    contact_title: clampStr(merchant.contact_title, FIELD_LIMITS.title),
    contact_given_name: clampStr(merchant.contact_given_name, FIELD_LIMITS.personName),
    contact_family_name: clampStr(merchant.contact_family_name, FIELD_LIMITS.personName),
    contact_position: clampStr(merchant.contact_position, FIELD_LIMITS.personName),
    refer_by: clampStr(merchant.refer_by, FIELD_LIMITS.actor),
    referral_id: clampStr(merchant.referral_id, FIELD_LIMITS.referralId),
    cif_referrer: clampStr(merchant.cif_referrer, FIELD_LIMITS.account),
    address: clampStr(merchant.address, FIELD_LIMITS.address),
    address_kh: clampStr(merchant.address_kh, FIELD_LIMITS.address),
    website: clampStr(sanitizeWebsiteField(merchant.website), FIELD_LIMITS.website, 'N/A'),
  };
}

export function sanitizeMakerCheckerPayload(
  req: MakerCheckerRequest,
  ownerId: string,
  workspaceId: string,
) {
  const cleanPatch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(req.patch ?? {})) {
    if (v !== undefined) {
      cleanPatch[k] = v;
    }
  }
  return {
    id: sanitizeId(req.id, 'MC-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    merchantId: Math.max(1, Math.round(Number(req.merchantId) || 1)),
    merchantNameEn: clampStr(req.merchantNameEn, FIELD_LIMITS.merchantName, 'Merchant'),
    cif: clampStr(req.cif, FIELD_LIMITS.cif, '0000000'),
    type: req.type,
    summary: clampStr(req.summary, FIELD_LIMITS.summary, 'Profile change request'),
    changes: (req.changes ?? []).slice(0, 40).map((c) => ({
      field: String(c.field),
      label: clampStr(c.label, 120, 'Field'),
      before: clampStr(c.before, 300),
      after: clampStr(c.after, 300),
    })),
    patch: cleanPatch,
    requestedBy: clampStr(req.requestedBy, FIELD_LIMITS.actor, 'Ops Specialist'),
    requestedAt: clampStr(req.requestedAt, 40, '2026-11-30 00:00'),
    status: req.status,
    ...(req.reviewedBy ? { reviewedBy: clampStr(req.reviewedBy, FIELD_LIMITS.actor) } : {}),
    ...(req.reviewedAt ? { reviewedAt: clampStr(req.reviewedAt, 40) } : {}),
  };
}

export function sanitizeAuditLogPayload(
  log: AuditLogEntry,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(log.id, 'AUD-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    timestamp: clampStr(log.timestamp, 40, '2026-11-30 00:00'),
    actor: clampStr(log.actor, FIELD_LIMITS.actor, 'Operator'),
    action: clampStr(log.action, FIELD_LIMITS.actor, 'Action'),
    target: clampStr(log.target, FIELD_LIMITS.merchantName, 'Target'),
    detail: clampStr(log.detail, FIELD_LIMITS.notes, 'Recorded event'),
  };
}

export function sanitizeOnboardingInspectionRecord(
  record: OnboardingInspectionRecord,
): OnboardingInspectionRecord {
  const mp = record.merchant_profile;
  const od = record.outlet_details;
  const bf = record.banking_and_financial;
  const ci = record.contact_info;
  const sh = record.system_and_hierarchy;
  const ts = record.timestamps;

  const toFlag = (v: unknown, fallback: 0 | 1 = 0): 0 | 1 =>
    Number(v) === 1 ? 1 : Number(v) === 0 ? 0 : fallback;

  return {
    merchant_profile: {
      merchant_mid: clampStr(mp.merchant_mid, FIELD_LIMITS.shortId, 'MID-0000'),
      merchant_name: clampStr(mp.merchant_name, FIELD_LIMITS.merchantName, 'Merchant'),
      merchant_id: Math.max(1, Math.round(Number(mp.merchant_id) || 1)),
      ...(mp.merchant_bussiness_type !== undefined
        ? { merchant_bussiness_type: clampStr(mp.merchant_bussiness_type, FIELD_LIMITS.category) }
        : {}),
      ...(mp.cif !== undefined && Number.isFinite(Number(mp.cif))
        ? { cif: Math.max(0, Math.round(Number(mp.cif))) }
        : {}),
      ...(mp.registration_type !== undefined
        ? { registration_type: clampStr(mp.registration_type, FIELD_LIMITS.status) }
        : {}),
      ...(mp.is_online !== undefined ? { is_online: toFlag(mp.is_online, 0) } : {}),
    },
    outlet_details: {
      outlet_id: Math.max(1, Math.round(Number(od.outlet_id) || 1)),
      outlet_name: clampStr(od.outlet_name, FIELD_LIMITS.merchantName, 'Main Outlet'),
      ...(od.outlet_city_province !== undefined
        ? { outlet_city_province: clampStr(od.outlet_city_province, 80) }
        : {}),
      ...(od.outlet_address !== undefined
        ? { outlet_address: clampStr(od.outlet_address, FIELD_LIMITS.address) }
        : {}),
      ...(od.outlet_phone !== undefined
        ? { outlet_phone: clampStr(od.outlet_phone, FIELD_LIMITS.phone) }
        : {}),
      ...(od.latitude !== undefined && Number.isFinite(Number(od.latitude))
        ? { latitude: Math.min(90, Math.max(-90, Number(od.latitude))) }
        : {}),
      ...(od.longitude !== undefined && Number.isFinite(Number(od.longitude))
        ? { longitude: Math.min(180, Math.max(-180, Number(od.longitude))) }
        : {}),
    },
    banking_and_financial: {
      ...(bf.aba_account !== undefined
        ? { aba_account: clampStr(bf.aba_account, FIELD_LIMITS.account) }
        : {}),
      ...(bf.merchant_currency !== undefined
        ? { merchant_currency: clampStr(bf.merchant_currency, 16) }
        : {}),
      ...(bf.accept_bakong !== undefined
        ? { accept_bakong: toFlag(bf.accept_bakong, 1) }
        : {}),
    },
    ...(ci
      ? {
          contact_info: {
            ...(ci.phone_number !== undefined
              ? { phone_number: clampStr(ci.phone_number, FIELD_LIMITS.phone) }
              : {}),
            ...(ci.email !== undefined
              ? { email: clampStr(ci.email, FIELD_LIMITS.merchantEmail) }
              : {}),
          },
        }
      : {}),
    ...(sh
      ? {
          system_and_hierarchy: {
            ...(sh.status !== undefined && Number.isFinite(Number(sh.status))
              ? { status: Math.round(Number(sh.status)) }
              : {}),
            ...(sh.parent !== undefined
              ? { parent: clampStr(sh.parent, FIELD_LIMITS.shortId) }
              : {}),
            ...(sh.pos_parent !== undefined
              ? { pos_parent: clampStr(sh.pos_parent, FIELD_LIMITS.shortId) }
              : {}),
            ...(sh.tag !== undefined
              ? { tag: clampStr(sh.tag, FIELD_LIMITS.tag) }
              : {}),
            ...(sh.termination !== undefined
              ? { termination: clampStr(sh.termination, 16) }
              : {}),
            ...(sh.deleted !== undefined ? { deleted: toFlag(sh.deleted, 0) } : {}),
            ...(sh.tid !== undefined
              ? { tid: clampStr(sh.tid, FIELD_LIMITS.shortId) }
              : {}),
          },
        }
      : {}),
    ...(ts
      ? {
          timestamps: {
            ...(ts.crdate !== undefined
              ? { crdate: clampStr(ts.crdate, 40) }
              : {}),
            ...(ts.dormancy_live_date !== undefined
              ? { dormancy_live_date: clampStr(ts.dormancy_live_date, 40) }
              : {}),
          },
        }
      : {}),
  };
}

export function sanitizeOnboardingPayload(
  item: OnboardingPipelineItem,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(item.id, 'ONB-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    merchantId: Math.max(1, Math.round(Number(item.merchantId) || 1)),
    merchantNameEn: clampStr(item.merchantNameEn, FIELD_LIMITS.merchantName, 'Merchant'),
    merchantNameKh: clampStr(item.merchantNameKh, FIELD_LIMITS.merchantName),
    cif: clampStr(item.cif, FIELD_LIMITS.cif, '0000000'),
    channel: item.channel,
    merchantType: item.merchantType,
    stage: item.stage,
    riskRating: item.riskRating,
    kycStatus: item.kycStatus,
    assignee: clampStr(item.assignee, FIELD_LIMITS.actor, 'Ops'),
    submittedAt: clampStr(item.submittedAt, 40, '2026-11-30'),
    notes: clampStr(item.notes, FIELD_LIMITS.notes),
    ...(item.inspectionRecord
      ? { inspectionRecord: sanitizeOnboardingInspectionRecord(item.inspectionRecord) }
      : {}),
  };
}

export function sanitizeVelocityAlertPayload(
  alert: VelocityAlert,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(alert.id, 'ALT-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    merchantId: Math.max(1, Math.round(Number(alert.merchantId) || 1)),
    merchantNameEn: clampStr(alert.merchantNameEn, FIELD_LIMITS.merchantName, 'Merchant'),
    cif: clampStr(alert.cif, FIELD_LIMITS.cif, '0000000'),
    rail: alert.rail,
    trigger: clampStr(alert.trigger, FIELD_LIMITS.trigger, 'Threshold breach'),
    severity: alert.severity,
    metricValue: clampStr(alert.metricValue, 64, '0'),
    detectedAt: clampStr(alert.detectedAt, 40, '2026-11-30 00:00'),
    acknowledged: Boolean(alert.acknowledged),
  };
}

export function sanitizeSupportTicketPayload(
  ticket: SupportTicket,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(ticket.id, 'TKT-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    merchantId: Math.max(1, Math.round(Number(ticket.merchantId) || 1)),
    merchantNameEn: clampStr(ticket.merchantNameEn, FIELD_LIMITS.merchantName, 'Merchant'),
    channel: ticket.channel,
    priority: ticket.priority,
    status: ticket.status,
    subject: clampStr(ticket.subject, FIELD_LIMITS.subject, 'Merchant support inquiry'),
    assignedAgent: clampStr(ticket.assignedAgent, FIELD_LIMITS.actor, 'Support Agent'),
    slaRemainingSec: Math.max(0, Math.round(Number(ticket.slaRemainingSec) || 0)),
    ticketCreatedAt: clampStr(ticket.createdAt, 40, '2026-11-30 00:00'),
  };
}

export function sanitizeProjectPayload(
  project: ProjectInitiative,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(project.id, 'PRJ-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    name: clampStr(project.name, FIELD_LIMITS.merchantName, 'Project'),
    code: clampStr(project.code, 40, 'PRJ'),
    lead: clampStr(project.lead, FIELD_LIMITS.actor, 'Lead'),
    targetDate: clampStr(project.targetDate, FIELD_LIMITS.dateStr, '2026-12-31'),
    progress: Math.min(100, Math.max(0, Math.round(Number(project.progress) || 0))),
    risk: project.risk,
    status: project.status,
    unit: clampStr(project.unit, 100, 'Operations'),
    ...(project.dependency
      ? { dependency: clampStr(project.dependency, FIELD_LIMITS.dependency) }
      : {}),
  };
}

export function sanitizeKpiUnitPayload(
  unit: TeamKpiUnit,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(unit.id, 'KPI-001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    unitName: unit.unitName,
    lead: clampStr(unit.lead, FIELD_LIMITS.actor, 'Unit Lead'),
    headcount: Math.max(1, Math.round(Number(unit.headcount) || 1)),
    achievedPoints: Math.max(0, Number(unit.achievedPoints) || 0),
    pointCap: Math.max(1, Number(unit.pointCap) || 1),
    slaBonus: Math.max(0, Number(unit.slaBonus) || 0),
    turnaroundTarget: clampStr(unit.turnaroundTarget, 64, '< 2h'),
  };
}

export function sanitizeSupportKeyTicketPayload(
  ticket: SupportKeyTicket,
  ownerId: string,
  workspaceId: string,
) {
  return {
    id: sanitizeId(ticket.id, 'TCK-0001'),
    ownerId: sanitizeId(ownerId),
    workspaceId: sanitizeId(workspaceId),
    loggedBy: clampStr(ticket.loggedBy, FIELD_LIMITS.actor, 'IEB Vannda'),
    ticketCreatedAt: clampStr(ticket.createdAt, 40, '2026-11-30 00:00:00'),
    ticketUpdatedAt: clampStr(
      ticket.updatedAt,
      40,
      clampStr(ticket.createdAt, 40, '2026-11-30 00:00:00'),
    ),
    communicationType: ticket.communicationType,
    priority: ticket.priority,
    taskCategory: ticket.taskCategory,
    subCategory: clampStr(
      ticket.subCategory,
      FIELD_LIMITS.category,
      'MERCHANT & TECHNICAL ISSUE SUPPORT',
    ),
    itemIssue: clampStr(
      ticket.itemIssue,
      FIELD_LIMITS.itemIssue,
      'Settlement Delay / Missing Fund Inquiry',
    ),
    merchantId: clampStr(ticket.merchantId, FIELD_LIMITS.account, 'MID-UNSPECIFIED'),
    merchantName: clampStr(ticket.merchantName, FIELD_LIMITS.merchantName, 'Merchant'),
    terminalId: clampStr(ticket.terminalId, FIELD_LIMITS.account),
    accountNumber: clampStr(ticket.accountNumber, FIELD_LIMITS.account),
    contactNumber: clampStr(ticket.contactNumber, FIELD_LIMITS.phone),
    description: clampStr(ticket.description, FIELD_LIMITS.description, 'Support inquiry logged'),
    status: ticket.status,
  };
}

