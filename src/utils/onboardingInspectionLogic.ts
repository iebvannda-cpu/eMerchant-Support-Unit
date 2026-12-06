import type {
  CardPaymentScheme,
  InspectionType,
  Merchant,
  OnboardingInspectionRecord,
  OnboardingPipelineItem,
  OnboardingStage,
  RiskRating,
} from '../types/merchant';

export const ONBOARDING_INSPECTION_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    merchant_profile: {
      type: 'OBJECT',
      description: 'Core merchant identity and registration information',
      properties: {
        merchant_mid: {
          type: 'STRING',
          description: 'Merchant MID number (digits only, max 15 digits)',
        },
        merchant_name: { type: 'STRING', description: 'Registered merchant name' },
        merchant_entity: {
          type: 'STRING',
          description: 'Merchant legal entity or ownership structure',
        },
        merchant_id: {
          type: 'INTEGER',
          description: 'Jira ticket numeric identifier',
        },
        jira_ticket: {
          type: 'STRING',
          description: 'Jira ticket reference',
        },
        merchant_bussiness_type: {
          type: 'STRING',
          description: 'Business category (e.g., Food & Drink, Grocery)',
        },
        cif: {
          type: 'INTEGER',
          description: 'Customer Information File (CIF) number',
        },
        registration_type: {
          type: 'STRING',
          description: 'Registration type (e.g., individual, company)',
        },
        is_online: {
          type: 'INTEGER',
          description: 'Online merchant flag (1 or 0)',
        },
      },
      required: ['merchant_mid', 'merchant_name', 'merchant_id'],
    },
    outlet_details: {
      type: 'OBJECT',
      description: 'Physical store location and geo-coordinates',
      properties: {
        outlet_id: { type: 'INTEGER', description: 'Terminal identifier' },
        outlet_name: { type: 'STRING', description: 'Name of the outlet location' },
        mcc: {
          type: 'STRING',
          description: 'Merchant Category Code (4 digits)',
        },
        outlet_city_province: {
          type: 'STRING',
          description: 'City or Province (e.g., KANDAL, SIEM REAP)',
        },
        outlet_address: { type: 'STRING', description: 'Street/Village address' },
        outlet_phone: { type: 'STRING', description: 'Outlet contact phone number' },
        latitude: { type: 'NUMBER', description: 'Geographic latitude' },
        longitude: { type: 'NUMBER', description: 'Geographic longitude' },
      },
      required: ['outlet_id', 'outlet_name'],
    },
    banking_and_financial: {
      type: 'OBJECT',
      description: 'Settlement and payment acceptance parameters',
      properties: {
        aba_account: {
          type: 'STRING',
          description: 'Primary ABA bank account number',
        },
        merchant_currency: {
          type: 'STRING',
          description: 'Currency code (USD, KHR)',
        },
        settlement_period: {
          type: 'STRING',
          description: 'Settlement period cycle (e.g., T+0, T+1, T+2, T+3)',
        },
        accept_bakong: {
          type: 'INTEGER',
          description: 'Bakong payment acceptance flag (1 or 0)',
        },
        card_enabled: {
          type: 'INTEGER',
          description: 'Main card payment acceptance enablement flag (1 or 0)',
        },
        card_schemes: {
          type: 'OBJECT',
          description:
            'Individual enablement flags for Visa, MasterCard, UPI, JCB, WeChat, and Alipay',
        },
      },
    },
    contact_info: {
      type: 'OBJECT',
      description: 'Primary communication channels',
      properties: {
        phone_number: { type: 'STRING', description: 'Primary phone number' },
        email: { type: 'STRING', description: 'Primary email address' },
      },
    },
    system_and_hierarchy: {
      type: 'OBJECT',
      description: 'Parent routing, status, and system tags',
      properties: {
        status: { type: 'INTEGER', description: 'Status code (e.g., 1)' },
        parent: {
          type: 'STRING',
          description: 'Parent merchant/partner code (e.g., SIR001)',
        },
        pos_parent: { type: 'STRING', description: 'POS parent identifier' },
        tag: { type: 'STRING', description: 'Associated tags or classifications' },
        termination: {
          type: 'STRING',
          description: 'Termination status flag (e.g., NO)',
        },
        deleted: {
          type: 'INTEGER',
          description: 'Deletion status flag (1 or 0)',
        },
        tid: { type: 'STRING', description: 'Terminal ID' },
      },
    },
    timestamps: {
      type: 'OBJECT',
      description: 'Record creation, dormancy, and inspection schedule',
      properties: {
        crdate: {
          type: 'STRING',
          description: 'Creation date and time (DD/MM/YY HH:MM)',
        },
        dormancy_live_date: {
          type: 'STRING',
          description: 'Dormancy live date',
        },
        inspection_type: {
          type: 'STRING',
          description: 'Inspection type (Online, Onsite, Skip Inspection, VIP)',
        },
        inspection_date: {
          type: 'STRING',
          description: 'Scheduled or completed inspection date (YYYY-MM-DD)',
        },
      },
    },
  },
  required: ['merchant_profile', 'outlet_details', 'banking_and_financial'],
} as const;

