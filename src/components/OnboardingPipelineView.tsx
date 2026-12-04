import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  Landmark,
  MapPin,
  Phone,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { HoverSlideButton } from './HoverSlideButton';
import { NeumorphicSwitch } from './NeumorphicSwitch';
import type {
  MakerCheckerRequest,
  Merchant,
  OnboardingInspectionRecord,
  OnboardingPipelineItem,
  OnboardingStage,
  RiskRating,
} from '../types/merchant';
import {
  getNextOnboardingStage,
  ONBOARDING_STAGES,
} from '../utils/operationsLogic';
import {
  buildPipelineItemFromInspection,
  CAMBODIA_PROVINCE_OPTIONS,
  createDefaultInspectionRecord,
  createInspectionRecordFromMerchant,
  createInspectionRecordFromPipelineItem,
  validateOnboardingInspectionRecord,
} from '../utils/onboardingInspectionLogic';

interface OnboardingPipelineViewProps {
  pipeline: OnboardingPipelineItem[];
  merchants: Merchant[];
  requests: MakerCheckerRequest[];
  staffName: string;
  onAdvanceStage: (itemId: string) => void;
  onUpdateRisk: (itemId: string, risk: RiskRating) => void;
  onSaveInspectionRecord: (item: OnboardingPipelineItem, isEdit: boolean) => void;
  onDecision: (requestId: string, decision: 'Approved' | 'Rejected') => void;
  onInspectMerchant: (
    merchantId: number,
    cif?: string,
    fallbackName?: string,
  ) => void;
  onNotify: (message: string) => void;
}

const STAGE_STYLE: Record<OnboardingStage, string> = {
  Draft:
    'bg-slate-200 text-slate-700 border-slate-300 dark:bg-[#24272d] dark:text-[var(--text-muted)] dark:border-[#343842]',
  'Underwriting Review':
    'bg-sky-500/15 text-[var(--accent-cyan-ink)] border-sky-500/35',
  'Field Inspection':
    'bg-amber-500/15 text-[var(--accent-amber-ink)] border-amber-500/35',
  'Agreement Signed':
    'bg-pink-500/15 text-[var(--accent-pink-ink)] border-pink-500/35',
  'Active Production':
    'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35',
};

const RISK_STYLE: Record<RiskRating, string> = {
  Low: 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35',
  Medium: 'bg-amber-500/15 text-[var(--accent-amber-ink)] border-amber-500/35',
  High: 'bg-pink-500/15 text-[var(--accent-pink-ink)] border-pink-500/35',
};

