import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_MAKER_CHECKER_REQUESTS, SEED_MERCHANTS } from '../data/seedMerchants';
import {
  applyMakerCheckerDecision,
  buildMerchantExportRows,
  buildMerchantsCsv,
  computeIndustryChartData,
  computeOnboardingChartData,
  computeOutletTrend,
  computePortfolioKpis,
  computePortfolioSnapshot,
  computeSectorOutletBars,
  computeStatusFunnelData,
  computeTopMerchantEntities,
  computeWeeklyRhythm,
  DEFAULT_FILTERS,
  EXCEL_TEMPLATE_HEADERS,
  filterMerchants,
  isBlankImportedRow,
  mergeOrReplaceMerchants,
  normalizeImportedMerchantRow,
  validateNewMerchantInput,
} from './merchantLogic';

test('computePortfolioKpis returns accurate baseline metrics for seed merchants', () => {
  const kpis = computePortfolioKpis(SEED_MERCHANTS);
  assert.equal(kpis.totalMerchants, 4);
  assert.equal(kpis.totalOutlets, 17);
  assert.equal(kpis.avgOutlets, '4.25');
  assert.equal(kpis.instorePct, 50);
  assert.equal(kpis.onlinePct, 50);
  assert.equal(kpis.verifiedCount, 3);
  assert.equal(kpis.verificationRate, 75);
});

test('filterMerchants filters by text search across Khmer name, CIF, and category', () => {
  const byKhmer = filterMerchants(SEED_MERCHANTS, {
    ...DEFAULT_FILTERS,
    search: 'មីម៉ូ',
  });
  assert.equal(byKhmer.length, 1);
  assert.equal(byKhmer[0].cif, '4188444');

  const byTypeAndChannel = filterMerchants(SEED_MERCHANTS, {
    ...DEFAULT_FILTERS,
    merchantType: 'Online',
    registerType: 'MMP',
  });
  assert.equal(byTypeAndChannel.length, 1);
  assert.equal(byTypeAndChannel[0].merchant_name_en, 'ABA PayWay Direct Hub');
});

test('chart data generators match filtered merchant distribution', () => {
  const onboarding = computeOnboardingChartData(SEED_MERCHANTS);
  assert.deepEqual(
    onboarding.map((d) => [d.key, d.value]),
    [
      ['MMP', 2],
      ['Onsite', 1],
      ['Landing Page', 1],
    ],
  );

  const industry = computeIndustryChartData(SEED_MERCHANTS);
  const food = industry.find((d) => d.key === 'Food & Drink');
  assert.equal(food?.value, 2);

  const funnel = computeStatusFunnelData(SEED_MERCHANTS);
  assert.equal(funnel.find((d) => d.key === 'VERIFIED')?.value, 3);
  assert.equal(funnel.find((d) => d.key === 'Pending')?.value, 1);
});

test('EXCEL_TEMPLATE_HEADERS and buildMerchantsCsv match exact 40-column acquiring schema', () => {
  const expectedHeaders = [
    'Merchant name (EN)',
    'Merchant name (KH)',
    'Merchant Type',
    'Trading name(EN)',
    'Trading name(KH)',
    'Address (EN)',
    'Address (KH)',
    'Refer by',
    'Referral ID',
    'CIF Of Referrer',
    'Tag',
    'USD Account',
    'KHR Account',
    'Register date',
    'Register by',
    'Business category(EN)',
    'Number of outlets',
    'Website',
    'Company Email',
    'Company Phone',
    'Title',
    'Given name',
    'Family name',
    'Position',
    'Email',
    'Phone',
    'Status',
    'Terminate by',
    'Terminate Date',
    'Terminate Reason',
    'Invite status',
    'Name Status',
    'Allow Tip',
    'CIF',
    'New CIF',
    'Created By',
    'Enable payment remark',
    'Registration Type',
    'Dormancy Live Date',
    'Dormancy Period',
  ];

  assert.equal(EXCEL_TEMPLATE_HEADERS.length, 40);
  assert.deepEqual(
    EXCEL_TEMPLATE_HEADERS.map(([label]) => label),
    expectedHeaders,
  );

  const exportRows = buildMerchantExportRows(SEED_MERCHANTS.slice(0, 1));
  assert.deepEqual(Object.keys(exportRows[0]), expectedHeaders);

  const csv = buildMerchantsCsv(SEED_MERCHANTS.slice(0, 1));
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('"Merchant name (EN)","Merchant name (KH)","Merchant Type"'));
  assert.ok(lines[1].includes('"QR MERCHANT"'));
  assert.ok(lines[1].includes('"4192597"'));
});

