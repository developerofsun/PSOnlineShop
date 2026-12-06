import { CloseOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Checkbox,
  ColorPicker,
  Input,
  Modal,
  Progress,
  Radio,
  Select,
  Slider,
  Space,
  Switch,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { api } from '../lib/api';
import {
  canvasToWebp,
  defaultSettings,
  loadImage,
  renderEdited,
  renderOriginal,
  sampleBackground,
  type CropAspect,
  type EditSettings,
  type Watermark,
} from '../lib/imageEdit';
import type { ImageAiStatus, Media } from '../lib/types';

export const MAX_BULK_IMAGES = 10;

type Item = { id: number; file: File; url: string; img: HTMLImageElement; bg: [number, number, number]; skip: boolean };

const GRID = [0.15, 0.5, 0.85];

/** Looks that cover most product photos; each one only changes the fields it names. */
const PRESETS: { key: string; label: string; patch: Partial<EditSettings> }[] = [
  { key: 'studio', label: 'استودیو', patch: { brightness: 104, contrast: 106, saturation: 104, sharpen: 25, vignette: 8 } },
  { key: 'clean', label: 'شفاف', patch: { brightness: 106, contrast: 112, saturation: 100, sharpen: 18, vignette: 0 } },
  { key: 'warm', label: 'گرم', patch: { brightness: 102, contrast: 104, saturation: 118, hue: -6 } },
  { key: 'cold', label: 'سرد', patch: { brightness: 100, contrast: 105, saturation: 110, hue: 8 } },
];

const AI_SIZES = [
  { value: 'auto', label: 'خودکار (نسبت تصویر)' },
  { value: '1024x1024', label: 'مربع' },
  { value: '1024x1536', label: 'عمودی' },
  { value: '1536x1024', label: 'افقی' },
];

/**
 * Edits up to MAX_BULK_IMAGES images with one shared set of settings (background cut, adjustments, watermark),
 * exports each as WebP and uploads it to the media library. Calls onDone with the uploaded URLs.
 * Background cut-out can run locally in the browser or through the API's AI service; generative edits are
 * applied to the selected image only, because that is where a prompt makes sense.
 */
export default function ImageEditorModal({
  files,
  onClose,
  onDone,
}: {
  files: File[] | null;
  onClose: () => void;
  onDone: (urls: string[]) => void;
}) {
  const { message } = App.useApp();
  const [items, setItems] = useState<Item[]>([]);
  const [current, setCurrent] = useState(0);
  const [s, setS] = useState<EditSettings>(defaultSettings);
  const [autoBg, setAutoBg] = useState(true);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busyNote, setBusyNote] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiSize, setAiSize] = useState('auto');
  const [version, bump] = useReducer((n: number) => n + 1, 0);
  const canvasHost = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  // Cut-outs and AI edits are cached per image; the model is large and the API call costs credit.
  const localCut = useRef(new Map<number, Promise<HTMLImageElement>>());
  const localImgs = useRef(new Map<number, HTMLImageElement>());
  const serverCut = useRef(new Map<number, Promise<HTMLImageElement>>());
  const serverImgs = useRef(new Map<number, HTMLImageElement>());
  const aiImgs = useRef(new Map<number, HTMLImageElement>());
  const objectUrls = useRef<string[]>([]);

  const { data: aiStatus } = useQuery({
    queryKey: ['image-ai'],
    queryFn: () => api.get<ImageAiStatus>('/api/admin/media/ai'),
    enabled: !!files?.length,
    staleTime: 60_000,
  });

  function trackUrl(blob: Blob) {
    const url = URL.createObjectURL(blob);
    objectUrls.current.push(url);
    return url;
  }

  useEffect(() => () => objectUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Load the picked files (capped) whenever the modal opens.
  useEffect(() => {
    if (!files?.length) return;
    let cancelled = false;
    const picked = files.slice(0, MAX_BULK_IMAGES);
    if (files.length > MAX_BULK_IMAGES) message.warning(`حداکثر ${MAX_BULK_IMAGES} تصویر در هر نوبت؛ بقیه نادیده گرفته شد.`);
    // A previous open may have left cut-out / AI result URLs behind: release them before starting over.
    objectUrls.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrls.current = [];
    void (async () => {
      const loaded: Item[] = [];
      for (const [i, file] of picked.entries()) {
        const url = URL.createObjectURL(file);
        try {
          const img = await loadImage(url);
          loaded.push({ id: i, file, url, img, bg: sampleBackground(img), skip: false });
        } catch {
          URL.revokeObjectURL(url);
          message.error(`${file.name} باز نشد`);
        }
      }
      if (cancelled) return loaded.forEach((l) => URL.revokeObjectURL(l.url));
      localCut.current.clear();
      localImgs.current.clear();
      serverCut.current.clear();
      serverImgs.current.clear();
      aiImgs.current.clear();
      setItems(loaded);
      setCurrent(0);
      setS(defaultSettings());
      setProgress(null);
      setAiPrompt('');
      setCompare(false);
      bump();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);

  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), [items]);

  useEffect(() => {
    if (s.watermark.kind !== 'image' || !s.watermark.imageUrl) return setLogo(null);
    loadImage(s.watermark.imageUrl).then(setLogo).catch(() => setLogo(null));
  }, [s.watermark.kind, s.watermark.imageUrl]);

  const cutMode: 'off' | 'local' | 'server' =
    !s.removeBg || s.bgMode === 'color' ? 'off' : s.bgMode;

  function getLocalCutout(it: Item): Promise<HTMLImageElement> {
    let p = localCut.current.get(it.id);
    if (!p) {
      p = (async () => {
        const { removeBackground } = await import('@imgly/background-removal');
        const blob = await removeBackground(it.file, { output: { format: 'image/png' } });
        const img = await loadImage(trackUrl(blob));
        localImgs.current.set(it.id, img);
        return img;
      })();
      p.catch(() => localCut.current.delete(it.id));
      localCut.current.set(it.id, p);
    }
    return p;
  }

  function getServerCutout(it: Item): Promise<HTMLImageElement> {
    let p = serverCut.current.get(it.id);
    if (!p) {
      p = (async () => {
        const fd = new FormData();
        fd.append('file', it.file);
        const blob = await api.postBlob('/api/admin/media/ai/remove-background', fd);
        const img = await loadImage(trackUrl(blob));
        serverImgs.current.set(it.id, img);
        return img;
      })();
      p.catch(() => serverCut.current.delete(it.id));
      serverCut.current.set(it.id, p);
    }
    return p;
  }

  useEffect(() => {
    if (cutMode === 'off' || !items.length) return;
    let cancelled = false;
    setBusyNote(cutMode === 'server' ? 'حذف پس‌زمینه با هوش مصنوعی…' : 'حذف پس‌زمینه در مرورگر…');
    void (async () => {
      try {
        // Current image first so the preview updates quickly.
        const order = [items[current], ...items.filter((_, i) => i !== current)].filter(Boolean);
        for (const it of order) {
          if (cancelled) return;
          if (!it.skip) {
            if (cutMode === 'server') await getServerCutout(it);
            else await getLocalCutout(it);
          }
          if (!cancelled) bump();
        }
      } catch (e) {
        if (cancelled) return;
        message.error(e instanceof Error ? `حذف هوشمند پس‌زمینه ناموفق بود: ${e.message}` : 'حذف هوشمند پس‌زمینه ناموفق بود');
        setS((p) => ({ ...p, bgMode: 'color' }));
      } finally {
        if (!cancelled) setBusyNote(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutMode, items, current]);

  const hasAiEdit = (it: Item) => aiImgs.current.has(it.id);

  function sourceFor(it: Item): HTMLImageElement {
    const ai = aiImgs.current.get(it.id);
    if (ai) return ai;
    if (cutMode === 'local') return localImgs.current.get(it.id) ?? it.img;
    if (cutMode === 'server') return serverImgs.current.get(it.id) ?? it.img;
    return it.img;
  }

  // A cut-out or AI edit already owns its background, so the colour cutter must not run on top of it.
  function settingsFor(it: Item): EditSettings {
    const base = autoBg ? { ...s, bgColor: it.bg } : s;
    const alreadyCut =
      hasAiEdit(it) ||
      (cutMode === 'local' && localImgs.current.has(it.id)) ||
      (cutMode === 'server' && serverImgs.current.has(it.id));
    return alreadyCut ? { ...base, removeBg: false } : base;
  }

  // Live preview of the current image.
  const item = items[current];
  useEffect(() => {
    const host = canvasHost.current;
    if (!host || !item) return;
    const canvas = compare ? renderOriginal(item.img, 720) : renderEdited(sourceFor(item), settingsFor(item), logo, 720);
    canvas.style.cssText = 'max-width:100%;max-height:100%;display:block;touch-action:none';
    host.replaceChildren(canvas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, s, logo, autoBg, version, compare]);

  function setWm(patch: Partial<Watermark>) {
    setS((p) => ({ ...p, watermark: { ...p.watermark, ...patch } }));
  }
  const set = (patch: Partial<EditSettings>) => setS((p) => ({ ...p, ...patch }));

  function moveWatermark(e: React.PointerEvent) {
    const canvas = canvasHost.current?.firstElementChild as HTMLCanvasElement | undefined;
    if (!canvas || !s.watermark.enabled || s.watermark.tile) return;
    const r = canvas.getBoundingClientRect();
    setWm({
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    });
  }

  function pickLogo(file: File) {
    const reader = new FileReader();
    reader.onload = () => setWm({ imageUrl: String(reader.result), kind: 'image' });
    reader.readAsDataURL(file);
  }

  async function runAiEdit() {
    if (!item) return;
    if (!aiStatus?.openAiReady) {
      message.warning('ویرایش با هوش مصنوعی تنظیم نشده است. کلید آن را در تنظیمات → هوش مصنوعی تصویر وارد کنید.');
      return;
    }
    const prompt = aiPrompt.trim();
    if (prompt.length < 3) {
      message.warning('بنویسید چه تغییری می‌خواهید؛ مثلاً «پس‌زمینه را روی میز چوبی بگذار».');
      return;
    }
    setBusyNote('ویرایش تصویر با هوش مصنوعی…');
    try {
      const fd = new FormData();
      fd.append('file', item.file);
      fd.append('prompt', prompt);
      if (aiSize !== 'auto') fd.append('size', aiSize);
      const blob = await api.postBlob('/api/admin/media/ai/edit', fd);
      aiImgs.current.set(item.id, await loadImage(trackUrl(blob)));
      bump();
      message.success('ویرایش هوش مصنوعی اعمال شد');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'ویرایش با هوش مصنوعی ناموفق بود');
    } finally {
      setBusyNote(null);
    }
  }

  function resetAiEdit() {
    if (!item) return;
    aiImgs.current.delete(item.id);
    bump();
  }

  const active = useMemo(() => items.filter((i) => !i.skip), [items]);

  async function exportAll() {
    if (!active.length) return message.warning('حداقل یک تصویر را انتخاب کنید');
    if (s.watermark.enabled && s.watermark.kind === 'text' && !s.watermark.text.trim()) return message.warning('متن واترمارک را وارد کنید');
    if (s.watermark.enabled && s.watermark.kind === 'image' && !logo) return message.warning('تصویر واترمارک را انتخاب کنید');
    setProgress(0);
    const urls: string[] = [];
    try {
      for (const [n, it] of active.entries()) {
        let src = sourceFor(it);
        if (!hasAiEdit(it)) {
          if (cutMode === 'local') src = await getLocalCutout(it);
          if (cutMode === 'server') src = await getServerCutout(it);
        }
        const canvas = renderEdited(src, settingsFor(it), logo);
        const blob = await canvasToWebp(canvas, s.quality);
        const fd = new FormData();
        fd.append('file', new File([blob], it.file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' }));
        const m = await api.post<Media>('/api/admin/media', fd);
        urls.push(m.url);
        setProgress(Math.round(((n + 1) / active.length) * 100));
      }
      onDone(urls);
    } catch (e) {
      // Keep what already uploaded so work isn't lost, and let the user retry the rest.
      if (urls.length) onDone(urls);
      message.error(e instanceof Error ? e.message : 'آپلود ناموفق بود');
    } finally {
      setProgress(null);
    }
  }

  const wm = s.watermark;
  const busy = progress !== null || busyNote !== null;

  return (
    <Modal
      open={!!files?.length}
      onCancel={progress !== null ? undefined : onClose}
      title={`ویرایش تصاویر (${active.length} از ${items.length})`}
      width={1140}
      destroyOnClose
      maskClosable={false}
      footer={
        <Space>
          <Button onClick={onClose} disabled={progress !== null}>
            انصراف
          </Button>
          <Button type="primary" loading={progress !== null} onClick={exportAll} disabled={busyNote !== null}>
            تبدیل به WebP و آپلود
          </Button>
        </Space>
      }
    >
      {progress !== null && <Progress percent={progress} style={{ marginBottom: 8 }} />}
      {busyNote && (
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
          {busyNote}
        </Typography.Text>
      )}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 440px', minWidth: 0 }}>
          <div
            ref={canvasHost}
            onPointerDown={(e) => {
              dragging.current = true;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              moveWatermark(e);
            }}
            onPointerMove={(e) => dragging.current && moveWatermark(e)}
            onPointerUp={() => (dragging.current = false)}
            style={{
              height: 450,
              display: 'grid',
              placeItems: 'center',
              borderRadius: 8,
              cursor: wm.enabled && !wm.tile ? 'move' : 'default',
              background: 'repeating-conic-gradient(#e5e5e5 0% 25%, #fff 0% 50%) 0 0 / 16px 16px',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {wm.enabled && !wm.tile ? 'برای جابه‌جایی واترمارک روی تصویر بکشید. ' : ''}تنظیمات روی همه تصاویر اعمال می‌شود.
            </Typography.Text>
            <Checkbox checked={compare} onChange={(e) => setCompare(e.target.checked)}>
              مقایسه با تصویر اصلی
            </Checkbox>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 8, overflowX: 'auto' }}>
            {items.map((it, i) => (
              <div key={it.id} style={{ position: 'relative', flex: '0 0 auto' }}>
                <img
                  src={it.url}
                  alt=""
                  onClick={() => setCurrent(i)}
                  style={{
                    width: 64,
                    height: 64,
                    objectFit: 'cover',
                    borderRadius: 6,
                    cursor: 'pointer',
                    opacity: it.skip ? 0.3 : 1,
                    outline: i === current ? '2px solid #1d4ed8' : 'none',
                  }}
                />
                {hasAiEdit(it) && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 0,
                      insetInlineStart: 0,
                      background: '#1d4ed8',
                      color: '#fff',
                      fontSize: 10,
                      padding: '0 4px',
                      borderRadius: 4,
                    }}
                  >
                    AI
                  </span>
                )}
                <Button
                  size="small"
                  type="text"
                  icon={<CloseOutlined />}
                  title={it.skip ? 'بازگرداندن' : 'حذف از این دسته'}
                  style={{ position: 'absolute', top: 0, insetInlineEnd: 0, background: '#fffc' }}
                  onClick={() => setItems((p) => p.map((x) => (x.id === it.id ? { ...x, skip: !x.skip } : x)))}
                />
              </div>
            ))}
          </div>
        </div>

        <div style={{ flex: '1 1 360px', minWidth: 0 }}>
          <Tabs
            size="small"
            items={[
              {
                key: 'bg',
                label: 'پس‌زمینه',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={10}>
                    <Space>
                      <Switch checked={s.removeBg} onChange={(v) => set({ removeBg: v })} /> حذف پس‌زمینه
                    </Space>
                    {s.removeBg && (
                      <>
                        <Radio.Group value={s.bgMode} onChange={(e) => set({ bgMode: e.target.value })}>
                          <Radio.Button value="color">رنگی (سریع)</Radio.Button>
                          <Radio.Button value="local">مرورگر (مدل محلی)</Radio.Button>
                          <Radio.Button value="server" disabled={!!aiStatus && !aiStatus.removeBgReady}>
                            سرور (AI)
                          </Radio.Button>
                        </Radio.Group>
                        {s.bgMode === 'server' && (
                          <Alert
                            type={aiStatus?.removeBgReady ? 'info' : 'warning'}
                            showIcon
                            message={
                              aiStatus?.removeBgReady
                                ? 'حذف پس‌زمینه روی سرور انجام می‌شود؛ کیفیت لبه‌ها بهتر است و به پردازش دستگاه شما وابسته نیست. هر تصویر یک اعتبار از حساب remove.bg مصرف می‌کند.'
                                : 'کلید سرویس حذف پس‌زمینه هنوز تنظیم نشده است. آن را در تنظیمات → هوش مصنوعی تصویر وارد کنید، یا حالت «مرورگر» را انتخاب کنید.'
                            }
                          />
                        )}
                        {s.bgMode === 'local' && (
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            پردازش روی همین دستگاه انجام می‌شود؛ بار اول مدل (چند ده مگابایت) دانلود می‌شود و کمی طول می‌کشد.
                          </Typography.Text>
                        )}
                        {s.bgMode === 'color' && (
                          <>
                            <Checkbox checked={autoBg} onChange={(e) => setAutoBg(e.target.checked)}>
                              تشخیص خودکار رنگ پس‌زمینه از گوشه‌ها
                            </Checkbox>
                            {!autoBg && (
                              <ColorPicker
                                value={`rgb(${s.bgColor.join(',')})`}
                                onChange={(c) => {
                                  const { r, g, b } = c.toRgb();
                                  set({ bgColor: [r, g, b] });
                                }}
                              />
                            )}
                            <div>حساسیت</div>
                            <Slider min={1} max={80} value={s.bgTolerance} onChange={(v) => set({ bgTolerance: v })} />
                            <div>نرمی لبه</div>
                            <Slider min={0} max={6} value={s.bgFeather} onChange={(v) => set({ bgFeather: v })} />
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              برای پس‌زمینه‌های ساده و یک‌رنگ مناسب است. برای پس‌زمینه‌های شلوغ حالت مرورگر یا سرور را انتخاب کنید.
                            </Typography.Text>
                          </>
                        )}
                      </>
                    )}

                    <div style={{ marginTop: 8 }}>پس‌زمینه‌ی خروجی</div>
                    <Radio.Group value={s.backdrop} onChange={(e) => set({ backdrop: e.target.value })}>
                      <Radio.Button value="transparent">شفاف</Radio.Button>
                      <Radio.Button value="solid">رنگ</Radio.Button>
                      <Radio.Button value="gradient">گرادیان</Radio.Button>
                    </Radio.Group>
                    {s.backdrop === 'solid' && (
                      <ColorPicker
                        value={s.backdropColor}
                        showText
                        onChange={(c) => set({ backdropColor: c.toHexString() })}
                      />
                    )}
                    {s.backdrop === 'gradient' && (
                      <Space>
                        <ColorPicker value={s.backdropColor} onChange={(c) => set({ backdropColor: c.toHexString() })} />
                        <ColorPicker value={s.backdropColor2} onChange={(c) => set({ backdropColor2: c.toHexString() })} />
                      </Space>
                    )}
                    <div>حاشیه دور تصویر ({s.padding}٪)</div>
                    <Slider min={0} max={30} value={s.padding} onChange={(v) => set({ padding: v })} />
                  </Space>
                ),
              },
              {
                key: 'adjust',
                label: 'ویرایش',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={8}>
                    <Space wrap>
                      {PRESETS.map((p) => (
                        <Button key={p.key} size="small" onClick={() => set(p.patch)}>
                          {p.label}
                        </Button>
                      ))}
                      <Button size="small" onClick={() => setS((prev) => ({ ...defaultSettings(), watermark: prev.watermark }))}>
                        بازنشانی
                      </Button>
                    </Space>

                    <Space wrap>
                      <Button onClick={() => set({ rotate: (((s.rotate + 90) % 360) as EditSettings['rotate']) })}>چرخش ۹۰°</Button>
                      <Button type={s.flipH ? 'primary' : 'default'} onClick={() => set({ flipH: !s.flipH })}>
                        آینه افقی
                      </Button>
                      <Button type={s.flipV ? 'primary' : 'default'} onClick={() => set({ flipV: !s.flipV })}>
                        آینه عمودی
                      </Button>
                    </Space>

                    <div>برش (نسبت تصویر)</div>
                    <Select
                      value={s.cropAspect}
                      onChange={(v: CropAspect) => set({ cropAspect: v })}
                      options={[
                        { value: 'original', label: 'نسبت اصلی' },
                        { value: '1:1', label: 'مربع ۱:۱' },
                        { value: '4:5', label: 'عمودی ۴:۵' },
                        { value: '3:4', label: 'عمودی ۳:۴' },
                        { value: '16:9', label: 'افقی ۱۶:۹' },
                      ]}
                    />

                    <div>تراز کردن (زاویه {s.rotateFine}°)</div>
                    <Slider min={-15} max={15} value={s.rotateFine} onChange={(v) => set({ rotateFine: v })} />

                    <div>روشنایی</div>
                    <Slider min={50} max={150} value={s.brightness} onChange={(v) => set({ brightness: v })} />
                    <div>کنتراست</div>
                    <Slider min={50} max={150} value={s.contrast} onChange={(v) => set({ contrast: v })} />
                    <div>اشباع رنگ</div>
                    <Slider min={0} max={200} value={s.saturation} onChange={(v) => set({ saturation: v })} />
                    <div>رنگ‌مایه (Hue {s.hue}°)</div>
                    <Slider min={-180} max={180} value={s.hue} onChange={(v) => set({ hue: v })} />
                    <div>وضوح (شارپ)</div>
                    <Slider min={0} max={100} value={s.sharpen} onChange={(v) => set({ sharpen: v })} />
                    <div>وینیت (تیرگی لبه‌ها)</div>
                    <Slider min={0} max={100} value={s.vignette} onChange={(v) => set({ vignette: v })} />

                    <div>بیشینه ابعاد (پیکسل)</div>
                    <Radio.Group value={s.maxSide} onChange={(e) => set({ maxSide: e.target.value })}>
                      {[1000, 1600, 2400].map((v) => (
                        <Radio.Button key={v} value={v}>
                          {v}
                        </Radio.Button>
                      ))}
                    </Radio.Group>
                    <div>کیفیت WebP</div>
                    <Slider min={50} max={100} value={Math.round(s.quality * 100)} onChange={(v) => set({ quality: v / 100 })} />
                  </Space>
                ),
              },
              {
                key: 'ai',
                label: 'هوش مصنوعی',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={10}>
                    {aiStatus ? (
                      <Space size={6} wrap>
                        <Tag color={aiStatus.removeBgReady ? 'green' : 'default'}>حذف پس‌زمینه</Tag>
                        <Tag color={aiStatus.openAiReady ? 'green' : 'default'}>ویرایش تصویر</Tag>
                        {aiStatus.openAiReady && <Typography.Text type="secondary">{aiStatus.model}</Typography.Text>}
                      </Space>
                    ) : (
                      <Typography.Text type="secondary">در حال بررسی وضعیت سرویس…</Typography.Text>
                    )}

                    {aiStatus && !aiStatus.enabled && (
                      <Alert type="warning" showIcon message="ابزارهای هوش مصنوعی در تنظیمات خاموش شده‌اند." />
                    )}
                    {aiStatus && aiStatus.enabled && !aiStatus.openAiReady && (
                      <Alert
                        type="info"
                        showIcon
                        message="ویرایش با هوش مصنوعی هنوز تنظیم نشده است."
                        description="کلید API را در تنظیمات → هوش مصنوعی تصویر وارد کنید. حذف پس‌زمینه‌ی مرورگر بدون آن هم کار می‌کند."
                      />
                    )}

                    <div>چه تغییری می‌خواهید؟</div>
                    <Input.TextArea
                      rows={3}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="مثلاً: پس‌زمینه را با میز چوبی روشن عوض کن، نور را نرم‌تر کن، کالا را وسط کادر نگه دار."
                      maxLength={1000}
                      showCount
                    />
                    <div>نسبت خروجی</div>
                    <Select value={aiSize} onChange={setAiSize} options={AI_SIZES} />

                    <Space wrap>
                      <Button
                        type="primary"
                        loading={busyNote !== null}
                        disabled={busyNote !== null || !aiStatus?.openAiReady}
                        onClick={runAiEdit}
                      >
                        اعمال روی تصویر انتخاب‌شده
                      </Button>
                      {item && hasAiEdit(item) && (
                        <Button onClick={resetAiEdit} disabled={busyNote !== null}>
                          بازگرداندن تصویر اصلی
                        </Button>
                      )}
                    </Space>

                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      ویرایش هوش مصنوعی فقط روی تصویر انتخاب‌شده اعمال می‌شود (تب‌های دیگر روی همه‌ی تصاویر مشترک‌اند). خروجی
                      به‌صورت شفاف برمی‌گردد و تنظیمات روشنایی، برش و واترمارک هم روی آن اعمال می‌شود.
                    </Typography.Text>
                  </Space>
                ),
              },
              {
                key: 'wm',
                label: 'واترمارک',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <Space>
                      <Switch checked={wm.enabled} onChange={(v) => setWm({ enabled: v })} /> افزودن واترمارک
                    </Space>
                    {wm.enabled && (
                      <>
                        <Radio.Group value={wm.kind} onChange={(e) => setWm({ kind: e.target.value })}>
                          <Radio.Button value="text">متن</Radio.Button>
                          <Radio.Button value="image">لوگو</Radio.Button>
                        </Radio.Group>
                        {wm.kind === 'text' ? (
                          <Input value={wm.text} placeholder="مثلاً نام فروشگاه" onChange={(e) => setWm({ text: e.target.value })} />
                        ) : (
                          <input type="file" accept="image/png,image/webp,image/jpeg" onChange={(e) => e.target.files?.[0] && pickLogo(e.target.files[0])} />
                        )}
                        <div>موقعیت (یا روی تصویر بکشید)</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 32px)', gap: 4 }}>
                          {GRID.flatMap((y) =>
                            GRID.map((x) => (
                              <Button
                                key={`${x}-${y}`}
                                size="small"
                                type={!wm.tile && wm.x === x && wm.y === y ? 'primary' : 'default'}
                                onClick={() => setWm({ x, y, tile: false })}
                              />
                            )),
                          )}
                        </div>
                        <Checkbox checked={wm.tile} onChange={(e) => setWm({ tile: e.target.checked })}>
                          تکرار روی کل تصویر
                        </Checkbox>
                        <div>اندازه</div>
                        <Slider min={5} max={100} value={Math.round(wm.size * 100)} onChange={(v) => setWm({ size: v / 100 })} />
                        <div>شفافیت</div>
                        <Slider min={5} max={100} value={Math.round(wm.opacity * 100)} onChange={(v) => setWm({ opacity: v / 100 })} />
                        <div>زاویه ({wm.rotation}°)</div>
                        <Slider min={-180} max={180} value={wm.rotation} onChange={(v) => setWm({ rotation: v })} />
                      </>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        </div>
      </div>
    </Modal>
  );
}
