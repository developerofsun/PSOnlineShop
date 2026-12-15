// Plain module (no 'use client'): parsed on the server in the layout and used by the phone bottom menu.

export type BottomMenuKey = 'home' | 'shop' | 'cart' | 'account' | 'search' | 'favorites';

export type BottomMenuItem = {
  key: BottomMenuKey;
  labelFa?: string;
  labelEn?: string;
};

export type BottomMenuConfig = {
  /** Show the support (assistant) button beside the dock. */
  support: boolean;
  items: BottomMenuItem[];
};

const KEYS: BottomMenuKey[] = ['home', 'shop', 'cart', 'account', 'search', 'favorites'];

export const DEFAULT_BOTTOM_ITEMS: BottomMenuItem[] = [
  { key: 'home' },
  { key: 'shop' },
  { key: 'cart' },
  { key: 'account' },
];

/**
 * Reads the admin setting "site.bottom_menu" (JSON). Missing or broken data falls back to the standard menu,
 * so the storefront always has a usable bottom bar.
 */
export function parseBottomMenu(raw: string | null | undefined): BottomMenuConfig | null {
  if (!raw || !raw.trim()) return null;
  try {
    const data = JSON.parse(raw) as { support?: unknown; items?: unknown };
    if (!data || typeof data !== 'object') return null;
    const support = data.support !== false;
    const items: BottomMenuItem[] = [];
    if (Array.isArray(data.items)) {
      for (const it of data.items as Record<string, unknown>[]) {
        const key = typeof it?.key === 'string' ? (it.key as BottomMenuKey) : null;
        if (!key || !KEYS.includes(key) || it.enabled === false || items.some((x) => x.key === key)) continue;
        items.push({
          key,
          labelFa: typeof it.labelFa === 'string' ? it.labelFa.trim() : '',
          labelEn: typeof it.labelEn === 'string' ? it.labelEn.trim() : '',
        });
      }
    }
    return { support, items };
  } catch {
    return null;
  }
}