export const CAMBODIA_PROVINCE_OPTIONS = [
  'PHNOM PENH',
  'KANDAL',
  'SIEM REAP',
  'PREAH SIHANOUK',
  'BATTAMBANG',
  'KAMPONG CHAM',
  'KAMPOT',
  'BANTAY MEANCHEY',
  'SVAY RIENG',
  'TAKEO',
] as const;

export const MERCHANT_MID_MAX_DIGITS = 15;
export const MCC_MAX_DIGITS = 4;

export const SETTLEMENT_PERIOD_OPTIONS = [
  'T+0',
  'T+1',
  'T+2',
  'T+3',
  'T+5',
  'T+7',
] as const;

export const CARD_PAYMENT_SCHEMES: readonly CardPaymentScheme[] = [
  'Visa',
  'MasterCard',
  'UPI',
  'JCB',
  'WeChat',
  'Alipay',
] as const;

export const INSPECTION_TYPE_OPTIONS: readonly InspectionType[] = [
  'Online',
  'Onsite',
  'Skip Inspection',
  'VIP',
] as const;

export function createDefaultCardSchemes(
  enabled = false,
): Record<CardPaymentScheme, boolean> {
  return {
    Visa: enabled,
    MasterCard: enabled,
    UPI: enabled,
    JCB: enabled,
    WeChat: enabled,
    Alipay: enabled,
  };
}

export function normalizeSettlementPeriod(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim().toUpperCase();
  if (!trimmed) return 'T+1';
  if (/^T\+\d+$/.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  return digits ? `T+${digits}` : trimmed;
}

export function normalizeMerchantMid(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/\D/g, '')
    .slice(0, MERCHANT_MID_MAX_DIGITS);
}

export function normalizeMcc(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/\D/g, '')
    .slice(0, MCC_MAX_DIGITS);
}

export function formatCrdateTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dd = pad(date.getDate());
  const mm = pad(date.getMonth() + 1);
  const yy = String(date.getFullYear()).slice(-2);
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

export function createInspectionRecordFromMerchant(
  merchant: Merchant,
  overrides?: {
    outletId?: number;
    outletName?: string;
    cityProvince?: string;
    tid?: string;
    crdate?: string;
  },
): OnboardingInspectionRecord {
  const numericCif = Number.parseInt(merchant.cif.replace(/\D/g, ''), 10);
  const primaryAccount =
    merchant.usd_account && merchant.usd_account !== 'N/A'
      ? merchant.usd_account
      : merchant.khr_account && merchant.khr_account !== 'N/A'
        ? merchant.khr_account
        : '';
  const currency =
    merchant.usd_account && merchant.usd_account !== 'N/A' ? 'USD' : 'KHR';

  return {
    merchant_profile: {
      merchant_mid: normalizeMerchantMid(merchant.cif || merchant.id),
      merchant_name: merchant.merchant_name_en,
      merchant_entity:
        merchant.register_type === 'MMP'
          ? 'Corporate / Co., Ltd.'
          : 'Individual',
      merchant_id: merchant.id,
      jira_ticket: String(merchant.id),
      merchant_bussiness_type: merchant.business_category || 'Food & Drink',
      cif: Number.isFinite(numericCif) ? numericCif : merchant.id * 1000,
      registration_type:
        merchant.register_type === 'MMP' ? 'company' : 'individual',
      is_online: merchant.merchant_type === 'Online' ? 1 : 0,
    },
    outlet_details: {
      outlet_id: overrides?.outletId ?? merchant.id * 100 + 1,
      outlet_name:
        overrides?.outletName ?? `${merchant.merchant_name_en} - Main Outlet`,
      mcc: '',
      outlet_city_province:
        overrides?.cityProvince ??
        (merchant.address.toUpperCase().includes('SIEM REAP')
          ? 'SIEM REAP'
          : merchant.address.toUpperCase().includes('KANDAL')
            ? 'KANDAL'
            : 'PHNOM PENH'),
      outlet_address: merchant.address || 'Phnom Penh, Cambodia',
      outlet_phone:
        merchant.phone && merchant.phone !== 'N/A'
          ? merchant.phone
          : merchant.company_phone || '+855 12 000 000',
      latitude: 11.5564,
      longitude: 104.9282,
    },
    banking_and_financial: {
      aba_account: primaryAccount || '001294821',
      merchant_currency: currency,
      settlement_period: 'T+1',
      accept_bakong: 1,
      card_enabled: 0,
      card_schemes: createDefaultCardSchemes(false),
    },
    contact_info: {
      phone_number:
        merchant.phone && merchant.phone !== 'N/A'
          ? merchant.phone
          : merchant.company_phone || '',
      email:
        merchant.email && merchant.email !== 'N/A'
          ? merchant.email
          : merchant.company_email || '',
    },
    system_and_hierarchy: {
      status: merchant.gateway_status === 'Active' ? 1 : 0,
      parent: merchant.referral_id && merchant.referral_id !== 'N/A'
        ? merchant.referral_id
        : 'SIR001',
      pos_parent: `POS-${merchant.id}`,
      tag: merchant.tag || 'SME-Standard',
      termination: merchant.terminate_date ? 'YES' : 'NO',
      deleted: 0,
      tid: overrides?.tid ?? `TID-${String(merchant.id).padStart(4, '0')}01`,
    },
    timestamps: {
      crdate: overrides?.crdate ?? formatCrdateTimestamp(new Date()),
      dormancy_live_date:
        merchant.dormancy_date && merchant.dormancy_date !== 'N/A'
          ? merchant.dormancy_date
          : '',
      inspection_type: merchant.merchant_type === 'Online' ? 'Online' : 'Onsite',
      inspection_date: '',
    },
  };
}

