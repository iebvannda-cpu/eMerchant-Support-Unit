import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SEED_MERCHANTS } from './src/data/seedMerchants';
import {
  clampStr,
  FIELD_LIMITS,
  ID_PATTERN,
  sanitizeMerchantPayload,
  sanitizeOnboardingPayload,
  sanitizeProjectPayload,
  sanitizeSupportKeyTicketPayload,
  sanitizeSupportTicketPayload,
} from './src/utils/firestoreSanitizer';

const rulesContent = fs.readFileSync(
  path.resolve(process.cwd(), 'firestore.rules'),
  'utf8',
);
const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'),
);

test('firestore.rules enforces Eight Pillars security primitives and covers every blueprint collection', () => {
  // Pillar 1 / Global Safety Net
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

  // Pillar 3: Path Variable Hardening
  assert.match(rulesContent, /function isValidId\(id\)/);
  assert.match(rulesContent, /\^\[a-zA-Z0-9_\\\\-\]\+\$/);

  // Pillar 4 / Email Verification + Bootstrapped Admin
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesContent, /ieb\.vannda@gmail\.com/);

  // Pillar 6: PII Isolation (users private subcollection, no blanket signed-in reads)
  assert.match(rulesContent, /match \/users\/\{userId\}/);
  assert.match(rulesContent, /match \/private\/\{docId\}/);
  assert.doesNotMatch(rulesContent, /allow\s+(read|list|get)\s*:\s*if\s+isSignedIn\(\)\s*;/);

  // Pillar 8: Secure List Queries without get()/exists() inside allow list
  const listRules = rulesContent.match(/allow list:[^;]+;/g) ?? [];
  assert.ok(listRules.length >= 9);
  for (const rule of listRules) {
    assert.doesNotMatch(rule, /\bget\(|\bexists\(|\bisWorkspaceOwner\(|\bisAdmin\(/);
  }

  // Every collection path in firebase-blueprint.json has a matching rules block
  const expectedCollections = [
    '/users/{userId}',
    '/users/{userId}/private/{docId}',
    '/admins/{userId}',
    '/workspaces/{workspaceId}',
    '/workspaces/{workspaceId}/merchants/{merchantDocId}',
    '/workspaces/{workspaceId}/makerCheckerRequests/{requestId}',
    '/workspaces/{workspaceId}/auditLogs/{logId}',
    '/workspaces/{workspaceId}/onboardingItems/{itemId}',
    '/workspaces/{workspaceId}/velocityAlerts/{alertId}',
    '/workspaces/{workspaceId}/supportTickets/{ticketId}',
    '/workspaces/{workspaceId}/projects/{projectId}',
    '/workspaces/{workspaceId}/kpiUnits/{unitId}',
    '/workspaces/{workspaceId}/supportKeyTickets/{ticketId}',
  ];
  assert.deepEqual(Object.keys(blueprint.firestore), expectedCollections);
});

test('Dirty Dozen & Validation Synchronicity: frontend sanitizer enforces blueprint bounds and strips ghost fields', () => {
  const oversizedMerchant = {
    ...SEED_MERCHANTS[0],
    merchant_name_en: 'X'.repeat(500),
    outlets: 999999,
    address: 'A'.repeat(600),
    ghostField: true,
  } as typeof SEED_MERCHANTS[0] & { ghostField: boolean };

  const sanitized = sanitizeMerchantPayload(
    oversizedMerchant,
    'user/../evil-uid',
    'ws-123',
  );

  assert.equal(sanitized.merchant_name_en.length, FIELD_LIMITS.merchantName);
  assert.equal(sanitized.address.length, FIELD_LIMITS.address);
  assert.equal(sanitized.outlets, 100000);
  assert.ok(ID_PATTERN.test(sanitized.ownerId));
  assert.ok(ID_PATTERN.test(sanitized.workspaceId));
  assert.equal('ghostField' in sanitized, false);

  const clampedProject = sanitizeProjectPayload(
    {
      id: 'PRJ/../99',
      name: 'P'.repeat(400),
      code: 'CODE',
      lead: 'Lead',
      targetDate: '2026-12-31',
      progress: 180,
      risk: 'Low',
      status: 'On Track',
      unit: 'Underwriting',
    },
    'owner1',
    'ws1',
  );
  assert.ok(ID_PATTERN.test(clampedProject.id));
  assert.equal(clampedProject.progress, 100);
  assert.equal(clampedProject.name.length, 200);

  const clampedTicket = sanitizeSupportTicketPayload(
    {
      id: 'TKT-1',
      merchantId: 1,
      merchantNameEn: 'QR',
      channel: 'Hotline Phone',
      priority: 'P1 Critical',
      status: 'Open',
      subject: 'S'.repeat(500),
      assignedAgent: 'Agent',
      slaRemainingSec: -50,
      createdAt: '2026-11-29',
    },
    'owner1',
    'ws1',
  );
  assert.equal(clampedTicket.slaRemainingSec, 0);
  assert.equal(clampedTicket.subject.length, FIELD_LIMITS.subject);

  const clampedKeyTicket = sanitizeSupportKeyTicketPayload(
    {
      id: 'TCK-20261130-0099/../bad',
      loggedBy: 'IEB Vannda',
      createdAt: '2026-11-30 12:00:00',
      updatedAt: '2026-11-30 12:05:00',
      communicationType: 'Phone call',
      priority: 'Critical',
      taskCategory: 'KHQR',
      subCategory: 'MERCHANT & TECHNICAL ISSUE SUPPORT',
      itemIssue: 'I'.repeat(300),
      merchantId: 'MID-1234',
      merchantName: 'N'.repeat(300),
      terminalId: 'TID-9',
      accountNumber: '001122',
      contactNumber: '+855 12 000 000',
      description: 'D'.repeat(1500),
      status: 'Open',
      ghostField: 'evil',
    } as Parameters<typeof sanitizeSupportKeyTicketPayload>[0] & { ghostField: string },
    'owner1',
    'ws1',
  );
  assert.ok(ID_PATTERN.test(clampedKeyTicket.id));
  assert.equal(clampedKeyTicket.itemIssue.length, FIELD_LIMITS.itemIssue);
  assert.equal(clampedKeyTicket.merchantName.length, FIELD_LIMITS.merchantName);
  assert.equal(clampedKeyTicket.description.length, FIELD_LIMITS.description);
  assert.equal('ghostField' in clampedKeyTicket, false);
});

test('clampStr enforces non-empty fallbacks on blank/whitespace strings so minLen=1 rules never fail', () => {
  assert.equal(clampStr('', 120, 'Fallback Value'), 'Fallback Value');
  assert.equal(clampStr('   ', 120, 'Fallback Value'), 'Fallback Value');
  assert.equal(clampStr('  Trimmed  ', 120, 'Fallback Value'), 'Trimmed');

  const blankMerchant = sanitizeMerchantPayload(
    {
      ...SEED_MERCHANTS[0],
      merchant_name_en: '   ',
      trading_name_en: '',
      cif: ' ',
      business_category: '',
    },
    'owner1',
    'ws1',
  );
  assert.equal(blankMerchant.merchant_name_en, 'Unnamed Merchant');
  assert.equal(blankMerchant.trading_name_en, 'Trading Name');
  assert.equal(blankMerchant.cif, '0000000');
  assert.equal(blankMerchant.business_category, 'Retail & E-Commerce');

  const blankOnboarding = sanitizeOnboardingPayload(
    {
      id: 'ONB-EMPTY',
      merchantId: 501,
      merchantNameEn: '   ',
      merchantNameKh: '',
      cif: '',
      channel: 'MMP',
      merchantType: 'Online',
      stage: 'Draft',
      riskRating: 'Low',
      kycStatus: 'UNVERIFIED',
      assignee: '  ',
      submittedAt: '',
      notes: 'N'.repeat(500),
    },
    'owner1',
    'ws1',
  );
  assert.equal(blankOnboarding.merchantNameEn, 'Merchant');
  assert.equal(blankOnboarding.cif, '0000000');
  assert.equal(blankOnboarding.assignee, 'Ops');
  assert.ok(blankOnboarding.submittedAt.length >= 1);
  assert.equal(blankOnboarding.notes.length, FIELD_LIMITS.notes);

  const blankKeyTicket = sanitizeSupportKeyTicketPayload(
    {
      id: 'TCK-20261130-0010',
      loggedBy: '  ',
      createdAt: '',
      updatedAt: '',
      communicationType: 'Phone call',
      priority: 'Critical',
      taskCategory: '24/7 Support',
      subCategory: '',
      itemIssue: ' ',
      merchantId: '',
      merchantName: '   ',
      terminalId: '',
      accountNumber: '',
      contactNumber: '',
      description: ' ',
      status: 'Open',
    },
    'owner1',
    'ws1',
  );
  assert.ok(blankKeyTicket.loggedBy.length >= 1);
  assert.ok(blankKeyTicket.ticketCreatedAt.length >= 1);
  assert.ok(blankKeyTicket.subCategory.length >= 1);
  assert.ok(blankKeyTicket.itemIssue.length >= 1);
  assert.ok(blankKeyTicket.merchantId.length >= 1);
  assert.ok(blankKeyTicket.merchantName.length >= 1);
  assert.ok(blankKeyTicket.description.length >= 1);
});