export function OnboardingPipelineView({
  pipeline,
  merchants,
  requests,
  staffName,
  onAdvanceStage,
  onUpdateRisk,
  onSaveInspectionRecord,
  onDecision,
  onInspectMerchant,
  onNotify,
}: OnboardingPipelineViewProps) {
  const [stageFilter, setStageFilter] = useState<'ALL' | OnboardingStage>('ALL');
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskRating>('ALL');

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [record, setRecord] = useState<OnboardingInspectionRecord>(() =>
    createDefaultInspectionRecord(501),
  );
  const [formStage, setFormStage] = useState<OnboardingStage>('Field Inspection');
  const [formRisk, setFormRisk] = useState<RiskRating>('Low');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const formRef = useRef<HTMLElement | null>(null);
  const midInputRef = useRef<HTMLInputElement | null>(null);

  const stageCounts = useMemo(
    () =>
      ONBOARDING_STAGES.map((stage) => ({
        stage,
        count: pipeline.filter((p) => p.stage === stage).length,
      })),
    [pipeline],
  );

  const visibleItems = useMemo(
    () =>
      pipeline.filter((item) => {
        if (stageFilter !== 'ALL' && item.stage !== stageFilter) return false;
        if (riskFilter !== 'ALL' && item.riskRating !== riskFilter) return false;
        return true;
      }),
    [pipeline, stageFilter, riskFilter],
  );

  const pendingApprovals = useMemo(
    () => requests.filter((r) => r.status === 'Pending'),
    [requests],
  );

  const nextNumericMerchantId = useMemo(() => {
    const maxId = pipeline.reduce(
      (max, p) => Math.max(max, p.merchantId, p.inspectionRecord?.merchant_profile.merchant_id ?? 0),
      500,
    );
    return maxId + 1;
  }, [pipeline]);

  const handleResetToNew = (focusMid = false) => {
    setEditingItemId(null);
    setRecord(createDefaultInspectionRecord(nextNumericMerchantId));
    setFormStage('Field Inspection');
    setFormRisk('Low');
    setFormErrors({});
    if (focusMid) {
      window.setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        midInputRef.current?.focus();
      }, 40);
    }
  };

  const handleLoadPipelineItem = (item: OnboardingPipelineItem) => {
    setEditingItemId(item.id);
    setRecord(createInspectionRecordFromPipelineItem(item));
    setFormStage(item.stage);
    setFormRisk(item.riskRating);
    setFormErrors({});
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleQuickFillMerchant = (merchantIdStr: string) => {
    if (!merchantIdStr) return;
    const found = merchants.find((m) => String(m.id) === merchantIdStr);
    if (!found) return;
    setRecord(createInspectionRecordFromMerchant(found));
    setFormErrors({});
  };

  const handleSubmitInspection = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateOnboardingInspectionRecord(record);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      onNotify('Please complete required merchant profile, outlet details, and banking fields');
      return;
    }

    const existing = editingItemId
      ? pipeline.find((p) => p.id === editingItemId) ?? null
      : null;

    const item = buildPipelineItemFromInspection({
      record,
      stage: formStage,
      riskRating: formRisk,
      assignee: staffName,
      existingItem: existing,
    });

    onSaveInspectionRecord(item, existing !== null);
    setEditingItemId(null);
    setRecord(
      createDefaultInspectionRecord(
        existing ? nextNumericMerchantId : Math.max(nextNumericMerchantId, item.merchantId + 1),
      ),
    );
    setFormStage('Field Inspection');
    setFormRisk('Low');
    setFormErrors({});
  };

  const handleDownloadJson = () => {
    const payload = JSON.stringify(record, null, 2);
    const blob = new Blob([payload], {
      type: 'application/json;charset=utf-8;',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${record.merchant_profile.merchant_mid || 'onboarding-inspection'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    onNotify('Downloaded Onboarding Inspection JSON');
  };

  const inputCls = (errKey?: string) =>
    `w-full px-3.5 py-2 glass-input-pill text-xs ${
      errKey && formErrors[errKey] ? '!border-[#e83e91]' : ''
    }`;

  return (
    <div className="space-y-4">
      {/* Lifecycle Stage Stepper Summary */}
      <section
        aria-label="Onboarding lifecycle stages"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        {stageCounts.map((entry, idx) => {
          const isActive = stageFilter === entry.stage;
          return (
            <button
              key={entry.stage}
              type="button"
              data-active={isActive ? 'true' : undefined}
              onClick={() =>
                setStageFilter((prev) =>
                  prev === entry.stage ? 'ALL' : entry.stage,
                )
              }
              className="text-left p-4 glass-card-interactive"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Stage 0{idx + 1}
                </span>
                <span className={`glass-badge ${STAGE_STYLE[entry.stage]}`}>
                  <span className="glass-dot" aria-hidden="true" />
                  {entry.count}
                </span>
              </div>
              <p className="text-xs font-bold text-[var(--text-primary)] mt-2 truncate">
                {entry.stage}
              </p>
            </button>
          );
        })}
      </section>

      {/* Structured Onboarding & Inspection Data Entry Schema Module */}
      <section
        ref={formRef}
        aria-label="Merchant and Outlet Onboarding Inspection Form"
        className="glass-card overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border-default)] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[var(--accent-lime-ink)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {editingItemId
                  ? `Editing Inspection Record (${editingItemId})`
                  : 'Merchant & Outlet Onboarding Inspection Profile'}
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Structured 6-section schema capturing merchant profile, physical outlet geo-coordinates, banking, contacts, hierarchy, and timestamps.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Quick-fill from Merchant Directory"
              defaultValue=""
              onChange={(e) => {
                handleQuickFillMerchant(e.target.value);
                e.target.value = '';
              }}
              className="glass-input-pill px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
            >
              <option value="">Quick-Fill from Merchant...</option>
              {merchants.slice(0, 30).map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.merchant_name_en} (CIF {m.cif})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="glass-capsule-btn glass-capsule-btn-sky px-3.5 py-1.5 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            {editingItemId && (
              <button
                type="button"
                onClick={() => handleResetToNew(false)}
                aria-label="Cancel editing inspection record"
                className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmitInspection} className="p-5 space-y-5">
          {/* 1. Merchant Profile (Required) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[var(--accent-lime-ink)]" />
                <h3 className="text-xs font-bold text-[var(--text-primary)]">
                  1. Merchant Profile
                </h3>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                Core identity &amp; registration · Required
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="ins-merchant-mid" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Merchant MID *
                </label>
                <input
                  ref={midInputRef}
                  id="ins-merchant-mid"
                  type="text"
                  placeholder="e.g. MID-4192597"
                  value={record.merchant_profile.merchant_mid}
                  onChange={(e) => {
                    setRecord((prev) => ({
                      ...prev,
                      merchant_profile: { ...prev.merchant_profile, merchant_mid: e.target.value },
                    }));
                    setFormErrors((prev) => ({ ...prev, 'merchant_profile.merchant_mid': '' }));
                  }}
                  className={inputCls('merchant_profile.merchant_mid')}
                />
                {formErrors['merchant_profile.merchant_mid'] && (
                  <p className="text-[10px] text-[var(--status-red-ink)] mt-1">{formErrors['merchant_profile.merchant_mid']}</p>
                )}
              </div>

              <div>
                <label htmlFor="ins-merchant-name" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Merchant Name *
                </label>
                <input
                  id="ins-merchant-name"
                  type="text"
                  placeholder="Registered merchant name"
                  value={record.merchant_profile.merchant_name}
                  onChange={(e) => {
                    setRecord((prev) => ({
                      ...prev,
                      merchant_profile: { ...prev.merchant_profile, merchant_name: e.target.value },
                    }));
                    setFormErrors((prev) => ({ ...prev, 'merchant_profile.merchant_name': '' }));
                  }}
                  className={inputCls('merchant_profile.merchant_name')}
                />
                {formErrors['merchant_profile.merchant_name'] && (
                  <p className="text-[10px] text-[var(--status-red-ink)] mt-1">{formErrors['merchant_profile.merchant_name']}</p>
                )}
              </div>

              <div>
                <label htmlFor="ins-merchant-id" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Merchant ID *
                </label>
                <input
                  id="ins-merchant-id"
                  type="number"
                  value={record.merchant_profile.merchant_id}
                  onChange={(e) => {
                    setRecord((prev) => ({
                      ...prev,
                      merchant_profile: {
                        ...prev.merchant_profile,
                        merchant_id: Number.parseInt(e.target.value, 10) || 0,
                      },
                    }));
                    setFormErrors((prev) => ({ ...prev, 'merchant_profile.merchant_id': '' }));
                  }}
                  className={inputCls('merchant_profile.merchant_id')}
                />
                {formErrors['merchant_profile.merchant_id'] && (
                  <p className="text-[10px] text-[var(--status-red-ink)] mt-1">{formErrors['merchant_profile.merchant_id']}</p>
                )}
              </div>

              <div>
                <label htmlFor="ins-biz-type" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Business Type
                </label>
                <input
                  id="ins-biz-type"
                  type="text"
                  placeholder="e.g. Food & Drink, Grocery"
                  value={record.merchant_profile.merchant_bussiness_type ?? ''}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      merchant_profile: {
                        ...prev.merchant_profile,
                        merchant_bussiness_type: e.target.value,
                      },
                    }))
                  }
                  className={inputCls()}
                />
              </div>

              <div>
                <label htmlFor="ins-cif" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  CIF Number
                </label>
                <input
                  id="ins-cif"
                  type="number"
                  placeholder="e.g. 4192597"
                  value={record.merchant_profile.cif ?? ''}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      merchant_profile: {
                        ...prev.merchant_profile,
                        cif: e.target.value ? Number.parseInt(e.target.value, 10) : undefined,
                      },
                    }))
                  }
                  className={inputCls()}
                />
              </div>

              <div>
                <label htmlFor="ins-reg-type" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Registration Type
                </label>
                <select
                  id="ins-reg-type"
                  value={record.merchant_profile.registration_type ?? 'individual'}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      merchant_profile: {
                        ...prev.merchant_profile,
                        registration_type: e.target.value,
                      },
                    }))
                  }
                  className={inputCls()}
                >
                  <option value="individual">individual</option>
                  <option value="company">company</option>
                </select>
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Online Merchant
                </span>
                <div className="h-[38px] px-3.5 glass-input-pill flex items-center justify-between gap-3">
                  <NeumorphicSwitch
                    id="ins-is-online"
                    checked={(record.merchant_profile.is_online ?? 0) === 1}
                    ariaLabel="Online Merchant"
                    labelText={
                      record.merchant_profile.is_online === 1
                        ? 'Online'
                        : 'Physical'
                    }
                    labelTextClassName={`text-xs font-semibold whitespace-nowrap ${
                      record.merchant_profile.is_online === 1
                        ? 'text-[var(--accent-cyan-ink)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                    onChange={(checked) =>
                      setRecord((prev) => ({
                        ...prev,
                        merchant_profile: {
                          ...prev.merchant_profile,
                          is_online: checked ? 1 : 0,
                        },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Outlet Details (Required) */}
          <div className="pt-5 border-t border-[var(--border-default)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
                <h3 className="text-xs font-bold text-[var(--text-primary)]">
                  2. Outlet Details
                </h3>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                Store location &amp; geo-coordinates · Required
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="ins-outlet-id" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Outlet ID *
                </label>
                <input
                  id="ins-outlet-id"
                  type="number"
                  value={record.outlet_details.outlet_id}
                  onChange={(e) => {
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: {
                        ...prev.outlet_details,
                        outlet_id: Number.parseInt(e.target.value, 10) || 0,
                      },
                    }));
                    setFormErrors((prev) => ({ ...prev, 'outlet_details.outlet_id': '' }));
                  }}
                  className={inputCls('outlet_details.outlet_id')}
                />
                {formErrors['outlet_details.outlet_id'] && (
                  <p className="text-[10px] text-[var(--status-red-ink)] mt-1">{formErrors['outlet_details.outlet_id']}</p>
                )}
              </div>

              <div>
                <label htmlFor="ins-outlet-name" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Outlet Name *
                </label>
                <input
                  id="ins-outlet-name"
                  type="text"
                  placeholder="Outlet location name"
                  value={record.outlet_details.outlet_name}
                  onChange={(e) => {
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: { ...prev.outlet_details, outlet_name: e.target.value },
                    }));
                    setFormErrors((prev) => ({ ...prev, 'outlet_details.outlet_name': '' }));
                  }}
                  className={inputCls('outlet_details.outlet_name')}
                />
                {formErrors['outlet_details.outlet_name'] && (
                  <p className="text-[10px] text-[var(--status-red-ink)] mt-1">{formErrors['outlet_details.outlet_name']}</p>
                )}
              </div>

              <div>
                <label htmlFor="ins-city-province" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  City / Province
                </label>
                <select
                  id="ins-city-province"
                  value={record.outlet_details.outlet_city_province ?? 'PHNOM PENH'}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: {
                        ...prev.outlet_details,
                        outlet_city_province: e.target.value,
                      },
                    }))
                  }
                  className={inputCls()}
                >
                  {CAMBODIA_PROVINCE_OPTIONS.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                  {record.outlet_details.outlet_city_province &&
                    !CAMBODIA_PROVINCE_OPTIONS.includes(
                      record.outlet_details.outlet_city_province as (typeof CAMBODIA_PROVINCE_OPTIONS)[number],
                    ) && (
                      <option value={record.outlet_details.outlet_city_province}>
                        {record.outlet_details.outlet_city_province}
                      </option>
                    )}
                </select>
              </div>

              <div>
                <label htmlFor="ins-outlet-phone" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Outlet Phone
                </label>
                <input
                  id="ins-outlet-phone"
                  type="text"
                  placeholder="+855 12 000 000"
                  value={record.outlet_details.outlet_phone ?? ''}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: { ...prev.outlet_details, outlet_phone: e.target.value },
                    }))
                  }
                  className={inputCls()}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="ins-outlet-address" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Outlet Address
                </label>
                <input
                  id="ins-outlet-address"
                  type="text"
                  placeholder="Street / Village / Sangkat / Khan"
                  value={record.outlet_details.outlet_address ?? ''}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: { ...prev.outlet_details, outlet_address: e.target.value },
                    }))
                  }
                  className={inputCls()}
                />
              </div>

              <div>
                <label htmlFor="ins-lat" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Latitude
                </label>
                <input
                  id="ins-lat"
                  type="number"
                  step="0.0001"
                  value={record.outlet_details.latitude ?? ''}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: {
                        ...prev.outlet_details,
                        latitude: e.target.value ? Number.parseFloat(e.target.value) : undefined,
                      },
                    }))
                  }
                  className={inputCls('outlet_details.latitude')}
                />
              </div>

              <div>
                <label htmlFor="ins-lng" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Longitude
                </label>
                <input
                  id="ins-lng"
                  type="number"
                  step="0.0001"
                  value={record.outlet_details.longitude ?? ''}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      outlet_details: {
                        ...prev.outlet_details,
                        longitude: e.target.value ? Number.parseFloat(e.target.value) : undefined,
                      },
                    }))
                  }
                  className={inputCls('outlet_details.longitude')}
                />
              </div>
            </div>
          </div>

          {/* 3. Banking & Financial (Required) + 4. Contact Info */}
          <div className="pt-5 border-t border-[var(--border-default)] grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-[var(--accent-lime-ink)]" />
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    3. Banking &amp; Financial
                  </h3>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">Required</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label htmlFor="ins-aba-account" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 truncate">
                    ABA Account *
                  </label>
                  <input
                    id="ins-aba-account"
                    type="text"
                    placeholder="e.g. 004192597"
                    value={record.banking_and_financial.aba_account ?? ''}
                    onChange={(e) => {
                      setRecord((prev) => ({
                        ...prev,
                        banking_and_financial: {
                          ...prev.banking_and_financial,
                          aba_account: e.target.value,
                        },
                      }));
                      setFormErrors((prev) => ({ ...prev, 'banking_and_financial.aba_account': '' }));
                    }}
                    className={inputCls('banking_and_financial.aba_account')}
                  />
                  {formErrors['banking_and_financial.aba_account'] && (
                    <p className="text-[10px] text-[var(--status-red-ink)] mt-1">
                      {formErrors['banking_and_financial.aba_account']}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ins-currency" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 truncate">
                    Currency
                  </label>
                  <select
                    id="ins-currency"
                    value={record.banking_and_financial.merchant_currency ?? 'USD'}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        banking_and_financial: {
                          ...prev.banking_and_financial,
                          merchant_currency: e.target.value,
                        },
                      }))
                    }
                    className={inputCls()}
                  >
                    <option value="USD">USD</option>
                    <option value="KHR">KHR</option>
                    {record.banking_and_financial.merchant_currency &&
                      record.banking_and_financial.merchant_currency !== 'USD' &&
                      record.banking_and_financial.merchant_currency !== 'KHR' && (
                        <option value={record.banking_and_financial.merchant_currency}>
                          {record.banking_and_financial.merchant_currency}
                        </option>
                      )}
                  </select>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 truncate">
                    Accept Bakong
                  </span>
                  <div className="h-[38px] px-3.5 glass-input-pill flex items-center justify-between gap-2">
                    <NeumorphicSwitch
                      id="ins-bakong"
                      checked={(record.banking_and_financial.accept_bakong ?? 1) === 1}
                      ariaLabel="Accept Bakong"
                      labelText={
                        (record.banking_and_financial.accept_bakong ?? 1) === 1
                          ? 'Enabled'
                          : 'Disabled'
                      }
                      labelTextClassName={`text-xs font-semibold whitespace-nowrap ${
                        (record.banking_and_financial.accept_bakong ?? 1) === 1
                          ? 'text-[var(--accent-lime-ink)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                      onChange={(checked) =>
                        setRecord((prev) => ({
                          ...prev,
                          banking_and_financial: {
                            ...prev.banking_and_financial,
                            accept_bakong: checked ? 1 : 0,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    4. Contact Info
                  </h3>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">Primary communication channels</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ins-phone-number" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Phone Number
                  </label>
                  <input
                    id="ins-phone-number"
                    type="text"
                    placeholder="+855 12 889 412"
                    value={record.contact_info?.phone_number ?? ''}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        contact_info: { ...prev.contact_info, phone_number: e.target.value },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>

                <div>
                  <label htmlFor="ins-email" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Email Address
                  </label>
                  <input
                    id="ins-email"
                    type="email"
                    placeholder="merchant@domain.kh"
                    value={record.contact_info?.email ?? ''}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        contact_info: { ...prev.contact_info, email: e.target.value },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 5. System & Hierarchy + 6. Timestamps */}
          <div className="pt-5 border-t border-[var(--border-default)] grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-[var(--accent-pink-ink)]" />
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    5. System &amp; Hierarchy
                  </h3>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">Parent routing, status, and system tags</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="ins-status-code" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Status Code
                  </label>
                  <input
                    id="ins-status-code"
                    type="number"
                    value={record.system_and_hierarchy?.status ?? 1}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        system_and_hierarchy: {
                          ...prev.system_and_hierarchy,
                          status: Number.parseInt(e.target.value, 10) || 0,
                        },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>

                <div>
                  <label htmlFor="ins-parent" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Parent Code
                  </label>
                  <input
                    id="ins-parent"
                    type="text"
                    placeholder="e.g. SIR001"
                    value={record.system_and_hierarchy?.parent ?? ''}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        system_and_hierarchy: { ...prev.system_and_hierarchy, parent: e.target.value },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>

                <div>
                  <label htmlFor="ins-pos-parent" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    POS Parent
                  </label>
                  <input
                    id="ins-pos-parent"
                    type="text"
                    placeholder="e.g. POS-001"
                    value={record.system_and_hierarchy?.pos_parent ?? ''}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        system_and_hierarchy: { ...prev.system_and_hierarchy, pos_parent: e.target.value },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>

                <div>
                  <label htmlFor="ins-tid" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Terminal ID
                  </label>
                  <input
                    id="ins-tid"
                    type="text"
                    placeholder="e.g. TID-000101"
                    value={record.system_and_hierarchy?.tid ?? ''}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        system_and_hierarchy: { ...prev.system_and_hierarchy, tid: e.target.value },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="ins-tag" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Tag
                  </label>
                  <input
                    id="ins-tag"
                    type="text"
                    placeholder="e.g. Dual-Currency-KHQR"
                    value={record.system_and_hierarchy?.tag ?? ''}
                    onChange={(e) =>
                      setRecord((prev) => ({
                        ...prev,
                        system_and_hierarchy: { ...prev.system_and_hierarchy, tag: e.target.value },
                      }))
                    }
                    className={inputCls()}
                  />
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Termination
                  </span>
                  <div className="h-[38px] px-3.5 glass-input-pill flex items-center">
                    <NeumorphicSwitch
                      id="ins-termination"
                      checked={(record.system_and_hierarchy?.termination ?? 'NO') === 'YES'}
                      ariaLabel="Termination"
                      labelText={
                        (record.system_and_hierarchy?.termination ?? 'NO') === 'YES'
                          ? 'YES'
                          : 'NO'
                      }
                      labelTextClassName={`text-xs font-semibold whitespace-nowrap ${
                        (record.system_and_hierarchy?.termination ?? 'NO') === 'YES'
                          ? 'text-[var(--accent-pink-ink)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                      onChange={(checked) =>
                        setRecord((prev) => ({
                          ...prev,
                          system_and_hierarchy: {
                            ...prev.system_and_hierarchy,
                            termination: checked ? 'YES' : 'NO',
                          },
                        }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Deleted Flag
                  </span>
                  <div className="h-[38px] px-3.5 glass-input-pill flex items-center">
                    <NeumorphicSwitch
                      id="ins-deleted"
                      checked={(record.system_and_hierarchy?.deleted ?? 0) === 1}
                      ariaLabel="Deleted Flag"
                      labelText={
                        (record.system_and_hierarchy?.deleted ?? 0) === 1
                          ? 'Deleted'
                          : 'Active'
                      }
                      labelTextClassName={`text-xs font-semibold whitespace-nowrap ${
                        (record.system_and_hierarchy?.deleted ?? 0) === 1
                          ? 'text-[var(--accent-pink-ink)]'
                          : 'text-[var(--accent-lime-ink)]'
                      }`}
                      onChange={(checked) =>
                        setRecord((prev) => ({
                          ...prev,
                          system_and_hierarchy: {
                            ...prev.system_and_hierarchy,
                            deleted: checked ? 1 : 0,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="xl:col-span-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--accent-amber-ink)]" />
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">
                    6. Timestamps
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
                  <div>
                    <label htmlFor="ins-crdate" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                      Creation Date
                    </label>
                    <input
                      id="ins-crdate"
                      type="text"
                      placeholder="DD/MM/YY HH:MM"
                      value={record.timestamps?.crdate ?? ''}
                      onChange={(e) =>
                        setRecord((prev) => ({
                          ...prev,
                          timestamps: { ...prev.timestamps, crdate: e.target.value },
                        }))
                      }
                      className={inputCls()}
                    />
                  </div>

                  <div>
                    <label htmlFor="ins-dormancy" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                      Dormancy Live Date
                    </label>
                    <input
                      id="ins-dormancy"
                      type="text"
                      placeholder="DD/MM/YY"
                      value={record.timestamps?.dormancy_live_date ?? ''}
                      onChange={(e) =>
                        setRecord((prev) => ({
                          ...prev,
                          timestamps: {
                            ...prev.timestamps,
                            dormancy_live_date: e.target.value,
                          },
                        }))
                      }
                      className={inputCls()}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border-default)]">
                <div>
                  <label htmlFor="ins-pipeline-stage" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    id="ins-pipeline-stage"
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as OnboardingStage)}
                    className={inputCls()}
                  >
                    {ONBOARDING_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ins-pipeline-risk" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Risk Rating
                  </label>
                  <select
                    id="ins-pipeline-risk"
                    value={formRisk}
                    onChange={(e) => setFormRisk(e.target.value as RiskRating)}
                    className={inputCls()}
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleResetToNew(false)}
              className="glass-capsule-btn px-4 py-2 text-[var(--text-secondary)] text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{editingItemId ? 'Discard Changes' : 'Reset Form'}</span>
            </button>

            <HoverSlideButton
              type="submit"
              textOne={
                editingItemId ? 'Update Inspection Record' : 'Save Inspection Record'
              }
              textTwo={editingItemId ? 'Apply!' : 'Commit!'}
            />
          </div>
        </form>
      </section>

      {/* Onboarding & Field Inspection Table */}
      <section className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-default)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[var(--accent-lime-ink)]" />
            <h2 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)]">
              Onboarding &amp; Field Inspection Pipeline
            </h2>
            <span className="glass-badge bg-[var(--bg-control)] text-[var(--text-muted)] tabular-nums">
              <span
                className="glass-dot text-[var(--accent-lime-ink)]"
                aria-hidden="true"
              />
              {visibleItems.length} of {pipeline.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter onboarding by risk rating"
              value={riskFilter}
              onChange={(e) =>
                setRiskFilter(e.target.value as 'ALL' | RiskRating)
              }
              className="glass-input-pill px-3.5 py-1.5 text-xs text-[var(--text-secondary)]"
            >
              <option value="ALL">All Risk Ratings</option>
              <option value="Low">Low Risk</option>
              <option value="Medium">Medium Risk</option>
              <option value="High">High Risk</option>
            </select>

            {stageFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setStageFilter('ALL')}
                className="glass-capsule-btn glass-capsule-btn-lime px-3 py-1.5 text-xs font-semibold"
              >
                All Stages
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--bg-thead)] border-b border-[var(--border-default)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 pl-4 pr-2">Merchant / MID / Outlet</th>
                <th className="py-3 px-2">Banking &amp; TID</th>
                <th className="py-3 px-2">Lifecycle Stage</th>
                <th className="py-3 px-2">Risk Rating</th>
                <th className="py-3 px-2">KYC Status</th>
                <th className="py-3 px-2">Assignee</th>
                <th className="py-3 pl-2 pr-4 text-right">Stage Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)] text-xs">
              {visibleItems.map((item) => {
                const nextStage = getNextOnboardingStage(item.stage);
                const ins = item.inspectionRecord;
                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      editingItemId === item.id
                        ? 'bg-lime-500/10'
                        : 'hover:bg-[var(--hover-row)]'
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2 max-w-[180px]">
                      <div className="font-bold text-[var(--text-primary)] truncate">
                        {ins?.merchant_profile.merchant_name ?? item.merchantNameEn}
                      </div>
                      <div className="text-[11px] text-[var(--accent-cyan-ink)] mt-0.5 tabular-nums font-mono truncate">
                        {ins?.merchant_profile.merchant_mid ?? `MID-${item.cif}`} · CIF {ins?.merchant_profile.cif ?? item.cif}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                        {ins
                          ? `${ins.outlet_details.outlet_name} (${ins.outlet_details.outlet_city_province ?? 'KH'})`
                          : item.notes}
                      </p>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span className="font-mono text-[var(--text-secondary)] block tabular-nums">
                        {ins?.banking_and_financial.aba_account || '—'} ·{' '}
                        {ins?.banking_and_financial.merchant_currency || 'USD'}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] font-mono">
                        {ins?.system_and_hierarchy?.tid || item.channel} ·{' '}
                        {ins?.banking_and_financial.accept_bakong === 1
                          ? 'Bakong On'
                          : 'Bakong Off'}
                      </span>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span className={`glass-badge ${STAGE_STYLE[item.stage]}`}>
                        <span className="glass-dot" aria-hidden="true" />
                        {item.stage}
                      </span>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <select
                        aria-label={`Risk rating for ${item.merchantNameEn}`}
                        value={item.riskRating}
                        onChange={(e) =>
                          onUpdateRisk(item.id, e.target.value as RiskRating)
                        }
                        className={`glass-input-pill px-2.5 py-1 text-[11px] font-bold ${RISK_STYLE[item.riskRating]}`}
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                      </select>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span
                        className={`glass-badge ${
                          item.kycStatus === 'VERIFIED'
                            ? 'bg-lime-500/15 text-[var(--accent-lime-ink)]'
                            : 'bg-amber-500/15 text-[var(--accent-amber-ink)]'
                        }`}
                      >
                        <span className="glass-dot" aria-hidden="true" />
                        {item.kycStatus === 'VERIFIED' ? (
                          <ShieldCheck className="w-3 h-3" />
                        ) : (
                          <ShieldAlert className="w-3 h-3" />
                        )}
                        {item.kycStatus}
                      </span>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span className="text-[var(--text-secondary)] block">
                        {item.assignee}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {ins?.timestamps?.crdate || item.submittedAt}
                      </span>
                    </td>
                    <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLoadPipelineItem(item)}
                          title="Edit structured inspection data"
                          className="glass-capsule-btn glass-capsule-btn-sky px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit Data</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const matchedMerchant = merchants.find(
                              (m) => m.id === item.merchantId || m.cif === item.cif,
                            );
                            if (matchedMerchant) {
                              onInspectMerchant(
                                matchedMerchant.id,
                                matchedMerchant.cif,
                                matchedMerchant.merchant_name_en,
                              );
                            } else {
                              handleLoadPipelineItem(item);
                              onNotify(
                                `${item.merchantNameEn} loaded in Inspection Editor (not yet in Master Merchant Directory)`,
                              );
                            }
                          }}
                          className="glass-capsule-btn px-2.5 py-1.5 text-[var(--text-secondary)] text-[11px] font-semibold"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Profile</span>
                        </button>
                        {nextStage ? (
                          <button
                            type="button"
                            onClick={() => onAdvanceStage(item.id)}
                            className="glass-capsule-btn glass-capsule-btn-lime px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
                          >
                            <span>Advance</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <span className="glass-badge bg-lime-500/15 text-[var(--accent-lime-ink)]">
                            <span className="glass-dot" aria-hidden="true" />
                            Live
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pending 4-Eyes Maker-Checker Approvals */}
      <section className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-default)] flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-[0.06em] uppercase text-[var(--text-primary)]">
            4-Eyes Maker-Checker Stage &amp; KYC Approvals
          </h3>
          <span className="glass-badge bg-amber-500/15 text-[var(--accent-amber-ink)] tabular-nums">
            <span className="glass-dot" aria-hidden="true" />
            {pendingApprovals.length} Pending
          </span>
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">
            All 4-Eyes Maker-Checker requests have been actioned.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {pendingApprovals.map((req) => (
              <div
                key={req.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[var(--hover-row)] transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[var(--accent-cyan-ink)]">
                      {req.id}
                    </span>
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {req.merchantNameEn}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      CIF {req.cif}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{req.summary}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Maker: {req.requestedBy} · {req.requestedAt}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onInspectMerchant(req.merchantId, req.cif, req.merchantNameEn)
                    }
                    className="glass-capsule-btn px-3.5 py-1.5 text-[var(--text-secondary)] text-xs font-semibold"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecision(req.id, 'Rejected')}
                    className="glass-capsule-btn glass-capsule-btn-rose px-3.5 py-1.5 text-xs font-bold"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecision(req.id, 'Approved')}
                    className="glass-capsule-btn glass-capsule-btn-lime px-3.5 py-1.5 text-xs font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
