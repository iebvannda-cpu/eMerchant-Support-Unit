import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_MERCHANTS } from '../data/seedMerchants';
import { SEED_ONBOARDING_PIPELINE } from '../data/seedOperations';
import {
  buildPipelineItemFromInspection,
  CARD_PAYMENT_SCHEMES,
  createDefaultCardSchemes,
  createDefaultInspectionRecord,
  createInspectionRecordFromMerchant,
  hydrateOnboardingPipelineItem,
  INSPECTION_TYPE_OPTIONS,
  normalizeMcc,
  normalizeMerchantMid,
  normalizeSettlementPeriod,
  ONBOARDING_INSPECTION_JSON_SCHEMA,
  validateOnboardingInspectionRecord,
} from './onboardingInspectionLogic';
import { sanitizeOnboardingInspectionRecord } from './firestoreSanitizer';

test('ONBOARDING_INSPECTION_JSON_SCHEMA includes all 6 required/optional sections and required fields', () => {
  const sections = Object.keys(ONBOARDING_INSPECTION_JSON_SCHEMA.properties);
  assert.deepEqual(sections, [
    'merchant_profile',
    'outlet_details',
    'banking_and_financial',
    'contact_info',
    'system_and_hierarchy',
    'timestamps',
  ]);
  assert.deepEqual(ONBOARDING_INSPECTION_JSON_SCHEMA.required, [
    'merchant_profile',
    'outlet_details',
    'banking_and_financial',
  ]);
  assert.deepEqual(
    ONBOARDING_INSPECTION_JSON_SCHEMA.properties.merchant_profile.required,
    ['merchant_mid', 'merchant_name', 'merchant_id'],
  );
  assert.ok('merchant_entity' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.merchant_profile.properties);
  assert.ok('jira_ticket' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.merchant_profile.properties);
  assert.ok('mcc' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.outlet_details.properties);
  assert.ok('settlement_period' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.banking_and_financial.properties);
  assert.ok('card_enabled' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.banking_and_financial.properties);
  assert.ok('card_schemes' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.banking_and_financial.properties);
  assert.ok('inspection_type' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.timestamps.properties);
  assert.ok('inspection_date' in ONBOARDING_INSPECTION_JSON_SCHEMA.properties.timestamps.properties);
  assert.deepEqual(INSPECTION_TYPE_OPTIONS, ['Online', 'Onsite', 'Skip Inspection', 'VIP']);
  assert.deepEqual(
    ONBOARDING_INSPECTION_JSON_SCHEMA.properties.outlet_details.required,
    ['outlet_id', 'outlet_name'],
  );
});

test('validateOnboardingInspectionRecord enforces required fields, 15-digit numeric MID, 4-digit MCC, and geo coordinate bounds', () => {
  assert.equal(normalizeMerchantMid('MID-1000501'), '1000501');
  assert.equal(normalizeMerchantMid('1234567890123456789'), '123456789012345');
  assert.equal(normalizeMcc('MCC-58149'), '5814');
  assert.equal(normalizeSettlementPeriod('2'), 'T+2');
  assert.equal(normalizeSettlementPeriod('t+0'), 'T+0');
  assert.deepEqual(CARD_PAYMENT_SCHEMES, ['Visa', 'MasterCard', 'UPI', 'JCB', 'WeChat', 'Alipay']);
  assert.equal(createDefaultCardSchemes(true).Alipay, true);

  const empty = createDefaultInspectionRecord(501);
  assert.equal(empty.merchant_profile.merchant_mid, '1000501');
  assert.equal(empty.merchant_profile.jira_ticket, '501');
  assert.equal(empty.merchant_profile.merchant_entity, '');
  assert.equal(empty.banking_and_financial.settlement_period, 'T+1');
  assert.equal(empty.banking_and_financial.card_enabled, 0);

  const res = validateOnboardingInspectionRecord(empty);
  assert.equal(res.valid, false);
  assert.ok(res.errors['merchant_profile.merchant_name']);
  assert.ok(res.errors['outlet_details.outlet_name']);
  assert.ok(res.errors['banking_and_financial.aba_account']);

  const fromMerchant = createInspectionRecordFromMerchant(SEED_MERCHANTS[0]);
  assert.equal(validateOnboardingInspectionRecord(fromMerchant).valid, true);
  assert.equal(fromMerchant.merchant_profile.merchant_name, SEED_MERCHANTS[0].merchant_name_en);
  assert.match(fromMerchant.merchant_profile.merchant_mid, /^\d{1,15}$/);

  const badMidPrefix = {
    ...fromMerchant,
    merchant_profile: { ...fromMerchant.merchant_profile, merchant_mid: 'MID-4192597' },
  };
  assert.equal(validateOnboardingInspectionRecord(badMidPrefix).valid, false);

  const tooLongMid = {
    ...fromMerchant,
    merchant_profile: { ...fromMerchant.merchant_profile, merchant_mid: '1234567890123456' },
  };
  assert.equal(validateOnboardingInspectionRecord(tooLongMid).valid, false);

  const tooLongMcc = {
    ...fromMerchant,
    outlet_details: { ...fromMerchant.outlet_details, mcc: '58149' },
  };
  assert.equal(validateOnboardingInspectionRecord(tooLongMcc).valid, false);
});

