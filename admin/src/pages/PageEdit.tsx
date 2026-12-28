import { ArrowDownOutlined, ArrowUpOutlined, CaretDownOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space, Switch } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import BackButton from '../components/BackButton';
import ColorField from '../components/ColorField';
import ImageUpload from '../components/ImageUpload';
import LangTabs from '../components/LangTabs';
import { api } from '../lib/api';
import { LANGS, type BannerRow, type BlockForm, type CategoryItem, type L10n, type PageDetail, type SliderRow, type TextRow } from '../lib/types';

type PageForm = {
  isPublished: boolean;
  isHome: boolean;
  tr: Record<string, { title?: string; slug?: string; seoTitle?: string; seoDescription?: string }>;
};

const BLOCK_TYPES = [
  { value: 'slider', label: 'اسلایدر' },
  { value: 'banner', label: 'بنر ثابت' },
  { value: 'text', label: 'متن ثابت' },
  { value: 'products', label: 'محصولات (بر اساس دسته)' },
  { value: 'categories', label: 'فهرست دسته‌بندی‌ها' },
];
const typeLabel = (t: string) => BLOCK_TYPES.find((b) => b.value === t)?.label ?? t;

/** A block in the editor: the saved shape plus a local key so open/closed state survives reordering. */
type EditBlock = BlockForm & { _key: string };
const newBlockKey = () => `b-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Blocks that render a slider/banner/text item need one picked; without it the block is saved but shown nowhere. */
const TARGET_KEY: Record<string, string> = { slider: 'sliderId', banner: 'bannerId', text: 'textId' };
const missingTarget = (b: BlockForm) => {
  const key = TARGET_KEY[b.type];
  return !!key && !b.config[key];
};

/** Where a block is shown; the storefront hides it with CSS, so both versions stay server-rendered. */
const DEVICES = [
  { value: 'all', label: 'همه دستگاه‌ها' },
  { value: 'desktop', label: 'فقط کامپیوتر' },
  { value: 'mobile', label: 'فقط موبایل' },
];

/** Background panel behind a block; presets are painted by the storefront, "custom" is a gradient the admin builds. */
const BACKGROUNDS = [
  { value: '', label: 'بدون پس‌زمینه' },
  { value: 'mint', label: 'گرادیان سبز روشن' },
  { value: 'green', label: 'گرادیان سبز' },
  { value: 'sand', label: 'گرادیان کرم' },
  { value: 'dark', label: 'گرادیان تیره' },
  { value: 'custom', label: 'گرادیان دلخواه (انتخاب رنگ)' },
  { value: 'image', label: 'تصویر' },
];

const GRADIENT_DEFAULT = { backgroundFrom: '#e8f5e9', backgroundTo: '#b7e4c7', backgroundAngle: 135 };

const SORTS = [
  { value: 'newest', label: 'جدیدترین' },
  { value: 'popular', label: 'پرفروش‌ترین' },
  { value: 'discount', label: 'بیشترین تخفیف' },
  { value: 'price_asc', label: 'ارزان‌ترین' },
  { value: 'price_desc', label: 'گران‌ترین' },
];

/** Time-of-day choices for the daily deals countdown, so nobody has to deal with calendar dates. */
const TIMER_PRESETS = [
  { label: '۲۳:۵۹', value: '23:59' },
  { label: '۱۸:۰۰', value: '18:00' },
];

export default function PageEditPage() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [form] = Form.useForm<PageForm>();
  const [blocks, setBlocks] = useState<EditBlock[]>([]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [newType, setNewType] = useState<string>('slider');
  const [saving, setSaving] = useState(false);

  // Blocks are copied into local state while editing; a background refetch must not overwrite unsaved edits.
  const loadedFor = useRef<string | null>(null);
  const { data: page, isLoading } = useQuery({
    queryKey: ['page', id],
    queryFn: () => api.get<PageDetail>(`/api/admin/pages/${id}`),
    enabled: !isNew,
    refetchOnWindowFocus: false,
  });
  const { data: sliders } = useQuery({ queryKey: ['sliders'], queryFn: () => api.get<SliderRow[]>('/api/admin/sliders') });
  const { data: banners } = useQuery({ queryKey: ['banners'], queryFn: () => api.get<BannerRow[]>('/api/admin/banners') });
  const { data: texts } = useQuery({ queryKey: ['texts'], queryFn: () => api.get<TextRow[]>('/api/admin/texts') });
  const { data: categories } = useQuery({ queryKey: ['categories'], queryFn: () => api.get<CategoryItem[]>('/api/admin/categories') });

  useEffect(() => {
    if (!page) return;
    // Fill the form once per page; later refetches (for example after saving) keep the current local blocks.
    const key = String(page.id);
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    const tr: PageForm['tr'] = {};
    for (const t of page.translations) tr[t.lang] = { title: t.title, slug: t.slug ?? '', seoTitle: t.seoTitle ?? '', seoDescription: t.seoDescription ?? '' };
    form.setFieldsValue({ isPublished: page.isPublished, isHome: page.isHome, tr });
    setBlocks(page.blocks.map((b) => ({ ...b, _key: newBlockKey() })));
    setOpen({});
  }, [page, form]);

  const patchBlock = (i: number, patch: Partial<BlockForm>) => setBlocks((bs) => bs.map((b, idx) => (idx === i ? { ...b, ...patch } : b)));
  const patchConfig = (i: number, patch: Record<string, unknown>) =>
    setBlocks((bs) => bs.map((b, idx) => (idx === i ? { ...b, config: { ...b.config, ...patch } } : b)));
  const move = (i: number, d: -1 | 1) =>
    setBlocks((bs) => {
      const j = i + d;
      if (j < 0 || j >= bs.length) return bs;
      const copy = [...bs];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  async function onFinish(v: PageForm) {
    setSaving(true);
    try {
      const body = {
        isPublished: v.isPublished ?? true,
        isHome: v.isHome ?? false,
        translations: LANGS.map((l) => ({ lang: l.code, title: v.tr?.[l.code]?.title ?? '', slug: v.tr?.[l.code]?.slug || null, seoTitle: v.tr?.[l.code]?.seoTitle || null, seoDescription: v.tr?.[l.code]?.seoDescription || null })).filter(
          (t) => t.title.trim(),
        ),
        blocks: blocks.map((b) => ({ type: b.type, isActive: b.isActive, config: b.config ?? {} })),
      };
      if (isNew) {
        const created = await api.post<PageDetail>('/api/admin/pages', body);
        message.success('صفحه ایجاد شد');
        nav(`/pages/${created.id}`, { replace: true });
      } else {
        await api.put(`/api/admin/pages/${id}`, body);
        message.success('ذخیره شد');
      }
      void qc.invalidateQueries({ queryKey: ['pages'] });
      void qc.invalidateQueries({ queryKey: ['page', id] });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  }

  /** Picking "custom" keeps the colours already chosen for the block, and fills in the defaults the first time. */
  function chooseBackground(i: number, b: BlockForm, value: string) {
    if (value === 'image') {
      patchConfig(i, { background: 'image', backgroundImage: (b.config.backgroundImage as string | undefined) ?? '' });
      return;
    }
    patchConfig(
      i,
      value === 'custom'
        ? {
            background: 'custom',
            backgroundFrom: (b.config.backgroundFrom as string | undefined) ?? GRADIENT_DEFAULT.backgroundFrom,
            backgroundTo: (b.config.backgroundTo as string | undefined) ?? GRADIENT_DEFAULT.backgroundTo,
            backgroundAngle: (b.config.backgroundAngle as number | undefined) ?? GRADIENT_DEFAULT.backgroundAngle,
          }
        : { background: value || null },
    );
  }

  /** Two colour stops + angle, so any gradient can be built without writing CSS. */
  function renderGradient(b: BlockForm, i: number) {
    const from = (b.config.backgroundFrom as string | undefined) ?? GRADIENT_DEFAULT.backgroundFrom;
    const to = (b.config.backgroundTo as string | undefined) ?? GRADIENT_DEFAULT.backgroundTo;
    const angle = (b.config.backgroundAngle as number | undefined) ?? GRADIENT_DEFAULT.backgroundAngle;
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <label style={{ fontSize: 12, color: '#666', display: 'flex', alignItems: 'center', gap: 6 }}>
          رنگ اول
          <input
            type="color"
            value={from}
            onChange={(e) => patchConfig(i, { backgroundFrom: e.target.value })}
            style={{ width: 34, height: 26, padding: 0, border: '1px solid #d9d9d9', borderRadius: 6, background: 'none', cursor: 'pointer' }}
          />
        </label>
        <label style={{ fontSize: 12, color: '#666', display: 'flex', alignItems: 'center', gap: 6 }}>
          رنگ دوم
          <input
            type="color"
            value={to}
            onChange={(e) => patchConfig(i, { backgroundTo: e.target.value })}
            style={{ width: 34, height: 26, padding: 0, border: '1px solid #d9d9d9', borderRadius: 6, background: 'none', cursor: 'pointer' }}
          />
        </label>
        <label style={{ fontSize: 12, color: '#666', display: 'flex', alignItems: 'center', gap: 6 }}>
          زاویه
          <InputNumber
            size="small"
            min={0}
            max={360}
            style={{ width: 84 }}
            value={angle}
            onChange={(v) => patchConfig(i, { backgroundAngle: v ?? GRADIENT_DEFAULT.backgroundAngle })}
          />
        </label>
        <span
          title="پیش‌نمایش گرادیان"
          style={{ flex: 1, minWidth: 80, height: 26, borderRadius: 8, border: '1px solid #e5e7eb', background: `linear-gradient(${angle}deg, ${from}, ${to})` }}
        />
        <Button size="small" onClick={() => patchConfig(i, GRADIENT_DEFAULT)}>
          رنگ‌های پیش‌فرض
        </Button>
      </div>
    );
  }

  const titleOf = (cfg: Record<string, unknown>, lang: string) => ((cfg.title as L10n | undefined) ?? {})[lang] ?? '';
  const setTitle = (i: number, cfg: Record<string, unknown>, lang: string, value: string) =>
    patchConfig(i, { title: { ...((cfg.title as L10n | undefined) ?? {}), [lang]: value } });
  const textOf = (cfg: Record<string, unknown>, key: string, lang: string) => ((cfg[key] as L10n | undefined) ?? {})[lang] ?? '';
  const setText = (i: number, cfg: Record<string, unknown>, key: string, lang: string, value: string) =>
    patchConfig(i, { [key]: { ...((cfg[key] as L10n | undefined) ?? {}), [lang]: value } });

  const toggleOpen = (key: string) => setOpen((o) => ({ ...o, [key]: !o[key] }));

  /** One line shown next to the block title while it is closed: its heading or its picked item. */
  const summaryOf = (b: BlockForm) => {
    const title = titleOf(b.config, 'fa');
    if (title) return title;
    if (b.type === 'slider') return (sliders ?? []).find((s) => s.id === b.config.sliderId)?.name ?? '';
    if (b.type === 'banner') return (banners ?? []).find((x) => x.id === b.config.bannerId)?.name ?? '';
    if (b.type === 'text') return (texts ?? []).find((x) => x.id === b.config.textId)?.name ?? '';
    return '';
  };

  function renderConfig(b: BlockForm, i: number) {
    const cfg = b.config;
    const select = (key: string, options: { value: number; label: string }[], placeholder: string) => (
      <Select
        style={{ width: '100%' }}
        placeholder={placeholder}
        value={(cfg[key] as number | undefined) ?? undefined}
        options={options}
        onChange={(v) => patchConfig(i, { [key]: v })}
        showSearch
        optionFilterProp="label"
      />
    );
    const titles = (
      <Row gutter={8}>
        {LANGS.map((l) => (
          <Col key={l.code} xs={24} md={12}>
            <Input
              dir={l.code === 'fa' ? 'rtl' : 'ltr'}
              placeholder={`عنوان بخش (${l.label})`}
              value={titleOf(cfg, l.code)}
              onChange={(e) => setTitle(i, cfg, l.code, e.target.value)}
            />
          </Col>
        ))}
      </Row>
    );

    switch (b.type) {
      case 'slider':
        return select('sliderId', (sliders ?? []).map((s) => ({ value: s.id, label: s.name })), 'اسلایدر را انتخاب کنید');
      case 'banner':
        return select('bannerId', (banners ?? []).map((x) => ({ value: x.id, label: x.name })), 'بنر را انتخاب کنید');
      case 'text':
        return select('textId', (texts ?? []).map((x) => ({ value: x.id, label: `${x.name} (${x.key})` })), 'متن را انتخاب کنید');
      case 'categories': {
        const size = (key: string, label: string, min: number, max: number, hint: string) => (
          <Col xs={12} md={6} key={key}>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 2 }}>{label}</div>
            <InputNumber
              min={min}
              max={max}
              style={{ width: '100%' }}
              addonAfter="px"
              placeholder={hint}
              value={(cfg[key] as number | undefined) ?? undefined}
              onChange={(v) => patchConfig(i, { [key]: v ?? null })}
            />
          </Col>
        );
        return (
          <Space direction="vertical" style={{ width: '100%' }}>
            {titles}
            <div style={{ fontSize: 12, color: '#999' }}>اندازه‌ی مربع‌ها، فاصله‌ی دسته‌بندی‌ها و گردی گوشه‌ها (خالی = پیش‌فرض)</div>
            <Row gutter={[8, 8]}>
              {size('tileWidth', 'عرض کارت (کامپیوتر)', 48, 240, '۱۰۴')}
              {size('tileWidthMobile', 'عرض کارت (موبایل)', 48, 200, '۸۸')}
              {size('imageSize', 'اندازه تصویر (کامپیوتر)', 0, 240, '۰ = تمام کارت')}
              {size('imageSizeMobile', 'اندازه تصویر (موبایل)', 0, 200, '۰ = تمام کارت')}
              {size('cardPadding', 'فاصله داخلی کارت', 0, 32, '۸')}
              {size('radius', 'گردی گوشه‌ها', 0, 64, '۱۲')}
              {size('gap', 'فاصله بین دسته‌ها', 0, 40, '۸')}
            </Row>
          </Space>
        );
      }
      case 'products':
        return (
          <Space direction="vertical" style={{ width: '100%' }}>
            {titles}
            <Row gutter={8}>
              <Col xs={24} md={12}>
                <Select
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="همه دسته‌ها"
                  value={(cfg.categoryId as number | undefined) ?? undefined}
                  options={(categories ?? []).map((c) => ({ value: c.id, label: c.name ?? `#${c.id}` }))}
                  onChange={(v) => patchConfig(i, { categoryId: v ?? null })}
                />
              </Col>
              <Col xs={12} md={7}>
                <Select style={{ width: '100%' }} value={(cfg.sort as string | undefined) ?? 'newest'} options={SORTS} onChange={(v) => patchConfig(i, { sort: v })} />
              </Col>
              <Col xs={12} md={5}>
                <InputNumber min={1} max={24} style={{ width: '100%' }} value={(cfg.limit as number | undefined) ?? 8} onChange={(v) => patchConfig(i, { limit: v ?? 8 })} addonAfter="عدد" />
              </Col>
            </Row>
            <div style={{ padding: '10px 12px', border: '1px dashed #d9d9d9', borderRadius: 8, background: '#fafafa' }}>
              <Space wrap size={8}>
                <span style={{ fontSize: 13 }}>تایمر روزانه تا ساعت:</span>
                <Input
                  type="time"
                  style={{ width: 110 }}
                  value={(cfg.dealDailyAt as string | undefined) ?? ''}
                  onChange={(e) => patchConfig(i, { dealDailyAt: e.target.value || null })}
                />
                {TIMER_PRESETS.map((p) => (
                  <Button key={p.value} size="small" onClick={() => patchConfig(i, { dealDailyAt: p.value })}>
                    {p.label}
                  </Button>
                ))}
                {!!cfg.dealDailyAt && (
                  <Button size="small" danger onClick={() => patchConfig(i, { dealDailyAt: null })}>
                    حذف تایمر
                  </Button>
                )}
              </Space>
              <div style={{ fontSize: 11, color: '#999', marginTop: 6 }}>
                شمارش معکوس هر روز تا این ساعت بالای همین بخش نمایش داده می‌شود (بدون تاریخ میلادی؛ مثل «هر شب ۲۳:۵۹»).
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 10 }}>
                <label style={{ fontSize: 12, color: '#666', display: 'flex', alignItems: 'center', gap: 6 }}>
                  رنگ پس‌زمینه تایمر
                  <ColorField
                    value={cfg.timerBackground as string | undefined}
                    onChange={(v) => patchConfig(i, { timerBackground: v })}
                  />
                </label>
                {!!cfg.timerBackground && (
                  <Button size="small" onClick={() => patchConfig(i, { timerBackground: null })}>
                    حذف رنگ
                  </Button>
                )}
                <label style={{ fontSize: 12, color: '#666', display: 'flex', alignItems: 'center', gap: 6 }}>
                  رنگ متن تایمر
                  <ColorField
                    value={cfg.timerForeground as string | undefined}
                    onChange={(v) => patchConfig(i, { timerForeground: v })}
                  />
                </label>
                {!!cfg.timerForeground && (
                  <Button size="small" onClick={() => patchConfig(i, { timerForeground: null })}>
                    حذف رنگ
                  </Button>
                )}
              </div>
              <Row gutter={8} style={{ marginTop: 8 }}>
                {LANGS.map((l) => (
                  <Col key={l.code} xs={24} md={12}>
                    <Input
                      dir={l.code === 'fa' ? 'rtl' : 'ltr'}
                      placeholder={`متن اول تایمر (${l.label}) — پیش‌فرض: فرصت باقی‌مانده`}
                      value={textOf(cfg, 'timerTitle', l.code)}
                      onChange={(e) => setText(i, cfg, 'timerTitle', l.code, e.target.value)}
                    />
                    <Input
                      style={{ marginTop: 6 }}
                      dir={l.code === 'fa' ? 'rtl' : 'ltr'}
                      placeholder={`متن دوم تایمر (${l.label}) — پیش‌فرض: تا پایان پیشنهادهای شگفت‌انگیز`}
                      value={textOf(cfg, 'timerSub', l.code)}
                      onChange={(e) => setText(i, cfg, 'timerSub', l.code, e.target.value)}
                    />
                  </Col>
                ))}
              </Row>
            </div>
          </Space>
        );
      default:
        return null;
    }
  }

  function addBlock() {
    const defaults: Record<string, Record<string, unknown>> = {
      slider: { device: 'all' },
      banner: { device: 'all' },
      text: { device: 'all' },
      categories: { title: {}, device: 'all' },
      products: { sort: 'newest', limit: 8, categoryId: null, title: {}, device: 'all', dealDailyAt: null },
    };
    const key = newBlockKey();
    setBlocks((bs) => [...bs, { _key: key, type: newType, isActive: true, config: defaults[newType] ?? {} }]);
    setOpen((o) => ({ ...o, [key]: true }));
  }

  return (
    <>
      <div className="page-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BackButton to="/pages" />
          <h1>{isNew ? 'افزودن صفحه' : 'ویرایش صفحه'}</h1>
        </div>
      </div>

      <Form form={form} layout="vertical" disabled={!isNew && isLoading} initialValues={{ isPublished: true, isHome: false, tr: {} }} onFinish={onFinish}>
        <Row gutter={16}>
          <Col xs={24} lg={16}>
            <Card title="محتوای صفحه (بلوک‌ها)" style={{ marginBottom: 16 }}>
              {blocks.length === 0 && <Alert type="info" showIcon message="هنوز بلوکی اضافه نشده است. از پایین یک بلوک اضافه کنید." style={{ marginBottom: 12 }} />}

              {blocks.map((b, i) => {
                const isOpen = !!open[b._key];
                const summary = summaryOf(b);
                return (
                <div
                  key={b._key}
                  style={{
                    marginBottom: 12,
                    borderRadius: 14,
                    border: '1px solid #edf0f4',
                    background: isOpen ? '#fff' : '#fbfcfd',
                    boxShadow: isOpen ? '0 2px 12px rgba(15, 23, 42, 0.06)' : '0 1px 2px rgba(15, 23, 42, 0.03)',
                    opacity: b.isActive ? 1 : 0.7,
                    transition: 'background .2s ease, box-shadow .2s ease',
                  }}
                >
                  <div
                    onClick={() => toggleOpen(b._key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '10px 12px',
                      cursor: 'pointer',
                      userSelect: 'none',
                      borderBottom: isOpen ? '1px solid #f2f4f7' : 'none',
                    }}
                  >
                    <CaretDownOutlined
                      style={{
                        fontSize: 12,
                        color: '#8c8c8c',
                        transition: 'transform .2s ease',
                        transform: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
                      }}
                    />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{i + 1}. {typeLabel(b.type)}</span>
                    {!b.isActive && (
                      <span style={{ fontSize: 11, color: '#ad6800', background: '#fff7e6', border: '1px solid #ffe58f', borderRadius: 999, padding: '0 8px' }}>
                        مخفی
                      </span>
                    )}
                    {summary && (
                      <span style={{ fontSize: 12, color: '#8c8c8c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {summary}
                      </span>
                    )}
                    <span style={{ flex: 1 }} />
                    <span onClick={(e) => e.stopPropagation()}>
                      <Space>
                        <Switch size="small" checked={b.isActive} onChange={(v) => patchBlock(i, { isActive: v })} checkedChildren="فعال" unCheckedChildren="مخفی" />
                        <Button size="small" icon={<ArrowUpOutlined />} disabled={i === 0} onClick={() => move(i, -1)} />
                        <Button size="small" icon={<ArrowDownOutlined />} disabled={i === blocks.length - 1} onClick={() => move(i, 1)} />
                        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => setBlocks((bs) => bs.filter((_, idx) => idx !== i))} />
                      </Space>
                    </span>
                  </div>
                  {isOpen && (
                    <div style={{ padding: 12 }}>
                  {renderConfig(b, i)}
                  {missingTarget(b) && (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginTop: 8 }}
                      message="مورد این بلوک انتخاب نشده است."
                      description="ذخیره انجام می‌شود، ولی تا وقتی انتخاب نشود این بلوک در سایت نمایش داده نمی‌شود."
                    />
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 }}>
                    <span style={{ fontSize: 12, color: '#666' }}>نمایش روی:</span>
                    <Select
                      size="small"
                      style={{ width: 220 }}
                      value={(b.config.device as string | undefined) ?? 'all'}
                      options={DEVICES}
                      onChange={(v) => patchConfig(i, { device: v })}
                    />
                    <span style={{ fontSize: 12, color: '#666' }}>پس‌زمینه:</span>
                    <Select
                      size="small"
                      style={{ width: 220 }}
                      value={(b.config.background as string | undefined) ?? ''}
                      options={BACKGROUNDS}
                      onChange={(v) => chooseBackground(i, b, v)}
                    />
                  </div>
                  {b.config.background === 'custom' && renderGradient(b, i)}
                  {b.config.background === 'image' && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>تصویر پس‌زمینه بلوک:</div>
                      <ImageUpload
                        value={(b.config.backgroundImage as string | undefined) ?? ''}
                        onChange={(url) => patchConfig(i, { backgroundImage: url })}
                      />
                    </div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 }}>
                    <span style={{ fontSize: 12, color: '#666' }}>رنگ متن بلوک:</span>
                    <ColorField
                      value={(b.config.foreground as string | undefined) ?? undefined}
                      onChange={(v) => patchConfig(i, { foreground: v })}
                    />
                    {!!b.config.foreground && (
                      <Button size="small" onClick={() => patchConfig(i, { foreground: null })}>
                        حذف رنگ
                      </Button>
                    )}
                  </div>
                    </div>
                  )}
                </div>
                );
              })}

              <Space.Compact style={{ width: '100%' }}>
                <Select style={{ flex: 1 }} value={newType} options={BLOCK_TYPES} onChange={setNewType} />
                <Button icon={<PlusOutlined />} onClick={addBlock}>
                  افزودن بلوک
                </Button>
              </Space.Compact>
            </Card>

            <Card title="عنوان و سئو">
              <LangTabs>
                {(code, dir) => (
                  <>
                    <Form.Item name={['tr', code, 'title']} label="عنوان صفحه" rules={code === 'fa' ? [{ required: true, message: 'عنوان فارسی الزامی است' }] : []}>
                      <Input dir={dir} />
                    </Form.Item>
                    <Form.Item name={['tr', code, 'slug']} label="نامک (خالی = خودکار)">
                      <Input dir="ltr" />
                    </Form.Item>
                    <Form.Item name={['tr', code, 'seoTitle']} label="عنوان سئو">
                      <Input dir={dir} />
                    </Form.Item>
                    <Form.Item name={['tr', code, 'seoDescription']} label="توضیحات سئو">
                      <Input.TextArea rows={2} dir={dir} />
                    </Form.Item>
                  </>
                )}
              </LangTabs>
            </Card>
          </Col>

          <Col xs={24} lg={8}>
            <Card title="انتشار">
              <Form.Item name="isPublished" label="منتشر شود" valuePropName="checked">
                <Switch />
              </Form.Item>
              <Form.Item name="isHome" label="صفحه اصلی فروشگاه باشد" valuePropName="checked" extra="فقط یک صفحه می‌تواند صفحه اصلی باشد.">
                <Switch />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={saving} block>
                {isNew ? 'انتشار' : 'ذخیره تغییرات'}
              </Button>
            </Card>
          </Col>
        </Row>
      </Form>
    </>
  );
}
