'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ApiError, apiFetch, useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { formatNumber, toAsciiDigits } from '@/lib/format';
import { useLocation } from '@/lib/location';
import type { Address } from '@/lib/types';
import { useUi } from '@/lib/ui';
import { PinIcon } from './icons';
import { useMapSettings } from './MapSettings';

export const LAST_PHONE_KEY = 'onshop-last-phone';

type Prefill = { fullName: string; phone: string; province: string; city: string; address: string; postalCode: string };
const EMPTY: Prefill = { fullName: '', phone: '', province: '', city: '', address: '', postalCode: '' };

/** The inputs the API validates; its messages are keyed by these names. */
const FIELDS = ['fullName', 'phone', 'province', 'city', 'address', 'postalCode'] as const;
type Field = (typeof FIELDS)[number];

type GatewayOption = { key: string; requiresPayment: boolean };

const phoneDigits = (s: string) => toAsciiDigits(s).replace(/[\s-]/g, '').trim();
const postalDigits = (s: string) => toAsciiDigits(s).replace(/\s/g, '').trim();

export default function CheckoutForm() {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const ta = useTranslations('account');
  const locale = useLocale();
  const items = useCart((s) => s.items);
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const [mounted, setMounted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field | 'location', string>>>({});
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [prefill, setPrefill] = useState<Prefill>(EMPTY);
  const [formKey, setFormKey] = useState(0);
  const [gateways, setGateways] = useState<GatewayOption[]>([]);
  const [gateway, setGateway] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const map = useMapSettings();
  const loc = useLocation();
  const setLocationOpen = useUi((s) => s.setLocationOpen);
  useEffect(() => setMounted(true), []);

  // Gateways the admin lets the customer pick from (empty while only one is in use).
  useEffect(() => {
    let alive = true;
    apiFetch<GatewayOption[]>('/api/payments/gateways')
      .then((list) => {
        if (!alive) return;
        setGateways(list ?? []);
        setGateway(list?.[0]?.key ?? '');
      })
      .catch(() => {
        /* the picker simply stays hidden; the server uses the configured gateway */
      });
    return () => {
      alive = false;
    };
  }, []);

  // A new customer with no saved address: use the delivery point/address picked on the map.
  useEffect(() => {
    if (!mounted || !token || !loc.label) return;
    setPrefill((p) => (p.address ? p : { ...p, address: loc.label }));
    setFormKey((k) => k + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, token]);

  // When the customer picks a new point on the map, update the address box if they did not change it.
  const lastLocLabel = useRef('');
  useEffect(() => {
    if (!mounted || !loc.label) return;
    const el = formRef.current?.elements.namedItem('address');
    if (el instanceof HTMLTextAreaElement && (!el.value.trim() || el.value === lastLocLabel.current)) {
      el.value = loc.label;
      clearField('address');
    }
    lastLocLabel.current = loc.label;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, loc.lat, loc.lng, loc.label]);

  // Logged-in customers: load saved addresses and prefill the default one.
  useEffect(() => {
    if (!mounted || !token) return;
    apiFetch<Address[]>('/api/me/addresses')
      .then((list) => {
        setAddresses(list);
        const def = list.find((a) => a.isDefault) ?? list[0];
        if (def) applyAddress(def);
        else if (user) {
          // Keep the address text already written from the chosen map point (if any).
          const picked = useLocation.getState();
          setPrefill({ ...EMPTY, fullName: user.fullName, phone: user.phone ?? '', address: picked.label });
          setFormKey((k) => k + 1);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, token]);

  function applyAddress(a: Address) {
    setPrefill({ fullName: a.fullName, phone: a.phone, province: a.province, city: a.city, address: a.line, postalCode: a.postalCode });
    if (a.lat != null && a.lng != null) loc.set(a.lat, a.lng, a.line); // the saved address carries its map point
    setFieldErrors({});
    setFormKey((k) => k + 1); // remount inputs so defaultValue is applied
  }

  function clearField(name: Field) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  /** Put the cursor on the first input that has a problem, so the message is not off-screen. */
  function focusFirst(errors: Partial<Record<Field | 'location', string>>) {
    const first = FIELDS.find((f) => errors[f]);
    if (!first) return;
    const el = formRef.current?.elements.namedItem(first);
    if (el instanceof HTMLElement) el.focus();
  }

  if (!mounted) return <p className="text-slate-500">{tc('loading')}</p>;
  if (!token) {
    return (
      <div className="card mx-auto max-w-md space-y-3 p-6 text-center">
        <p className="font-medium">{t('loginRequired')}</p>
        <p className="text-sm text-slate-500">{t('loginRequiredHint')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/account/login?next=/checkout" className="btn">
            {ta('login')}
          </Link>
          <Link href="/cart" className="btn-outline">
            {tc('cart')}
          </Link>
        </div>
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <Link href="/products" className="btn">
        {tc('products')}
      </Link>
    );
  }

  const subtotal = items.reduce((n, i) => n + i.price * i.qty, 0);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const fullName = String(f.get('fullName') ?? '').trim();
    const phone = phoneDigits(String(f.get('phone') ?? ''));
    const province = String(f.get('province') ?? '').trim();
    const city = String(f.get('city') ?? '').trim();
    const address = String(f.get('address') ?? '').trim();
    const postalCode = postalDigits(String(f.get('postalCode') ?? ''));

    // Checked here as well as on the server, so the exact input is marked without a round trip.
    const problems: Partial<Record<Field, string>> = {};
    if (!fullName) problems.fullName = t('errors.fullName');
    if (!/^09\d{9}$/.test(phone)) problems.phone = t('errors.phone');
    if (!province) problems.province = t('errors.province');
    if (!city) problems.city = t('errors.city');
    if (!address) problems.address = t('errors.address');
    if (!/^\d{10}$/.test(postalCode))
      problems.postalCode =
        postalCode.length === 0
          ? t('errors.postalCodeRequired')
          : postalCode.length === 10
            ? t('errors.postalCodeDigits')
            : t('errors.postalCodeLength', { count: formatNumber(postalCode.length, locale) });
    if (Object.keys(problems).length > 0) {
      setFieldErrors(problems);
      focusFirst(problems);
      return;
    }

    setFieldErrors({});
    setBusy(true);
    try {
      // apiFetch adds the customer's token, so the order shows up in their account.
      const data = await apiFetch<{ orderNumber: string; redirectUrl: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          locale,
          gateway: gateway || null,
          items: items.map((i) => ({ productId: i.productId, quantity: i.qty })),
          customer: {
            fullName,
            phone,
            province,
            city,
            address,
            postalCode,
            note: String(f.get('note') ?? '') || null,
            // The selected delivery point is always stored on the order (null only if never picked).
            lat: loc.lat,
            lng: loc.lng,
          },
        }),
      });
      try {
        sessionStorage.setItem(LAST_PHONE_KEY, phone);
      } catch {
        /* storage may be blocked; the order page then asks for the phone */
      }
      window.location.href = data.redirectUrl; // go to the payment gateway
    } catch (err) {
      // Field messages go under their own input; anything else (stock, gateway down...) stays here.
      if (err instanceof ApiError) {
        const known = FIELDS.filter((name) => err.fields[name]);
        const mapped: Partial<Record<Field | 'location', string>> = {};
        for (const name of known) mapped[name] = err.fields[name];
        if (err.fields.location) mapped.location = err.fields.location;
        if (known.length > 0 || mapped.location) setFieldErrors(mapped);
        if (known.length === 0 && !mapped.location) setError(err.message);
        focusFirst(mapped);
      } else {
        setError(err instanceof Error ? err.message : t('error'));
      }
    } finally {
      setBusy(false);
    }
  }

  const invalid = (name: Field | 'location') => (fieldErrors[name] ? true : undefined);
  const inputClass = (name: Field | 'location') => `input${fieldErrors[name] ? ' input-invalid' : ''}`;
  const FieldError = ({ name }: { name: Field | 'location' }) =>
    fieldErrors[name] ? (
      <span id={`err-${name}`} className="field-error" role="alert">
        {fieldErrors[name]}
      </span>
    ) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <form ref={formRef} key={formKey} noValidate onSubmit={onSubmit} className="card space-y-4 p-4 sm:p-5">
        {map.enabled && (
          <div
            className={`rounded-lg border p-3 text-sm ${loc.lat != null ? 'border-brand-500 bg-brand-50' : 'border-accent-500 bg-accent-50'}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <PinIcon className="h-5 w-5 shrink-0" />
                {loc.lat != null ? t('locationSet') : t('locationMissing')}
              </span>
              <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => setLocationOpen(true)}>
                {loc.lat != null ? t('changeLocation') : t('pickLocation')}
              </button>
            </div>
            <FieldError name="location" />
          </div>
        )}
        {addresses.length > 0 && (
          <label className="block space-y-1 text-sm">
            <span>{ta('savedAddresses')}</span>
            <select
              className="input"
              defaultValue={(addresses.find((a) => a.isDefault) ?? addresses[0]).id}
              onChange={(e) => {
                const a = addresses.find((x) => x.id === Number(e.target.value));
                if (a) applyAddress(a);
              }}
            >
              {addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} — {a.city}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>{t('fullName')}</span>
            <input
              name="fullName"
              required
              defaultValue={prefill.fullName}
              className={inputClass('fullName')}
              autoComplete="name"
              aria-invalid={invalid('fullName')}
              aria-describedby={fieldErrors.fullName ? 'err-fullName' : undefined}
              onInput={() => clearField('fullName')}
            />
            <FieldError name="fullName" />
          </label>
          <label className="space-y-1 text-sm">
            <span>{t('phone')}</span>
            <input
              name="phone"
              required
              inputMode="tel"
              dir="ltr"
              defaultValue={prefill.phone}
              className={`${inputClass('phone')} text-start`}
              placeholder="09123456789"
              autoComplete="tel"
              aria-invalid={invalid('phone')}
              aria-describedby={fieldErrors.phone ? 'err-phone' : undefined}
              onInput={() => clearField('phone')}
            />
            <FieldError name="phone" />
          </label>
          <label className="space-y-1 text-sm">
            <span>{t('province')}</span>
            <input
              name="province"
              required
              defaultValue={prefill.province}
              className={inputClass('province')}
              autoComplete="address-level1"
              aria-invalid={invalid('province')}
              aria-describedby={fieldErrors.province ? 'err-province' : undefined}
              onInput={() => clearField('province')}
            />
            <FieldError name="province" />
          </label>
          <label className="space-y-1 text-sm">
            <span>{t('city')}</span>
            <input
              name="city"
              required
              defaultValue={prefill.city}
              className={inputClass('city')}
              autoComplete="address-level2"
              aria-invalid={invalid('city')}
              aria-describedby={fieldErrors.city ? 'err-city' : undefined}
              onInput={() => clearField('city')}
            />
            <FieldError name="city" />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span>{t('address')}</span>
          <textarea
            name="address"
            required
            rows={3}
            defaultValue={prefill.address}
            className={inputClass('address')}
            autoComplete="street-address"
            aria-invalid={invalid('address')}
            aria-describedby={fieldErrors.address ? 'err-address' : undefined}
            onInput={() => clearField('address')}
          />
          <FieldError name="address" />
        </label>
        <label className="block space-y-1 text-sm sm:w-1/2">
          <span>{t('postalCode')}</span>
          <input
            name="postalCode"
            required
            inputMode="numeric"
            dir="ltr"
            maxLength={10}
            defaultValue={prefill.postalCode}
            className={`${inputClass('postalCode')} text-start`}
            placeholder="1234567890"
            autoComplete="postal-code"
            aria-invalid={invalid('postalCode')}
            aria-describedby={fieldErrors.postalCode ? 'err-postalCode' : undefined}
            onInput={() => clearField('postalCode')}
          />
          <FieldError name="postalCode" />
        </label>
        <label className="block space-y-1 text-sm">
          <span>{t('note')}</span>
          <textarea name="note" rows={2} className="input" />
        </label>

        {gateways.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold text-slate-800">{t('gateway')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {gateways.map((g) => (
                <label
                  key={g.key}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm transition-colors ${
                    gateway === g.key ? 'border-brand-600 bg-brand-50' : 'border-slate-300 hover:border-brand-500'
                  }`}
                >
                  <input
                    type="radio"
                    name="gateway"
                    value={g.key}
                    checked={gateway === g.key}
                    onChange={() => setGateway(g.key)}
                    className="accent-brand-600"
                  />
                  <span>{t(`gateways.${g.key}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {gateways.length === 1 && (
          <p className="text-xs text-slate-500">{t('gatewayNote', { name: t(`gateways.${gateways[0].key}`) })}</p>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn w-full sm:w-auto" disabled={busy}>
          {busy ? t('paying') : t('pay')}
        </button>
      </form>

      <aside className="card h-fit space-y-3 p-4 text-sm">
        <h2 className="font-bold">{t('summary')}</h2>
        <ul className="space-y-1">
          {items.map((i) => (
            <li key={i.productId} className="flex justify-between gap-2">
              <span className="line-clamp-1">
                {i.name} × {formatNumber(i.qty, locale)}
              </span>
              <span>{formatNumber(i.price * i.qty, locale)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
          <span>{tc('cart')}</span>
          <span>
            {formatNumber(subtotal, locale)} {tc('currency')}
          </span>
        </div>

      </aside>
    </div>
  );
}