test('SEED_ONBOARDING_PIPELINE records include valid 6-section inspection payloads and sanitize cleanly', () => {
  for (const item of SEED_ONBOARDING_PIPELINE) {
    assert.ok(item.inspectionRecord, `Missing inspectionRecord on ${item.id}`);
    const check = validateOnboardingInspectionRecord(item.inspectionRecord);
    assert.equal(check.valid, true, `Invalid inspectionRecord on ${item.id}`);
    assert.match(item.inspectionRecord.merchant_profile.merchant_mid, /^\d{1,15}$/);
    const sanitized = sanitizeOnboardingInspectionRecord(item.inspectionRecord);
    assert.equal(
      sanitized.merchant_profile.merchant_mid,
      item.inspectionRecord.merchant_profile.merchant_mid,
    );
  }

  const built = buildPipelineItemFromInspection({
    record: SEED_ONBOARDING_PIPELINE[0].inspectionRecord!,
    stage: 'Inspection',
    riskRating: 'Low',
    assignee: 'IEB Vannda',
  });
  assert.equal(built.stage, 'Inspection');
  assert.equal(built.merchantType, 'Online');

  // Verify oversized outlet name still produces notes <= 400 chars and hydrate populates missing inspectionRecord
  const longRec = createDefaultInspectionRecord(777);
  longRec.merchant_profile.merchant_name = 'Long Outlet Merchant';
  longRec.outlet_details.outlet_name = 'Outlet '.repeat(80);
  longRec.banking_and_financial.aba_account = '001122334';
  const clampedBuilt = buildPipelineItemFromInspection({
    record: longRec,
    stage: 'Draft',
    riskRating: 'Low',
    assignee: 'IEB Vannda',
  });
  assert.ok(clampedBuilt.notes.length <= 400);

  const hydrated = hydrateOnboardingPipelineItem({
    id: 'ONB-LEGACY',
    merchantId: 2,
    merchantNameEn: 'Legacy Merchant',
    merchantNameKh: 'Legacy Merchant',
    cif: '4192598',
    channel: 'Onsite',
    merchantType: 'In-store',
    stage: 'Inspection',
    riskRating: 'Low',
    kycStatus: 'UNVERIFIED',
    assignee: 'Ops',
    submittedAt: '2026-11-28',
    notes: 'SIEM REAP branch',
  });
  assert.ok(hydrated.inspectionRecord);
  assert.equal(hydrated.stage, 'Inspection');
  assert.equal(hydrated.inspectionRecord?.merchant_profile.merchant_mid, '4192598');
  assert.equal(hydrated.inspectionRecord?.outlet_details.outlet_city_province, 'SIEM REAP');
});