export function createDefaultInspectionRecord(
  nextNumericId = 501,
): OnboardingInspectionRecord {
  const padded = String(nextNumericId).padStart(4, '0');
  return {
    merchant_profile: {
      merchant_mid: normalizeMerchantMid(`100${padded}`),
      merchant_name: '',
      merchant_entity: '',
      merchant_id: nextNumericId,
      jira_ticket: String(nextNumericId),
      merchant_bussiness_type: 'Food & Drink',
      cif: 4190000 + nextNumericId,
      registration_type: 'individual',
      is_online: 0,
    },
    outlet_details: {
      outlet_id: nextNumericId * 10 + 1,
      outlet_name: '',
      mcc: '',
      outlet_city_province: 'PHNOM PENH',
      outlet_address: '',
      outlet_phone: '',
      latitude: 11.5564,
      longitude: 104.9282,
    },
    banking_and_financial: {
      aba_account: '',
      merchant_currency: 'USD',
      settlement_period: 'T+1',
      accept_bakong: 1,
      card_enabled: 0,
      card_schemes: createDefaultCardSchemes(false),
    },
    contact_info: {
      phone_number: '',
      email: '',
    },
    system_and_hierarchy: {
      status: 1,
      parent: 'SIR001',
      pos_parent: '',
      tag: '',
      termination: 'NO',
      deleted: 0,
      tid: '',
    },
    timestamps: {
      crdate: formatCrdateTimestamp(new Date()),
      dormancy_live_date: '',
      inspection_type: 'Onsite',
      inspection_date: '',
    },
  };
}

