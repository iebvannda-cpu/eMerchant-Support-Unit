import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { HoverSlideButton } from './HoverSlideButton';
import type { Merchant, RegisterType } from '../types/merchant';
import {
  validateNewMerchantInput,
  type NewMerchantInput,
  type ValidationErrors,
} from '../utils/merchantLogic';

interface OnboardMerchantModalProps {
  isOpen: boolean;
  existingMerchants: Merchant[];
  onClose: () => void;
  onCreateMerchant: (input: NewMerchantInput) => void;
}

const INITIAL_FORM: NewMerchantInput = {
  merchant_name_en: '',
  merchant_name_kh: '',
  trading_name_en: '',
  merchant_type: 'In-store',
  business_category: 'Food & Drink',
  outlets: 1,
  cif: '',
  usd_account: '',
  khr_account: 'N/A',
  register_type: 'MMP',
  phone: '',
  email: '',
  contact_given_name: '',
  contact_family_name: '',
  contact_position: 'Owner',
  address: '',
  website: 'N/A',
  allow_tip: 'No',
  enable_remark: 'Yes',
};

export function OnboardMerchantModal({
  isOpen,
  existingMerchants,
  onClose,
  onCreateMerchant,
}: OnboardMerchantModalProps) {
  const [form, setForm] = useState<NewMerchantInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<ValidationErrors>({});

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setErrors({});
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateNewMerchantInput(form, existingMerchants);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    onCreateMerchant(form);
    setForm(INITIAL_FORM);
    setErrors({});
    onClose();
  };

  const handleClose = () => {
    setErrors({});
    onClose();
  };

  const inputCls =
    'glass-input-pill w-full px-3.5 py-2 text-xs';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-sm"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboard-modal-title"
        className="relative z-10 w-full max-w-2xl glass-modal rounded-3xl flex flex-col max-h-[90vh] overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[var(--glass-border)] flex items-center justify-between">
          <div>
            <h2
              id="onboard-modal-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Onboard New Merchant
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Register a new acquiring profile into the master portfolio
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close onboarding modal"
            className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 overflow-y-auto p-6 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="onboard-name-en"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Merchant Name (EN) *
              </label>
              <input
                id="onboard-name-en"
                type="text"
                value={form.merchant_name_en}
                onChange={(e) =>
                  setForm({ ...form, merchant_name_en: e.target.value })
                }
                placeholder="e.g. BAYON TECH MART"
                className={inputCls}
              />
              {errors.merchant_name_en && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.merchant_name_en}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-name-kh"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Merchant Name (KH)
              </label>
              <input
                id="onboard-name-kh"
                type="text"
                value={form.merchant_name_kh}
                onChange={(e) =>
                  setForm({ ...form, merchant_name_kh: e.target.value })
                }
                placeholder="e.g. បាយ័ន តិច ម៉ាត"
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="onboard-trading-name"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Trading Name (EN) *
              </label>
              <input
                id="onboard-trading-name"
                type="text"
                value={form.trading_name_en}
                onChange={(e) =>
                  setForm({ ...form, trading_name_en: e.target.value })
                }
                placeholder="Legal operating trade name"
                className={inputCls}
              />
              {errors.trading_name_en && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.trading_name_en}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-category"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Business Category *
              </label>
              <select
                id="onboard-category"
                value={form.business_category}
                onChange={(e) =>
                  setForm({ ...form, business_category: e.target.value })
                }
                className={inputCls}
              >
                <option value="Food & Drink">Food &amp; Drink</option>
                <option value="Beauty & Wellness">Beauty &amp; Wellness</option>
                <option value="Retail & E-Commerce">Retail &amp; E-Commerce</option>
                <option value="Travel & Hospitality">Travel &amp; Hospitality</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="onboard-type"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Merchant Type
              </label>
              <select
                id="onboard-type"
                value={form.merchant_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    merchant_type: e.target.value as Merchant['merchant_type'],
                  })
                }
                className={inputCls}
              >
                <option value="In-store">In-store</option>
                <option value="Online">Online</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="onboard-channel"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Onboarding Channel
              </label>
              <select
                id="onboard-channel"
                value={form.register_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    register_type: e.target.value as RegisterType,
                  })
                }
                className={inputCls}
              >
                <option value="MMP">MMP</option>
                <option value="Onsite">Onsite</option>
                <option value="Landing Page">Landing Page</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="onboard-cif"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                CIF Number (6–10 digits) *
              </label>
              <input
                id="onboard-cif"
                type="text"
                value={form.cif}
                onChange={(e) => setForm({ ...form, cif: e.target.value })}
                placeholder="e.g. 6012345"
                className={`${inputCls} font-mono`}
              />
              {errors.cif && <p className="text-[var(--status-red-ink)] mt-1">{errors.cif}</p>}
            </div>

            <div>
              <label
                htmlFor="onboard-outlets"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Managed Outlets *
              </label>
              <input
                id="onboard-outlets"
                type="number"
                min={1}
                value={form.outlets}
                onChange={(e) =>
                  setForm({ ...form, outlets: Number(e.target.value) })
                }
                className={`${inputCls} font-mono tabular-nums`}
              />
              {errors.outlets && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.outlets}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-usd"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                USD Settlement Account *
              </label>
              <input
                id="onboard-usd"
                type="text"
                value={form.usd_account}
                onChange={(e) =>
                  setForm({ ...form, usd_account: e.target.value })
                }
                placeholder="e.g. 000 990 1122"
                className={`${inputCls} font-mono`}
              />
              {errors.usd_account && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.usd_account}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-khr"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                KHR Settlement Account
              </label>
              <input
                id="onboard-khr"
                type="text"
                value={form.khr_account}
                onChange={(e) =>
                  setForm({ ...form, khr_account: e.target.value })
                }
                placeholder="N/A or account number"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label
                htmlFor="onboard-contact-given"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Contact Given Name *
              </label>
              <input
                id="onboard-contact-given"
                type="text"
                value={form.contact_given_name}
                onChange={(e) =>
                  setForm({ ...form, contact_given_name: e.target.value })
                }
                placeholder="First name"
                className={inputCls}
              />
              {errors.contact_given_name && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.contact_given_name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-contact-family"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Contact Family Name *
              </label>
              <input
                id="onboard-contact-family"
                type="text"
                value={form.contact_family_name}
                onChange={(e) =>
                  setForm({ ...form, contact_family_name: e.target.value })
                }
                placeholder="Last name"
                className={inputCls}
              />
              {errors.contact_family_name && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.contact_family_name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-phone"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Phone Number *
              </label>
              <input
                id="onboard-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+855 12 345 678"
                className={`${inputCls} font-mono`}
              />
              {errors.phone && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.phone}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboard-email"
                className="block font-semibold text-[var(--text-secondary)] mb-1"
              >
                Official Email *
              </label>
              <input
                id="onboard-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ops@merchant.com"
                className={inputCls}
              />
              {errors.email && (
                <p className="text-[var(--status-red-ink)] mt-1">{errors.email}</p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="onboard-address"
              className="block font-semibold text-[var(--text-secondary)] mb-1"
            >
              Physical Registered Address
            </label>
            <input
              id="onboard-address"
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, Sangkat, Khan, Phnom Penh"
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--glass-border)]">
            <button
              type="button"
              onClick={handleClose}
              className="glass-capsule-btn px-4 py-2 text-[var(--text-secondary)] font-semibold"
            >
              Cancel
            </button>
            <HoverSlideButton
              type="submit"
              textOne="Create Merchant Profile"
              textTwo="Onboard!"
            />
          </div>
        </form>
      </div>
    </div>
  );
}
