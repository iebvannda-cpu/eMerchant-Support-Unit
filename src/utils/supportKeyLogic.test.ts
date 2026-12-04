import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SUB_CATEGORIES,
  SEED_SUPPORT_KEY_TICKETS,
  SUB_CATEGORY_ITEMS,
  TOTAL_HIERARCHY_ITEMS,
} from '../data/supportHierarchy';
import {
  addWorkingDays,
  buildSupportKeyTicketsCsv,
  computeSlaDueDate,
  computeSupportKeyKpis,
  createInitialSupportKeyDraft,
  evaluateSupportTicketSla,
  filterSupportKeyTickets,
  formatSlaCountdownCounter,
  generateNextSupportKeyTicketId,
  getItemsForSubCategory,
  getSubCategoriesForTaskCategory,
  isSupportKeyTicketOverSla,
  parseSupportKeyTicketsCsv,
  validateSupportKeyTicketInput,
} from './supportKeyLogic';

test('support hierarchy loads all 14 sub-categories and 100+ mapped items', () => {
  assert.equal(ALL_SUB_CATEGORIES.length, 14);
  assert.ok(TOTAL_HIERARCHY_ITEMS >= 100, `Expected >= 100 items, got ${TOTAL_HIERARCHY_ITEMS}`);
  for (const sub of ALL_SUB_CATEGORIES) {
    assert.ok((SUB_CATEGORY_ITEMS[sub]?.length ?? 0) >= 5, `Sub-category ${sub} should have items`);
  }
  assert.equal(getSubCategoriesForTaskCategory('24/7 Support').length, 14);
  assert.ok(getItemsForSubCategory('CREDIT CARD APPLICATION & VETTING').length > 0);
});

test('generateNextSupportKeyTicketId auto-increments TCK-YYYYMMDD-XXXX sequence', () => {
  const targetDate = new Date(2026, 10, 30, 14, 0, 0); // 2026-11-30
  const nextId = generateNextSupportKeyTicketId(SEED_SUPPORT_KEY_TICKETS, targetDate);
  assert.equal(nextId, 'TCK-20261130-0005');

  const nextDay = new Date(2026, 11, 1, 9, 0, 0); // 2026-12-01
  assert.equal(
    generateNextSupportKeyTicketId(SEED_SUPPORT_KEY_TICKETS, nextDay),
    'TCK-20261201-0001',
  );
});

test('validateSupportKeyTicketInput requires MID, Merchant Name, Sub-Category, Item, and Description', () => {
  const emptyDraft = createInitialSupportKeyDraft('KHQR');
  const invalid = validateSupportKeyTicketInput(emptyDraft);
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.merchantId);
  assert.ok(invalid.errors.merchantName);
  assert.ok(invalid.errors.description);

  const valid = validateSupportKeyTicketInput({
    ...emptyDraft,
    merchantId: 'MID-10004921',
    merchantName: 'Angkor Mart Retail Co., Ltd.',
    description: 'Customer QR scan timeout reported at cashier 2.',
  });
  assert.equal(valid.valid, true);
});

test('SLA due date calculation honors 2h Critical, 24h High, and Working Day (excl. Sat/Sun) Medium/Low rules', () => {
  // Critical: 2h immediate -> 2026-11-30 10:15:22
  const critDue = computeSlaDueDate('2026-11-30 08:15:22', 'Critical');
  assert.equal(critDue?.getHours(), 10);
  assert.equal(critDue?.getMinutes(), 15);

  // High: 24h calendar -> 2026-12-01 09:04:45
  const highDue = computeSlaDueDate('2026-11-30 09:04:45', 'High');
  assert.equal(highDue?.getDate(), 1);
  assert.equal(highDue?.getMonth(), 11); // Dec

  // Medium: Thu Dec 3 + 2 Working Days skips Sat 5 & Sun 6 -> Mon Dec 7
  const medThuDue = computeSlaDueDate('2026-12-03 14:30:00', 'Medium');
  assert.equal(medThuDue?.getDate(), 7);
  assert.equal(medThuDue?.getHours(), 14);
  assert.equal(medThuDue?.getMinutes(), 30);

  // Low: Mon Nov 30 + 5 Working Days skips Sat 5 & Sun 6 -> Mon Dec 7
  const lowMonDue = computeSlaDueDate('2026-11-30 11:40:09', 'Low');
  assert.equal(lowMonDue?.getDate(), 7);
  assert.equal(lowMonDue?.getMonth(), 11);

  // Weekend creation snaps to Monday 00:00 before counting working days
  const satStart = new Date(2026, 11, 5, 16, 0, 0); // Sat Dec 5
  const satPlus2 = addWorkingDays(satStart, 2);
  assert.equal(satPlus2.getDate(), 9); // Wed Dec 9 00:00:00
  assert.equal(satPlus2.getHours(), 0);
});

test('SLA evaluation detects Normal, <=20% Warning, <30m approaching breach highlight, and Overdue negative counter', () => {
  // Critical ticket created at 08:15:22 (due 10:15:22). Warning starts <=24m remaining (09:51:22), <30m highlight starts 09:45:22
  const critTicket = SEED_SUPPORT_KEY_TICKETS[0];

  const normalEval = evaluateSupportTicketSla(critTicket, new Date(2026, 10, 30, 9, 0, 0));
  assert.equal(normalEval.status, 'Normal');
  assert.equal(normalEval.isApproachingBreachHighlight, false);

  const approachingBeforeWarning = evaluateSupportTicketSla(critTicket, new Date(2026, 10, 30, 9, 48, 0));
  assert.equal(approachingBeforeWarning.status, 'Normal');
  assert.equal(approachingBeforeWarning.isApproachingBreachHighlight, true);

  const warningEval = evaluateSupportTicketSla(critTicket, new Date(2026, 10, 30, 10, 0, 0));
  assert.equal(warningEval.status, 'Warning');
  assert.equal(warningEval.isApproachingBreachHighlight, true);

  const overdueEval = evaluateSupportTicketSla(critTicket, new Date(2026, 10, 30, 11, 20, 22));
  assert.equal(overdueEval.status, 'Overdue');
  assert.equal(overdueEval.countdownText, '-01h 05m 00s');
  assert.equal(formatSlaCountdownCounter(-3900_000), '-01h 05m 00s');
});

