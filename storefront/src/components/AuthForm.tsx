'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { apiFetch, useAuth, type AuthUser } from '@/lib/auth';
import { useFavorites } from '@/lib/favorites';
import { toAsciiDigits } from '@/lib/format';

type AuthResponse = { token: string; expires: string; user: AuthUser };
type Mode = 'login' | 'register' | 'otp';

export default function AuthForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const token = useAuth((s) => s.token);
  const setAuth = useAuth((s) => s.setAuth);
  const [mode, setMode] = useState<Mode>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // SMS OTP: step 1 asks for the mobile number, step 2 asks for the received code.
  const [otpStep, setOtpStep] = useState<'phone' | 'code'>('phone');
  const [otpPhone, setOtpPhone] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (token) router.replace('/account');
  }, [token, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  async function finish(res: AuthResponse) {
    setAuth(res.token, res.user);
    await useFavorites.getState().sync(); // merge guest favorites into the account
    router.replace('/account');
  }

  async function requestOtp(phone: string) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await apiFetch<{ sent: boolean }>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpPhone(phone);
      setOtpStep('code');
      setCooldown(60);
      setInfo(t('otpSent'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error'));
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    setInfo(null);

    if (mode === 'otp') {
      const phone = toAsciiDigits(otpStep === 'code' ? otpPhone : String(f.get('phone') ?? '')).trim();
      if (otpStep === 'phone') {
        await requestOtp(phone);
        return;
      }
      setBusy(true);
      try {
        const res = await apiFetch<AuthResponse>('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            phone,
            code: toAsciiDigits(String(f.get('code') ?? '')).trim(),
            fullName: String(f.get('fullName') ?? '').trim() || null,
          }),
        });
        await finish(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error'));
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await apiFetch<AuthResponse>('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({ login: toAsciiDigits(String(f.get('login') ?? '')).trim(), password: String(f.get('password') ?? '') }),
            })
          : await apiFetch<AuthResponse>('/api/auth/register', {
              method: 'POST',
              body: JSON.stringify({
                fullName: String(f.get('fullName') ?? ''),
                phone: toAsciiDigits(String(f.get('phone') ?? '')).trim(),
                password: String(f.get('password') ?? ''),
              }),
            });
      await finish(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error'));
    } finally {
      setBusy(false);
    }
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
    if (m === 'otp') setOtpStep('phone');
  }

  const tabs: { key: Mode; label: string }[] = [
    { key: 'login', label: t('login') },
    { key: 'register', label: t('register') },
    { key: 'otp', label: t('otpTab') },
  ];

  return (
    <div className="mx-auto max-w-sm">
      <div className="card space-y-4 p-6">
        <div className="grid grid-cols-3 rounded-lg bg-slate-100 p-1 text-xs sm:text-sm">
          {tabs.map((x) => (
            <button
              key={x.key}
              type="button"
              onClick={() => switchMode(x.key)}
              className={`rounded-md px-1 py-2 transition ${mode === x.key ? 'bg-white font-medium shadow' : 'text-slate-500'}`}
            >
              {x.label}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <label className="block space-y-1 text-sm">
                <span>{t('fullName')}</span>
                <input name="fullName" required className="input" autoComplete="name" />
              </label>
              <label className="block space-y-1 text-sm">
                <span>{t('phone')}</span>
                <input name="phone" required inputMode="tel" dir="ltr" className="input text-start" placeholder="09123456789" autoComplete="tel" />
              </label>
            </>
          )}

          {mode === 'login' && (
            <label className="block space-y-1 text-sm">
              <span>{t('loginName')}</span>
              <input name="login" required dir="ltr" className="input text-start" autoComplete="username" />
            </label>
          )}

          {mode === 'otp' && (
            <>
              {otpStep === 'code' ? (
                <div className="space-y-1 text-sm">
                  <span>{t('phone')}</span>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <span dir="ltr">{toAsciiDigits(otpPhone)}</span>
                    <button
                      type="button"
                      className="text-xs font-medium text-brand-700 hover:underline"
                      onClick={() => {
                        setOtpStep('phone');
                        setError(null);
                        setInfo(null);
                      }}
                    >
                      {t('otpChangePhone')}
                    </button>
                  </div>
                </div>
              ) : (
                <label className="block space-y-1 text-sm">
                  <span>{t('phone')}</span>
                  <input
                    name="phone"
                    required
                    inputMode="tel"
                    dir="ltr"
                    className="input text-start"
                    placeholder="09123456789"
                    autoComplete="tel"
                    defaultValue={otpPhone}
                  />
                </label>
              )}

              {otpStep === 'code' && (
                <>
                  <label className="block space-y-1 text-sm">
                    <span>{t('otpCode')}</span>
                    <input
                      name="code"
                      required
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={6}
                      pattern="[0-9۰-۹]{6}"
                      className="input text-center tracking-[0.4em]"
                      placeholder="------"
                      autoComplete="one-time-code"
                    />
                    <span className="block text-xs text-slate-400">{t('otpCodeHint')}</span>
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span>{t('otpFullName')}</span>
                    <input name="fullName" className="input" autoComplete="name" />
                  </label>
                </>
              )}
            </>
          )}

          {mode !== 'otp' && (
            <label className="block space-y-1 text-sm">
              <span>{t('password')}</span>
              <input
                name="password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : undefined}
                className="input"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              {mode === 'register' && <span className="text-xs text-slate-400">{t('passwordHint')}</span>}
            </label>
          )}

          {info && <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{info}</p>}
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          <button className="btn w-full" disabled={busy}>
            {busy
              ? t('wait')
              : mode === 'otp'
                ? otpStep === 'phone'
                  ? t('otpSend')
                  : t('otpVerify')
                : t(mode)}
          </button>

          {mode === 'otp' && otpStep === 'code' && (
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={() => void requestOtp(otpPhone)}
              className="btn-outline w-full text-sm disabled:opacity-50"
            >
              {cooldown > 0 ? t('otpResendWait', { seconds: cooldown }) : t('otpResend')}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
