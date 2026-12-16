'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AuthUser = {
  id: number;
  fullName: string;
  userName: string | null;
  phone: string | null;
  email: string | null;
  roles: string[];
  permissions: string[];
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  setAuth: (token: string, user: AuthUser) => void;
  setUser: (user: AuthUser) => void;
  logout: () => void;
};

/** Customer session. The token lives in localStorage (same trade-off as the admin app). */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
    }),
    { name: 'onshop-auth' },
  ),
);

/** Per-field validation messages from the API (for example checkout's { phone: "..." }). */
export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** Field name → message, so a form can mark the exact input that is wrong. */
    public fields: FieldErrors = {},
  ) {
    super(message);
  }
}

/** Readable messages for HTTP statuses in the customer's language; never a bare status code. */
const STATUS_MESSAGES: Record<number, { fa: string; en: string }> = {
  400: { fa: 'اطلاعات ارسال‌شده نامعتبر است. لطفاً ورودی‌ها را بررسی کنید.', en: 'Some details are not valid. Please check them.' },
  401: { fa: 'برای ادامه باید دوباره وارد حساب کاربری شوید.', en: 'Please sign in again to continue.' },
  403: { fa: 'شما اجازه‌ی انجام این کار را ندارید.', en: 'You are not allowed to do this.' },
  404: { fa: 'موردی که دنبال آن بودید پیدا نشد.', en: 'The item you were looking for was not found.' },
  405: { fa: 'این عملیات پشتیبانی نمی‌شود.', en: 'This action is not supported.' },
  408: { fa: 'زمان درخواست به پایان رسید. لطفاً دوباره تلاش کنید.', en: 'The request timed out. Please try again.' },
  409: { fa: 'این عملیات با وضعیت فعلی سازگار نیست.', en: 'This action is not possible right now.' },
  413: { fa: 'حجم اطلاعات ارسال‌شده بیش از حد مجاز است.', en: 'The uploaded data is too large.' },
  415: { fa: 'فرمت فایل یا اطلاعات ارسالی پشتیبانی نمی‌شود.', en: 'This file or data format is not supported.' },
  422: { fa: 'اطلاعات ارسال‌شده نامعتبر است.', en: 'Some details are not valid.' },
  423: { fa: 'حساب کاربری موقتاً قفل شده است. لطفاً کمی بعد دوباره تلاش کنید.', en: 'Your account is locked for a while. Please try again later.' },
  429: { fa: 'درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید.', en: 'Too many requests. Please try again a little later.' },
};

function friendlyStatus(status: number, en: boolean): string {
  if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status][en ? 'en' : 'fa'];
  if (status >= 500)
    return en
      ? 'The server had a problem. Please try again a little later.'
      : 'خطای داخلی سرور. لطفاً کمی بعد دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.';
  return en ? 'The request was not completed. Please try again.' : 'درخواست انجام نشد. لطفاً دوباره تلاش کنید.';
}

/** Client-side call to the API through the same-origin /backend proxy, with the customer's token if logged in. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = useAuth.getState().token;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const en = typeof document !== 'undefined' && document.documentElement.lang.toLowerCase().startsWith('en');

  let res: Response;
  try {
    res = await fetch(`/backend${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      en
        ? 'Could not reach the server. Check your internet connection and try again.'
        : 'ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
      0,
    );
  }
  if (res.status === 401 && token) {
    useAuth.getState().logout();
    throw new ApiError(friendlyStatus(401, en), 401);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    // {error} from our endpoints, or ASP.NET's {title, errors}; never a bare "Error 400".
    const errors = (data.errors ?? {}) as Record<string, unknown>;
    const fields: FieldErrors = {};
    for (const [name, value] of Object.entries(errors)) {
      const text = Array.isArray(value)
        ? value.find((v): v is string => typeof v === 'string' && v.length > 0)
        : typeof value === 'string' && value
          ? value
          : undefined;
      if (text) fields[name] = text;
    }
    throw new ApiError(
      data.error ?? Object.values(fields)[0] ?? friendlyStatus(res.status, en),
      res.status,
      fields,
    );
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