test('filterSupportKeyTickets and computeSupportKeyKpis filter and sort accurately across SLA states', () => {
  const evalNow = new Date(2026, 10, 30, 15, 0, 0); // 15:00:00 on 2026-11-30
  const kpis = computeSupportKeyKpis(SEED_SUPPORT_KEY_TICKETS, evalNow);
  assert.equal(kpis.total, 4);
  assert.equal(kpis.processing, 1);
  assert.equal(kpis.criticalActive, 1);
  // At 15:00: 0001 (Critical due 10:15:22) is Overdue; 0002 (High due Dec 1) & 0003 (Medium due Dec 2) are Normal; 0004 is Resolved
  assert.equal(kpis.overSla, 1);
  assert.equal(kpis.slaWarning, 0);
  assert.equal(kpis.onTrack, 2);
  assert.equal(isSupportKeyTicketOverSla(SEED_SUPPORT_KEY_TICKETS[0], evalNow), true);
  assert.equal(isSupportKeyTicketOverSla(SEED_SUPPORT_KEY_TICKETS[1], evalNow), false);
  assert.equal(isSupportKeyTicketOverSla(SEED_SUPPORT_KEY_TICKETS[3], evalNow), false);

  const breached = filterSupportKeyTickets(
    SEED_SUPPORT_KEY_TICKETS,
    {
      search: '',
      taskCategory: 'ALL',
      priority: 'ALL',
      status: 'ALL',
      slaStatus: 'SLA_BREACHED',
      sortBy: 'CREATED_DESC',
    },
    evalNow,
  );
  assert.equal(breached.length, 1);
  assert.equal(breached[0].id, 'TCK-20261130-0001');

  const onTrackSorted = filterSupportKeyTickets(
    SEED_SUPPORT_KEY_TICKETS,
    {
      search: '',
      taskCategory: 'ALL',
      priority: 'ALL',
      status: 'ALL',
      slaStatus: 'ON_TRACK',
      sortBy: 'SLA_DUE_ASC',
    },
    evalNow,
  );
  assert.equal(onTrackSorted.length, 2);
  assert.equal(onTrackSorted[0].id, 'TCK-20261130-0002'); // due Dec 1 before Dec 2

  const byTid = filterSupportKeyTickets(SEED_SUPPORT_KEY_TICKETS, {
    search: 'TID-QR-4410',
    taskCategory: 'ALL',
    priority: 'ALL',
    status: 'ALL',
    slaStatus: 'ALL',
    sortBy: 'CREATED_DESC',
  });
  assert.equal(byTid.length, 1);
  assert.equal(byTid[0].merchantName, 'Brown Coffee & Bakery');

  const byCritical = filterSupportKeyTickets(SEED_SUPPORT_KEY_TICKETS, {
    search: '',
    taskCategory: 'PayWay Online',
    priority: 'Critical',
    status: 'Escalated',
    slaStatus: 'ALL',
    sortBy: 'CREATED_DESC',
  });
  assert.equal(byCritical.length, 1);
});

test('CSV export and import round-trip preserves ticket fields cleanly', () => {
  const csv = buildSupportKeyTicketsCsv(SEED_SUPPORT_KEY_TICKETS);
  const imported = parseSupportKeyTicketsCsv(csv, [], 'IEB Vannda');
  assert.equal(imported.length, SEED_SUPPORT_KEY_TICKETS.length);
  assert.equal(imported[0].id, SEED_SUPPORT_KEY_TICKETS[0].id);
  assert.equal(imported[0].merchantId, SEED_SUPPORT_KEY_TICKETS[0].merchantId);
  assert.equal(imported[0].subCategory, SEED_SUPPORT_KEY_TICKETS[0].subCategory);
  assert.equal(imported[0].priority, SEED_SUPPORT_KEY_TICKETS[0].priority);
});

test('parseSupportKeyTicketsCsv validates subCategory within the row taskCategory', () => {
  const csv = [
    'Ticket ID,Logged By,Created At,Updated At,Communication Type,Priority,Task Category,Sub-Category,Item / Issue,MID,Merchant Name,TID,Account Number,Contact Number,Status,Issue Description',
    'TCK-20261202-0001,IEB Vannda,2026-12-02 09:00:00,2026-12-02 09:00:00,Phone call,High,SOUNDBOX,CREDIT CARD APPLICATION & VETTING,Mismatched Card Item,MID-888,Test Cafe,TID-1,001,012,Open,Audio prompt delay',
  ].join('\n');
  const imported = parseSupportKeyTicketsCsv(csv, [], 'IEB Vannda');
  assert.equal(imported.length, 1);
  assert.equal(imported[0].taskCategory, 'SOUNDBOX');
  const validSubs = getSubCategoriesForTaskCategory('SOUNDBOX');
  assert.ok(validSubs.includes(imported[0].subCategory));
  assert.ok(getItemsForSubCategory(imported[0].subCategory).includes(imported[0].itemIssue));
});