export function createInspectionRecordFromPipelineItem(
  item: OnboardingPipelineItem,
): OnboardingInspectionRecord {
  if (item.inspectionRecord) {
    const existingSchemes = item.inspectionRecord.banking_and_financial.card_schemes;
    const normalizedSchemes: Record<CardPaymentScheme, boolean> = {
      ...createDefaultCardSchemes(false),
      ...(existingSchemes ?? {}),
    };
    const anySchemeEnabled = CARD_PAYMENT_SCHEMES.some((s) => normalizedSchemes[s]);
    return {
      ...item.inspectionRecord,
      merchant_profile: {
        ...item.inspectionRecord.merchant_profile,
        merchant_mid: normalizeMerchantMid(
          item.inspectionRecord.merchant_profile.merchant_mid,
        ),
        merchant_entity:
          item.inspectionRecord.merchant_profile.merchant_entity ?? '',
        jira_ticket:
          item.inspectionRecord.merchant_profile.jira_ticket ??
          String(item.inspectionRecord.merchant_profile.merchant_id),
      },
      banking_and_financial: {
        ...item.inspectionRecord.banking_and_financial,
        settlement_period: normalizeSettlementPeriod(
          item.inspectionRecord.banking_and_financial.settlement_period,
        ),
        card_enabled:
          item.inspectionRecord.banking_and_financial.card_enabled ??
          (anySchemeEnabled ? 1 : 0),
        card_schemes: normalizedSchemes,
      },
      timestamps: {
        ...item.inspectionRecord.timestamps,
        inspection_type:
          item.inspectionRecord.timestamps?.inspection_type ??
          (item.merchantType === 'Online' ? 'Online' : 'Onsite'),
        inspection_date: item.inspectionRecord.timestamps?.inspection_date ?? '',
      },
    };
  }
  const numericCif = Number.parseInt(item.cif.replace(/\D/g, ''), 10);
  const numericItem = Number.parseInt(item.id.replace(/\D/g, ''), 10);
  const outletId = Number.isFinite(numericItem)
    ? numericItem * 10 + 1
    : item.merchantId * 100 + 1;

  return {
    merchant_profile: {
      merchant_mid: normalizeMerchantMid(item.cif || item.merchantId),
      merchant_name: item.merchantNameEn,
      merchant_entity:
        item.channel === 'MMP' ? 'Corporate / Co., Ltd.' : 'Individual',
      merchant_id: item.merchantId,
      jira_ticket: String(item.merchantId),
      merchant_bussiness_type:
        item.merchantType === 'Online' ? 'E-Commerce & Retail' : 'Food & Drink',
      cif: Number.isFinite(numericCif) ? numericCif : 4190000 + item.merchantId,
      registration_type: item.channel === 'MMP' ? 'company' : 'individual',
      is_online: item.merchantType === 'Online' ? 1 : 0,
    },
    outlet_details: {
      outlet_id: outletId,
      outlet_name: `${item.merchantNameEn} Outlet`,
      mcc: '',
      outlet_city_province: item.notes.toUpperCase().includes('SIEM REAP')
        ? 'SIEM REAP'
        : item.notes.toUpperCase().includes('KANDAL')
          ? 'KANDAL'
          : 'PHNOM PENH',
      outlet_address: 'Phnom Penh, Cambodia',
      outlet_phone: '+855 12 889 412',
      latitude: 11.5564,
      longitude: 104.9282,
    },
    banking_and_financial: {
      aba_account: `00${String(item.merchantId).padStart(7, '1')}`,
      merchant_currency: 'USD',
      settlement_period: 'T+1',
      accept_bakong: 1,
      card_enabled: 0,
      card_schemes: createDefaultCardSchemes(false),
    },
    contact_info: {
      phone_number: '+855 12 889 412',
      email: `ops.${item.cif || item.merchantId}@merchant.kh`,
    },
    system_and_hierarchy: {
      status: item.stage === 'Active Production' ? 1 : 0,
      parent: 'SIR001',
      pos_parent: `POS-${item.merchantId}`,
      tag: item.merchantType === 'Online' ? 'E-Commerce' : 'In-Store-POS',
      termination: 'NO',
      deleted: 0,
      tid: `TID-${String(outletId).padStart(6, '0')}`,
    },
    timestamps: {
      crdate: formatCrdateTimestamp(new Date()),
      dormancy_live_date: '',
      inspection_type: item.merchantType === 'Online' ? 'Online' : 'Onsite',
      inspection_date: '',
    },
  };
}

export function hydrateOnboardingPipelineItem(
  item: OnboardingPipelineItem,
): OnboardingPipelineItem {
  const normalizedStage: OnboardingStage =
    (item.stage as string) === 'Field Inspection' ? 'Inspection' : item.stage;

  if (item.inspectionRecord) {
    const normalizedMid = normalizeMerchantMid(
      item.inspectionRecord.merchant_profile.merchant_mid,
    );
    if (
      normalizedStage === item.stage &&
      normalizedMid === item.inspectionRecord.merchant_profile.merchant_mid
    ) {
      return item;
    }
    return {
      ...item,
      stage: normalizedStage,
      inspectionRecord: {
        ...item.inspectionRecord,
        merchant_profile: {
          ...item.inspectionRecord.merchant_profile,
          merchant_mid: normalizedMid,
        },
      },
    };
  }
  return {
    ...item,
    stage: normalizedStage,
    inspectionRecord: createInspectionRecordFromPipelineItem({
      ...item,
      stage: normalizedStage,
    }),
  };
}