test('validateNewMerchantInput enforces required fields and unique CIF', () => {
  const errors = validateNewMerchantInput(
    {
      merchant_name_en: '',
      merchant_name_kh: '',
      trading_name_en: '',
      merchant_type: 'In-store',
      business_category: '',
      outlets: 0,
      cif: '4192597',
      usd_account: '',
      khr_account: 'N/A',
      register_type: 'MMP',
      phone: '',
      email: 'invalid-email',
      contact_given_name: '',
      contact_family_name: '',
      contact_position: '',
      address: '',
      website: '',
      allow_tip: 'No',
      enable_remark: 'Yes',
    },
    SEED_MERCHANTS,
  );

  assert.ok(errors.merchant_name_en);
  assert.ok(errors.cif?.includes('already exists'));
  assert.ok(errors.email);
  assert.ok(errors.outlets);
  assert.ok(errors.contact_given_name);
  assert.ok(errors.contact_family_name);
});

test('applyMakerCheckerDecision updates merchant state upon approval and preserves on rejection', () => {
  const approved = applyMakerCheckerDecision(
    SEED_MERCHANTS,
    SEED_MAKER_CHECKER_REQUESTS,
    'MC-2026-014',
    'Approved',
  );
  const mimo = approved.merchants.find((m) => m.id === 3);
  assert.equal(mimo?.name_status, 'VERIFIED');
  assert.equal(mimo?.dormancy_period, '0 Days');
  assert.equal(
    approved.requests.find((r) => r.id === 'MC-2026-014')?.status,
    'Approved',
  );

  const freezeDecision = applyMakerCheckerDecision(
    SEED_MERCHANTS,
    [
      {
        id: 'MC-TEST-FREEZE',
        merchantId: 1,
        merchantNameEn: 'QR MERCHANT',
        cif: '4192597',
        type: 'GATEWAY_FREEZE',
        summary: 'Freeze gateway',
        changes: [
          {
            field: 'gateway_status',
            label: 'Gateway Status',
            before: 'Active',
            after: 'Frozen',
          },
        ],
        requestedBy: 'Maker',
        requestedAt: '2026-11-29 10:00',
        status: 'Pending',
        patch: { gateway_status: 'Frozen' },
      },
    ],
    'MC-TEST-FREEZE',
    'Approved',
  );
  const frozenQr = freezeDecision.merchants.find((m) => m.id === 1);
  assert.equal(frozenQr?.gateway_status, 'Frozen');
  assert.equal(frozenQr?.status, 'Frozen');

  const rejected = applyMakerCheckerDecision(
    SEED_MERCHANTS,
    SEED_MAKER_CHECKER_REQUESTS,
    'MC-2026-013',
    'Rejected',
  );
  const chandy = rejected.merchants.find((m) => m.id === 2);
  assert.equal(chandy?.khr_account, 'N/A');
  assert.equal(chandy?.invite_status, 'Pending');
});

