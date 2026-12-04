import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_MERCHANTS } from '../data/seedMerchants';
import { SEED_ONBOARDING_PIPELINE } from '../data/seedOperations';
import {
  buildPipelineItemFromInspection,
  createDefaultInspectionRecord,
  createInspectionRecordFromMerchant,
  hydrateOnboardingPipelineItem,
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
  assert.deepEqual(
    ONBOARDING_INSPECTION_JSON_SCHEMA.properties.outlet_details.required,
    ['outlet_id', 'outlet_name'],
  );
});

test('validateOnboardingInspectionRecord enforces required fields and geo coordinate bounds', () => {
  const empty = createDefaultInspectionRecord(501);
  const res = validateOnboardingInspectionRecord(empty);
  assert.equal(res.valid, false);
  assert.ok(res.errors['merchant_profile.merchant_name']);
  assert.ok(res.errors['outlet_details.outlet_name']);
  assert.ok(res.errors['banking_and_financial.aba_account']);

  const fromMerchant = createInspectionRecordFromMerchant(SEED_MERCHANTS[0]);
  assert.equal(validateOnboardingInspectionRecord(fromMerchant).valid, true);
  assert.equal(fromMerchant.merchant_profile.merchant_name, SEED_MERCHANTS[0].merchant_name_en);
});

test('SEED_ONBOARDING_PIPELINE records include valid 6-section inspection payloads and sanitize cleanly', () => {
  for (const item of SEED_ONBOARDING_PIPELINE) {
    assert.ok(item.inspectionRecord, `Missing inspectionRecord on ${item.id}`);
    const check = validateOnboardingInspectionRecord(item.inspectionRecord);
    assert.equal(check.valid, true, `Invalid inspectionRecord on ${item.id}`);
    const sanitized = sanitizeOnboardingInspectionRecord(item.inspectionRecord);
    assert.equal(
      sanitized.merchant_profile.merchant_mid,
      item.inspectionRecord.merchant_profile.merchant_mid,
    );
  }

  const built = buildPipelineItemFromInspection({
    record: SEED_ONBOARDING_PIPELINE[0].inspectionRecord!,
    stage: 'Field Inspection',
    riskRating: 'Low',
    assignee: 'IEB Vannda',
  });
  assert.equal(built.stage, 'Field Inspection');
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
    stage: 'Field Inspection',
    riskRating: 'Low',
    kycStatus: 'UNVERIFIED',
    assignee: 'Ops',
    submittedAt: '2026-11-28',
    notes: 'SIEM REAP branch',
  });
  assert.ok(hydrated.inspectionRecord);
  assert.equal(hydrated.inspectionRecord?.outlet_details.outlet_city_province, 'SIEM REAP');
});