export interface InspectionValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateOnboardingInspectionRecord(
  record: OnboardingInspectionRecord,
): InspectionValidationResult {
  const errors: Record<string, string> = {};

  const trimmedMid = record.merchant_profile.merchant_mid.trim();
  if (!trimmedMid) {
    errors['merchant_profile.merchant_mid'] = 'Merchant MID is required';
  } else if (!/^\d{1,15}$/.test(trimmedMid)) {
    errors['merchant_profile.merchant_mid'] =
      'Merchant MID must be numeric and at most 15 digits';
  }
  if (!record.merchant_profile.merchant_name.trim()) {
    errors['merchant_profile.merchant_name'] = 'Merchant Name is required';
  }
  const hasJiraTicketText =
    record.merchant_profile.jira_ticket !== undefined
      ? record.merchant_profile.jira_ticket.trim().length > 0
      : true;
  if (
    !hasJiraTicketText ||
    !Number.isInteger(record.merchant_profile.merchant_id) ||
    record.merchant_profile.merchant_id <= 0
  ) {
    errors['merchant_profile.merchant_id'] = 'Jira ticket is required';
  }

  if (
    !Number.isInteger(record.outlet_details.outlet_id) ||
    record.outlet_details.outlet_id <= 0
  ) {
    errors['outlet_details.outlet_id'] = 'Terminal ID must be a positive integer';
  }
  if (!record.outlet_details.outlet_name.trim()) {
    errors['outlet_details.outlet_name'] = 'outlet_name is required';
  }
  const trimmedMcc = (record.outlet_details.mcc ?? '').trim();
  if (trimmedMcc && !/^\d{1,4}$/.test(trimmedMcc)) {
    errors['outlet_details.mcc'] = 'MCC must be numeric and at most 4 digits';
  }

  if (
    record.outlet_details.latitude !== undefined &&
    (Number.isNaN(record.outlet_details.latitude) ||
      record.outlet_details.latitude < -90 ||
      record.outlet_details.latitude > 90)
  ) {
    errors['outlet_details.latitude'] =
      'latitude must be between -90 and 90';
  }
  if (
    record.outlet_details.longitude !== undefined &&
    (Number.isNaN(record.outlet_details.longitude) ||
      record.outlet_details.longitude < -180 ||
      record.outlet_details.longitude > 180)
  ) {
    errors['outlet_details.longitude'] =
      'longitude must be between -180 and 180';
  }

  if (!record.banking_and_financial.aba_account?.trim()) {
    errors['banking_and_financial.aba_account'] = 'aba_account is required';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildPipelineItemFromInspection(params: {
  record: OnboardingInspectionRecord;
  stage: OnboardingStage;
  riskRating: RiskRating;
  assignee: string;
  existingItem?: OnboardingPipelineItem | null;
}): OnboardingPipelineItem {
  const { record, stage, riskRating, assignee, existingItem } = params;
  const now = new Date();
  const submittedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const rawCif = String(
    record.merchant_profile.cif ?? record.merchant_profile.merchant_id,
  ).trim();
  const rawNotes = `${record.outlet_details.outlet_name.trim()} (${record.outlet_details.outlet_city_province || 'KH'}) · MID ${record.merchant_profile.merchant_mid.trim()}${record.system_and_hierarchy?.tid ? ` · TID ${record.system_and_hierarchy.tid.trim()}` : ''}`;

  return {
    id:
      existingItem?.id ??
      `ONB-${Date.now().toString().slice(-5)}-${Math.floor(10 + Math.random() * 90)}`,
    merchantId: record.merchant_profile.merchant_id,
    merchantNameEn: record.merchant_profile.merchant_name.trim().slice(0, 200),
    merchantNameKh: (
      existingItem?.merchantNameKh || record.merchant_profile.merchant_name.trim()
    ).slice(0, 200),
    cif: (rawCif || String(record.merchant_profile.merchant_id)).slice(0, 32),
    channel:
      existingItem?.channel ??
      (record.merchant_profile.registration_type?.toLowerCase() === 'company'
        ? 'MMP'
        : 'Onsite'),
    merchantType:
      record.merchant_profile.is_online === 1 ? 'Online' : 'In-store',
    stage,
    riskRating,
    kycStatus:
      stage === 'Active Production'
        ? 'VERIFIED'
        : (existingItem?.kycStatus ?? 'UNVERIFIED'),
    assignee: existingItem?.assignee || assignee,
    submittedAt: existingItem?.submittedAt || submittedAt,
    notes: rawNotes.slice(0, 400),
    inspectionRecord: record,
  };
}