test('normalizeImportedMerchantRow parses all 40 exact headers and mergeOrReplaceMerchants handles CIF merge/replace', () => {
  assert.equal(
    isBlankImportedRow({ 'Merchant name (EN)': '', CIF: '   ' }),
    true,
  );

  const row40 = normalizeImportedMerchantRow(
    {
      'Merchant name (EN)': 'BAYON MART',
      'Merchant name (KH)': 'បាយ័ន ម៉ាត',
      'Merchant Type': 'Online',
      'Trading name(EN)': 'Bayon Digital Mart Co., Ltd',
      'Trading name(KH)': 'បាយ័ន ឌីជីថល ម៉ាត',
      'Address (EN)': 'No. 88, Monivong Blvd, Phnom Penh',
      'Address (KH)': 'ផ្ទះលេខ ៨៨ មហាវិថីព្រះមុនីវង្ស',
      'Refer by': 'Branch 02',
      'Referral ID': 'REF-900',
      'CIF Of Referrer': '3001122',
      Tag: 'VIP-Retail',
      'USD Account': '000 112 3344',
      'KHR Account': '000 112 3345',
      'Register date': '45306',
      'Register by': 'Agent-09',
      'Business category(EN)': 'Retail & E-Commerce',
      'Number of outlets': '12',
      Website: 'https://bayonmart.kh',
      'Company Email': 'corp@bayonmart.kh',
      'Company Phone': '023998877',
      Title: 'Ms.',
      'Given name': 'Dara',
      'Family name': 'Sok',
      Position: 'Director',
      Email: 'dara@bayonmart.kh',
      Phone: '012334455',
      Status: 'Terminated',
      'Terminate by': 'Risk Lead',
      'Terminate Date': '2026-10-01',
      'Terminate Reason': 'Merchant closure',
      'Invite status': 'Active',
      'Name Status': 'VERIFIED',
      'Allow Tip': 'Yes',
      CIF: '6600112',
      'New CIF': '6600112-N',
      'Created By': 'Admin-01',
      'Enable payment remark': 'No',
      'Registration Type': 'Landing Page',
      'Dormancy Live Date': '2026-09-15',
      'Dormancy Period': '30 Days',
    },
    0,
  );

  assert.equal(row40.merchant_name_en, 'BAYON MART');
  assert.equal(row40.trading_name_kh, 'បាយ័ន ឌីជីថល ម៉ាត');
  assert.equal(row40.address_kh, 'ផ្ទះលេខ ៨៨ មហាវិថីព្រះមុនីវង្ស');
  assert.equal(row40.company_email, 'corp@bayonmart.kh');
  assert.equal(row40.company_phone, '023998877');
  assert.equal(row40.register_date, '2024-01-15');
  assert.equal(row40.outlets, 12);
  assert.equal(row40.status, 'Terminated');
  assert.equal(row40.gateway_status, 'Frozen');
  assert.equal(row40.terminate_by, 'Risk Lead');
  assert.equal(row40.terminate_date, '2026-10-01');
  assert.equal(row40.terminate_reason, 'Merchant closure');
  assert.equal(row40.created_by, 'Admin-01');
  assert.equal(row40.enable_remark, 'No');
  assert.equal(row40.register_type, 'Landing Page');
  assert.equal(row40.dormancy_date, '2026-09-15');

  const rowUpdate = normalizeImportedMerchantRow(
    {
      'Merchant name (EN)': 'QR MERCHANT UPDATED',
      CIF: '4192597',
      'Number of outlets': 6,
      'Merchant Type': 'In-store',
      'Name Status': 'VERIFIED',
    },
    1,
  );

  const merged = mergeOrReplaceMerchants(
    SEED_MERCHANTS,
    [rowUpdate, row40],
    'merge',
  );
  assert.equal(merged.length, 5);
  assert.equal(
    merged.find((m) => m.cif === '4192597')?.merchant_name_en,
    'QR MERCHANT UPDATED',
  );
  assert.equal(merged.find((m) => m.cif === '4192597')?.outlets, 6);
  assert.equal(merged.find((m) => m.cif === '6600112')?.merchant_type, 'Online');

  const replaced = mergeOrReplaceMerchants(
    SEED_MERCHANTS,
    [row40],
    'replace',
  );
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].cif, '6600112');
});

test('rhythm, trend, sector volume, top entities, and snapshot helpers compute deterministic results', () => {
  const rhythm = computeWeeklyRhythm(SEED_MERCHANTS);
  assert.equal(rhythm.length, 7);
  assert.equal(rhythm[0].day, 'Mon');
  assert.equal(rhythm[0].highlighted, true);

  const trend = computeOutletTrend(SEED_MERCHANTS);
  assert.equal(trend.length, 4);
  assert.equal(trend[trend.length - 1].value, 17);

  const bars = computeSectorOutletBars(SEED_MERCHANTS);
  assert.ok(bars.some((b) => b.key === 'Food & Drink' && b.value === 9));

  const top = computeTopMerchantEntities(SEED_MERCHANTS);
  assert.equal(top.length, 3);
  assert.equal(top[0].merchant.merchant_name_en, 'MiMo cafe by S.KHUT');
  assert.equal(top[0].merchant.outlets, 8);

  const snapshot = computePortfolioSnapshot(SEED_MERCHANTS);
  assert.equal(snapshot.activeInviteCount, 3);
  assert.equal(snapshot.dualCurrencyCount, 2);
  assert.equal(snapshot.topChannel, 'MMP');
  assert.equal(snapshot.topCategory, 'Food & Drink');
});

