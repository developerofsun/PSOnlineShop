import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Input, Space, Switch } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';

type ItemKey = 'home' | 'shop' | 'cart' | 'account' | 'search' | 'favorites';
type MenuItem = { key: ItemKey; enabled: boolean; labelFa: string; labelEn: string };
type MenuConfig = { support: boolean; items: MenuItem[] };

const META: Record<ItemKey, { title: string; defaultFa: string; defaultEn: string }> = {
  home: { title: 'خانه', defaultFa: 'خانه', defaultEn: 'Home' },
  shop: { title: 'دسته‌بندی‌ها / محصولات', defaultFa: 'دسته‌بندی‌ها', defaultEn: 'Categories' },
  cart: { title: 'سبد خرید', defaultFa: 'سبد خرید', defaultEn: 'Cart' },
  account: { title: 'حساب کاربری', defaultFa: 'حساب کاربری', defaultEn: 'Account' },
  search: { title: 'جستجو', defaultFa: 'جستجو', defaultEn: 'Search' },
  favorites: { title: 'علاقه‌مندی‌ها', defaultFa: 'علاقه‌مندی‌ها', defaultEn: 'Favorites' },
};

const DEFAULT_ITEMS: MenuItem[] = [
  { key: 'home', enabled: true, labelFa: '', labelEn: '' },
  { key: 'shop', enabled: true, labelFa: '', labelEn: '' },
  { key: 'cart', enabled: true, labelFa: '', labelEn: '' },
  { key: 'account', enabled: true, labelFa: '', labelEn: '' },
];

/** Reads the saved site.bottom_menu value and fills in missing entries, so older data stays valid. */
function parse(raw: string | null | undefined): MenuConfig {
  let support = true;
  let saved: MenuItem[] | null = null;
  try {
    const data = JSON.parse(raw || '') as Partial<MenuConfig>;
    if (data && typeof data === 'object') {
      support = data.support !== false;
      if (Array.isArray(data.items)) {
        saved = data.items
          .filter((x): x is MenuItem => !!x && typeof x.key === 'string' && (x.key as string) in META)
          .map((x) => ({
            key: x.key,
            enabled: x.enabled !== false,
            labelFa: typeof x.labelFa === 'string' ? x.labelFa : '',
            labelEn: typeof x.labelEn === 'string' ? x.labelEn : '',
          }));
      }
    }
  } catch {
    // no saved config yet: use the default menu
  }
  const list = saved ?? DEFAULT_ITEMS;
  const seen = new Set(list.map((x) => x.key));
  // Items the admin has never seen (a newly added tab) start hidden so the saved layout is not changed unexpectedly.
  const extra: MenuItem[] = (Object.keys(META) as ItemKey[])
    .filter((k) => !seen.has(k))
    .map((k) => ({ key: k, enabled: false, labelFa: '', labelEn: '' }));
  return { support, items: [...list, ...extra] };
}

export default function BottomMenuPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, string | null>>('/api/admin/settings') });
  const [cfg, setCfg] = useState<MenuConfig>({ support: true, items: DEFAULT_ITEMS });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setCfg(parse(data['site.bottom_menu']));
  }, [data]);

  const patch = (index: number, change: Partial<MenuItem>) =>
    setCfg((c) => ({ ...c, items: c.items.map((it, i) => (i === index ? { ...it, ...change } : it)) }));

  const move = (index: number, dir: -1 | 1) =>
    setCfg((c) => {
      const j = index + dir;
      if (j < 0 || j >= c.items.length) return c;
      const items = [...c.items];
      [items[index], items[j]] = [items[j], items[index]];
      return { ...c, items };
    });

  async function save() {
    if (!cfg.items.some((x) => x.enabled)) {
      message.error('حداقل یک گزینه برای منوی پایین فعال کنید.');
      return;
    }
    setSaving(true);
    try {
      await api.put('/api/admin/settings', { 'site.bottom_menu': JSON.stringify(cfg) });
      message.success('منوی پایین ذخیره شد');
      void qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  }

  const enabledCount = cfg.items.filter((x) => x.enabled).length;

  return (
    <>
      <div className="page-title">
        <h1>منوی پایین موبایل</h1>
      </div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16, maxWidth: 760 }}
        message="این نوار در پایین صفحه‌های موبایل نمایش داده می‌شود. می‌توانید گزینه‌ها را روشن یا خاموش کنید، ترتیب‌شان را عوض کنید و نام دلخواه فارسی و انگلیسی بگذارید. اگر نام خالی بماند، نام پیش‌فرض نمایش داده می‌شود."
      />
      <Card style={{ maxWidth: 760 }}>
        <div style={{ marginBottom: 16 }}>
          <Space>
            <Switch checked={cfg.support} onChange={(v) => setCfg((c) => ({ ...c, support: v }))} />
            <span>نمایش دکمه‌ی پشتیبانی کنار منو</span>
          </Space>
        </div>

        {cfg.items.map((it, i) => (
          <Card key={it.key} size="small" style={{ marginBottom: 10, opacity: it.enabled ? 1 : 0.65 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Switch checked={it.enabled} onChange={(v) => patch(i, { enabled: v })} checkedChildren="نمایش" unCheckedChildren="مخفی" />
              <strong style={{ minWidth: 150 }}>{META[it.key].title}</strong>
              <Input
                style={{ width: 180 }}
                placeholder={`نام فارسی (${META[it.key].defaultFa})`}
                value={it.labelFa}
                disabled={!it.enabled}
                maxLength={30}
                onChange={(e) => patch(i, { labelFa: e.target.value })}
              />
              <Input
                style={{ width: 180 }}
                dir="ltr"
                placeholder={`English (${META[it.key].defaultEn})`}
                value={it.labelEn}
                disabled={!it.enabled}
                maxLength={30}
                onChange={(e) => patch(i, { labelEn: e.target.value })}
              />
              <Button size="small" icon={<ArrowUpOutlined />} disabled={i === 0} onClick={() => move(i, -1)} title="بالا" />
              <Button size="small" icon={<ArrowDownOutlined />} disabled={i === cfg.items.length - 1} onClick={() => move(i, 1)} title="پایین" />
            </div>
          </Card>
        ))}

        {enabledCount > 5 && (
          <Alert type="warning" showIcon style={{ marginTop: 8 }} message="بیشتر از ۵ گزینه ممکن است روی گوشی‌های کوچک شلوغ شود." />
        )}

        <Button type="primary" onClick={() => void save()} loading={saving} style={{ marginTop: 16 }}>
          ذخیره منوی پایین
        </Button>
      </Card>
    </>
  );
}
