import { useEffect, useState } from 'react';
import {
  Building,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  Globe,
  Landmark,
  Lock,
  Mail,
  MapPin,
  Phone,
  Share2,
  ShieldAlert,
  Sliders,
  Unlock,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { HoverSlideButton } from './HoverSlideButton';
import { NeumorphicSwitch } from './NeumorphicSwitch';
import type {
  MakerCheckerChange,
  MakerCheckerRequestType,
  Merchant,
  YesNo,
} from '../types/merchant';
import { sanitizeHttpUrl } from '../utils/urlSecurity';

type DrawerTab = 'identity' | 'banking' | 'contact' | 'features';

interface MerchantDrawerProps {
  merchant: Merchant | null;
  onClose: () => void;
  onSubmitMakerRequest: (payload: {
    merchant: Merchant;
    type: MakerCheckerRequestType;
    summary: string;
    changes: MakerCheckerChange[];
    patch: Partial<Merchant>;
  }) => void;
  onNotify: (message: string) => void;
}

export function MerchantDrawer({
  merchant,
  onClose,
  onSubmitMakerRequest,
  onNotify,
}: MerchantDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('identity');
  const [isEditing, setIsEditing] = useState(false);

  // Editable draft fields for Maker-Checker Edit request
  const [draftTradingName, setDraftTradingName] = useState('');
  const [draftOutlets, setDraftOutlets] = useState(1);
  const [draftUsdAccount, setDraftUsdAccount] = useState('');
  const [draftKhrAccount, setDraftKhrAccount] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftAllowTip, setDraftAllowTip] = useState<YesNo>('No');
  const [draftEnableRemark, setDraftEnableRemark] = useState<YesNo>('Yes');

  useEffect(() => {
    if (merchant) {
      setActiveTab('identity');
      setIsEditing(false);
      setDraftTradingName(merchant.trading_name_en);
      setDraftOutlets(merchant.outlets);
      setDraftUsdAccount(merchant.usd_account);
      setDraftKhrAccount(merchant.khr_account);
      setDraftPhone(merchant.phone);
      setDraftAllowTip(merchant.allow_tip);
      setDraftEnableRemark(merchant.enable_remark);
    }
  }, [merchant]);

  useEffect(() => {
    if (!merchant) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [merchant, onClose]);

  if (!merchant) return null;

  const copyAccount = async (label: string, value: string) => {
    if (value === 'N/A') {
      onNotify(`${label} is not configured for this merchant`);
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`Copied "${value}" to clipboard`);
    } catch {
      onNotify(`Account "${value}" ready to copy`);
    }
  };

  const handleSaveMakerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const changes: MakerCheckerChange[] = [];
    const patch: Partial<Merchant> = {};

    if (!draftTradingName.trim() || !draftUsdAccount.trim()) {
      onNotify('Trading name and USD settlement account are required');
      return;
    }
    if (!Number.isFinite(draftOutlets) || draftOutlets < 1) {
      onNotify('Managed outlets must be at least 1');
      return;
    }

    if (draftTradingName.trim() !== merchant.trading_name_en) {
      changes.push({
        field: 'trading_name_en',
        label: 'Trading Name (EN)',
        before: merchant.trading_name_en,
        after: draftTradingName.trim(),
      });
      patch.trading_name_en = draftTradingName.trim();
    }
    if (draftOutlets !== merchant.outlets) {
      changes.push({
        field: 'outlets',
        label: 'Managed Outlets',
        before: String(merchant.outlets),
        after: String(draftOutlets),
      });
      patch.outlets = draftOutlets;
    }
    if (draftUsdAccount.trim() && draftUsdAccount !== merchant.usd_account) {
      changes.push({
        field: 'usd_account',
        label: 'USD Settlement Account',
        before: merchant.usd_account,
        after: draftUsdAccount.trim(),
      });
      patch.usd_account = draftUsdAccount.trim();
    }
    const nextKhr = draftKhrAccount.trim() || 'N/A';
    if (nextKhr !== merchant.khr_account) {
      changes.push({
        field: 'khr_account',
        label: 'KHR Settlement Account',
        before: merchant.khr_account,
        after: nextKhr,
      });
      patch.khr_account = nextKhr;
    }
    const nextPhone = draftPhone.trim() || 'N/A';
    if (nextPhone !== merchant.phone) {
      changes.push({
        field: 'phone',
        label: 'Phone Number',
        before: merchant.phone,
        after: nextPhone,
      });
      patch.phone = nextPhone;
    }
    if (draftAllowTip !== merchant.allow_tip) {
      changes.push({
        field: 'allow_tip',
        label: 'Allow Tipping',
        before: merchant.allow_tip,
        after: draftAllowTip,
      });
      patch.allow_tip = draftAllowTip;
    }
    if (draftEnableRemark !== merchant.enable_remark) {
      changes.push({
        field: 'enable_remark',
        label: 'Enable Payment Remark',
        before: merchant.enable_remark,
        after: draftEnableRemark,
      });
      patch.enable_remark = draftEnableRemark;
    }

    if (changes.length === 0) {
      onNotify('No profile field changes detected');
      setIsEditing(false);
      return;
    }

    onSubmitMakerRequest({
      merchant,
      type: 'PROFILE_EDIT',
      summary: `Update ${changes.map((c) => c.label).join(', ')}`,
      changes,
      patch,
    });
    setIsEditing(false);
  };

  const handleToggleFreezeRequest = () => {
    const isFrozen = merchant.gateway_status === 'Frozen';
    const nextStatus = isFrozen ? 'Active' : 'Frozen';
    onSubmitMakerRequest({
      merchant,
      type: isFrozen ? 'GATEWAY_UNFREEZE' : 'GATEWAY_FREEZE',
      summary: isFrozen
        ? 'Restore payment gateway settlement and terminal acceptance'
        : 'Place temporary hold on payment gateway acceptance',
      changes: [
        {
          field: 'gateway_status',
          label: 'Gateway Status',
          before: merchant.gateway_status,
          after: nextStatus,
        },
      ],
      patch: {
        gateway_status: nextStatus,
        status: nextStatus,
      },
    });
  };

  const handleVerifyKycRequest = () => {
    onSubmitMakerRequest({
      merchant,
      type: 'KYC_VERIFY',
      summary: 'Approve KYC legal name clearance and clear dormancy flag',
      changes: [
        {
          field: 'name_status',
          label: 'KYC Name Status',
          before: merchant.name_status,
          after: 'VERIFIED',
        },
      ],
      patch: {
        name_status: 'VERIFIED',
        dormancy_period: '0 Days',
        dormancy_date: 'N/A',
      },
    });
  };

  const tabs: Array<{ id: DrawerTab; label: string; icon: typeof Building }> = [
    { id: 'identity', label: 'Business Identity', icon: Building },
    { id: 'banking', label: 'Settlement & Accounts', icon: Landmark },
    { id: 'contact', label: 'Contact & Referral', icon: UserCheck },
    { id: 'features', label: 'Features & Risk', icon: Sliders },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-merchant-name"
        className="relative z-50 h-full w-full max-w-2xl glass-modal rounded-l-3xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--glass-border)] flex items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`glass-badge ${
                  merchant.merchant_type === 'In-store'
                    ? 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35'
                    : 'bg-sky-500/15 text-[var(--accent-cyan-ink)] border-sky-400/35'
                }`}
              >
                <span className="glass-dot" aria-hidden="true" />
                <span>{merchant.merchant_type}</span>
              </span>
              <span className="glass-badge bg-white/10 font-mono tabular-nums text-[var(--text-secondary)]">
                CIF: {merchant.cif}
              </span>
              <span
                className={`glass-badge ${
                  merchant.gateway_status === 'Active'
                    ? 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35'
                    : 'bg-pink-500/15 text-[var(--accent-pink-ink)] border-pink-400/35'
                }`}
              >
                <span className="glass-dot" aria-hidden="true" />
                <span>Gateway {merchant.gateway_status}</span>
              </span>
            </div>
            <h2
              id="drawer-merchant-name"
              className="text-xl font-bold text-[var(--text-primary)] truncate"
            >
              {merchant.merchant_name_en}
            </h2>
            <p className="text-xs text-[var(--accent-cyan-ink)] font-medium">
              {merchant.merchant_name_kh}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile drawer"
            className="glass-capsule-btn p-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2.5 border-b border-[var(--glass-border)] overflow-x-auto shrink-0">
          <div
            role="tablist"
            aria-label="Merchant profile sections"
            className="glass-tab-bar"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-active={isActive ? 'true' : undefined}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsEditing(false);
                  }}
                  className="glass-tab"
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isActive ? 'text-[var(--accent-lime-ink)]' : ''
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {isEditing ? (
            <form
              id="maker-edit-form"
              onSubmit={handleSaveMakerEdit}
              className="space-y-4 glass-card p-5 border-[#65a30d]/40 dark:border-[#9be92b]/35"
            >
              <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Maker-Checker Profile Change Request
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Edited fields are queued for Ops Checker approval before
                    going live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="glass-capsule-btn px-3 py-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-trading-name"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Trading Name (EN)
                  </label>
                  <input
                    id="edit-trading-name"
                    type="text"
                    value={draftTradingName}
                    onChange={(e) => setDraftTradingName(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-outlets"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Managed Outlets
                  </label>
                  <input
                    id="edit-outlets"
                    type="number"
                    min={1}
                    value={draftOutlets}
                    onChange={(e) => setDraftOutlets(Number(e.target.value))}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-usd-account"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    USD Settlement Account
                  </label>
                  <input
                    id="edit-usd-account"
                    type="text"
                    value={draftUsdAccount}
                    onChange={(e) => setDraftUsdAccount(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-khr-account"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    KHR Settlement Account
                  </label>
                  <input
                    id="edit-khr-account"
                    type="text"
                    value={draftKhrAccount}
                    onChange={(e) => setDraftKhrAccount(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-phone"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Primary Phone
                  </label>
                  <input
                    id="edit-phone"
                    type="text"
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Allow Tipping
                    </span>
                    <div className="glass-input-pill px-3 py-1.5 flex items-center">
                      <NeumorphicSwitch
                        id="edit-allow-tip"
                        checked={draftAllowTip === 'Yes'}
                        ariaLabel="Allow Tipping"
                        labelText={draftAllowTip}
                        labelTextClassName={`text-xs font-semibold ${
                          draftAllowTip === 'Yes'
                            ? 'text-[var(--accent-lime-ink)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                        onChange={(checked) =>
                          setDraftAllowTip(checked ? 'Yes' : 'No')
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Payment Remark
                    </span>
                    <div className="glass-input-pill px-3 py-1.5 flex items-center">
                      <NeumorphicSwitch
                        id="edit-enable-remark"
                        checked={draftEnableRemark === 'Yes'}
                        ariaLabel="Payment Remark"
                        labelText={draftEnableRemark}
                        labelTextClassName={`text-xs font-semibold ${
                          draftEnableRemark === 'Yes'
                            ? 'text-[var(--accent-lime-ink)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                        onChange={(checked) =>
                          setDraftEnableRemark(checked ? 'Yes' : 'No')
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="glass-capsule-btn px-4 py-2 text-[var(--text-secondary)] text-xs font-semibold"
                >
                  Discard
                </button>
                <HoverSlideButton
                  type="submit"
                  textOne="Queue Change Request"
                  textTwo="Send Maker!"
                />
              </div>
            </form>
          ) : (
            <>
              {activeTab === 'identity' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 glass-card p-5">
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Trading name(EN)
                      </span>
                      <p className="text-xs font-semibold text-[var(--text-primary)] mt-1">
                        {merchant.trading_name_en}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Trading name(KH)
                      </span>
                      <p className="text-xs font-semibold text-[var(--accent-cyan-ink)] mt-1">
                        {merchant.trading_name_kh}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Business category(EN)
                      </span>
                      <p className="text-xs font-semibold text-[var(--accent-lime-ink)] mt-1">
                        {merchant.business_category}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Number of outlets
                      </span>
                      <p className="text-xs font-mono tabular-nums font-semibold text-[var(--text-primary)] mt-1">
                        {merchant.outlets} Managed Outlets
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Register date
                      </span>
                      <p className="text-xs font-mono tabular-nums font-semibold text-[var(--text-primary)] mt-1">
                        {merchant.register_date}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Created By
                      </span>
                      <p className="text-xs font-medium text-[var(--text-secondary)] mt-1">
                        {merchant.created_by}
                      </p>
                    </div>
                  </div>

                  <div className="glass-card p-5 space-y-3">
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Address (EN)
                      </span>
                      <p className="text-xs font-medium text-[var(--text-secondary)] mt-1 flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-[var(--accent-pink-ink)] shrink-0 mt-0.5" />
                        <span>{merchant.address}</span>
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Address (KH)
                      </span>
                      <p className="text-xs font-medium text-[var(--accent-cyan-ink)] mt-1">
                        {merchant.address_kh}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Website / Portal URL
                      </span>
                      <div className="text-xs font-medium text-[var(--accent-cyan-ink)] mt-1 flex items-center gap-2">
                        <Globe className="w-3.5 h-3.5 shrink-0" />
                        {(() => {
                          const safeWebsiteUrl = sanitizeHttpUrl(merchant.website);
                          if (safeWebsiteUrl) {
                            return (
                              <a
                                href={safeWebsiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:underline break-all"
                              >
                                {merchant.website}
                              </a>
                            );
                          }
                          return (
                            <span className="text-[var(--text-faint)]">
                              {merchant.website && merchant.website !== 'N/A'
                                ? 'Blocked invalid URL'
                                : 'N/A'}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'banking' && (
                <div className="space-y-4">
                  <div className="glass-card p-5 space-y-3">
                    <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[var(--accent-lime-ink)]" />
                      <span>Core Settlement Accounts</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="glass-subcard p-3.5">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-semibold">
                          <span>USD Settlement Account</span>
                          <span className="text-[var(--accent-lime-ink)]">USD</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-sm font-mono tabular-nums font-bold text-[var(--text-primary)]">
                            {merchant.usd_account}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copyAccount('USD account', merchant.usd_account)
                            }
                            aria-label="Copy USD settlement account"
                            className="glass-capsule-btn text-[var(--text-muted)] hover:text-[var(--accent-cyan-ink)] p-2"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="glass-subcard p-3.5">
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-semibold">
                          <span>KHR Settlement Account</span>
                          <span className="text-[var(--accent-cyan-ink)]">KHR</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-sm font-mono tabular-nums font-bold text-[var(--text-primary)]">
                            {merchant.khr_account}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copyAccount('KHR account', merchant.khr_account)
                            }
                            aria-label="Copy KHR settlement account"
                            className="glass-capsule-btn text-[var(--text-muted)] hover:text-[var(--accent-cyan-ink)] p-2"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="glass-card p-5 grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        CIF Number
                      </span>
                      <p className="text-sm font-mono tabular-nums font-bold text-[var(--accent-cyan-ink)] mt-1">
                        {merchant.cif}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        New CIF Migration Status
                      </span>
                      <p className="text-xs font-medium text-[var(--text-secondary)] mt-1">
                        {merchant.new_cif}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-[var(--text-muted)] font-medium">
                        Portfolio Segment Tag
                      </span>
                      <p className="text-xs font-semibold text-[var(--accent-pink-ink)] mt-1">
                        {merchant.tag}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'contact' && (
                <div className="space-y-4">
                  <div className="glass-card p-5 space-y-3">
                    <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <User className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
                      <span>Primary Contact Official</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Full Name &amp; Title
                        </span>
                        <p className="text-xs font-semibold text-[var(--text-primary)] mt-1">
                          {merchant.contact_title} {merchant.contact_given_name}{' '}
                          {merchant.contact_family_name}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Position / Role
                        </span>
                        <p className="text-xs font-medium text-[var(--text-secondary)] mt-1">
                          {merchant.contact_position}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Phone (Contact)
                        </span>
                        <p className="text-xs font-mono tabular-nums font-medium text-[var(--accent-cyan-ink)] mt-1 flex items-center gap-1.5">
                          <Phone className="w-3 h-3" />
                          <span>{merchant.phone}</span>
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Email (Contact)
                        </span>
                        <p className="text-xs font-medium text-[var(--text-secondary)] mt-1 flex items-center gap-1.5">
                          <Mail className="w-3 h-3" />
                          <span>{merchant.email}</span>
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Company Phone
                        </span>
                        <p className="text-xs font-mono tabular-nums font-medium text-[var(--accent-lime-ink)] mt-1 flex items-center gap-1.5">
                          <Phone className="w-3 h-3" />
                          <span>{merchant.company_phone}</span>
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Company Email
                        </span>
                        <p className="text-xs font-medium text-[var(--text-secondary)] mt-1 flex items-center gap-1.5">
                          <Mail className="w-3 h-3" />
                          <span>{merchant.company_email}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="glass-card p-5 space-y-3">
                    <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-[var(--accent-amber-ink)]" />
                      <span>Acquisition Referral Metadata</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Referred By
                        </span>
                        <p className="text-xs font-medium text-[var(--text-secondary)] mt-1">
                          {merchant.refer_by}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Referral Campaign ID
                        </span>
                        <p className="text-xs font-mono text-[var(--text-secondary)] mt-1">
                          {merchant.referral_id}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          CIF of Referrer
                        </span>
                        <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)] mt-1">
                          {merchant.cif_referrer}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'features' && (
                <div className="space-y-4">
                  <div className="glass-card p-5 space-y-3">
                    <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-[var(--accent-lime-ink)]" />
                      <span>Terminal &amp; Feature Configuration</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="flex items-center justify-between p-3 glass-subcard">
                        <span className="text-xs text-[var(--text-secondary)]">
                          Allow Tipping Feature
                        </span>
                        <span
                          className={`glass-badge ${
                            merchant.allow_tip === 'Yes'
                              ? 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35'
                              : 'bg-white/10 text-[var(--text-muted)]'
                          }`}
                        >
                          <span className="glass-dot" aria-hidden="true" />
                          <span>{merchant.allow_tip}</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between p-3 glass-subcard">
                        <span className="text-xs text-[var(--text-secondary)]">
                          Enable Payment Remark
                        </span>
                        <span
                          className={`glass-badge ${
                            merchant.enable_remark === 'Yes'
                              ? 'bg-lime-500/15 text-[var(--accent-lime-ink)] border-lime-500/35'
                              : 'bg-white/10 text-[var(--text-muted)]'
                          }`}
                        >
                          <span className="glass-dot" aria-hidden="true" />
                          <span>{merchant.enable_remark}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="glass-card p-5 space-y-3">
                    <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-[var(--accent-pink-ink)]" />
                      <span>Compliance &amp; Dormancy Flags</span>
                    </h3>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Register by
                        </span>
                        <p className="text-xs font-medium text-[var(--text-secondary)] mt-1">
                          {merchant.register_by}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Registration Type
                        </span>
                        <p className="text-xs font-semibold text-[var(--accent-cyan-ink)] mt-1">
                          {merchant.register_type}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Dormancy Period
                        </span>
                        <p className="text-xs font-mono font-medium text-[var(--accent-amber-ink)] mt-1">
                          {merchant.dormancy_period}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Dormancy Live Date
                        </span>
                        <p className="text-xs font-mono text-[var(--text-muted)] mt-1">
                          {merchant.dormancy_date}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Status
                        </span>
                        <p className="text-xs font-semibold text-[var(--text-primary)] mt-1">
                          {merchant.status || merchant.gateway_status}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Terminate by / Date
                        </span>
                        <p className="text-xs font-mono text-[var(--text-muted)] mt-1">
                          {merchant.terminate_by} · {merchant.terminate_date}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[11px] text-[var(--text-muted)] font-medium">
                          Terminate Reason
                        </span>
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          {merchant.terminate_reason}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[var(--glass-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className="glass-capsule-btn px-4 py-2 text-[var(--text-secondary)] text-xs font-semibold whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? 'Close Editor' : 'Request Edit (Maker)'}</span>
            </button>

            {merchant.name_status === 'UNVERIFIED' && (
              <button
                type="button"
                onClick={handleVerifyKycRequest}
                className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Queue KYC Verify</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleFreezeRequest}
            className={`glass-capsule-btn px-4 py-2 text-xs font-semibold whitespace-nowrap ${
              merchant.gateway_status === 'Frozen'
                ? 'glass-capsule-btn-lime'
                : 'glass-capsule-btn-rose'
            }`}
          >
            {merchant.gateway_status === 'Frozen' ? (
              <>
                <Unlock className="w-3.5 h-3.5" />
                <span>Unfreeze Gateway</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>Freeze Gateway</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}
