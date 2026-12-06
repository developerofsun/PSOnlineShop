import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, Space, Switch, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { ImageAiStatus } from '../lib/types';

type Values = {
  enabled: boolean;
  removeBgKey: string;
  openAiKey: string;
  baseUrl: string;
  model: string;
};

/**
 * Admin → Settings → Image AI. Keys are write-only (the API only reports whether one is stored), and
 * they are kept out of the generic settings endpoint so they cannot leak through it.
 */
export default function ImageAiSettingsCard({ canEdit }: { canEdit: boolean }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ['image-ai'],
    queryFn: () => api.get<ImageAiStatus>('/api/admin/media/ai'),
  });

  useEffect(() => {
    if (!data) return;
    form.setFieldsValue({
      enabled: data.enabled,
      removeBgKey: '',
      openAiKey: '',
      baseUrl: data.baseUrl,
      model: data.model,
    });
  }, [data, form]);

  async function save(patch: Record<string, unknown>) {
    const next = await api.put<ImageAiStatus>('/api/admin/media/ai', patch);
    qc.setQueryData(['image-ai'], next);
    return next;
  }

  async function onFinish(v: Values) {
    setSaving(true);
    try {
      // undefined keys are simply not sent, so an empty box keeps the stored key.
      await save({
        enabled: v.enabled,
        removeBgKey: v.removeBgKey?.trim() || undefined,
        openAiKey: v.openAiKey?.trim() || undefined,
        openAiBaseUrl: v.baseUrl ?? '',
        openAiModel: v.model ?? '',
      });
      form.setFieldsValue({ removeBgKey: '', openAiKey: '' });
      message.success('تنظیمات هوش مصنوعی تصویر ذخیره شد');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  }

  async function clearKey(which: 'removeBg' | 'openAi') {
    try {
      await save(which === 'removeBg' ? { clearRemoveBgKey: true } : { clearOpenAiKey: true });
      message.success('کلید حذف شد');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در حذف کلید');
    }
  }

  const ready = (ok: boolean, label: string) => <Tag color={ok ? 'green' : 'default'}>{label}</Tag>;

  return (
    <Card title="هوش مصنوعی تصویر" style={{ marginBottom: 16 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="ویرایش تصاویر محصول با هوش مصنوعی"
        description={
          <span>
            در ویرایشگر تصویر، دو سرویس قابل استفاده است: <b>حذف پس‌زمینه</b> با remove.bg و <b>ویرایش/بازسازی تصویر</b> با
            یک سرویس سازگار با OpenAI (مثل OpenAI یا هر سرور واسط سازگار). بدون کلید، ویرایشگر همچنان کار می‌کند و
            حذف پس‌زمینه‌ی محلی در مرورگر را ارائه می‌دهد.
          </span>
        }
      />

      <Space size={8} wrap style={{ marginBottom: 16 }}>
        <Typography.Text type="secondary">وضعیت:</Typography.Text>
        {ready(!!data?.removeBgReady, 'حذف پس‌زمینه')}
        {ready(!!data?.openAiReady, 'ویرایش با هوش مصنوعی')}
        {data && !data.enabled && <Tag color="orange">خاموش</Tag>}
      </Space>

      <Form form={form} layout="vertical" onFinish={onFinish} disabled={!canEdit} initialValues={{ enabled: true }}>
        <Form.Item name="enabled" label="فعال بودن ابزارهای هوش مصنوعی" valuePropName="checked">
          <Switch checkedChildren="روشن" unCheckedChildren="خاموش" />
        </Form.Item>

        <Form.Item
          name="removeBgKey"
          label="کلید API حذف پس‌زمینه (remove.bg)"
          extra={
            data?.hasRemoveBgKey
              ? 'کلید ذخیره شده است. برای تغییر، کلید جدید را وارد کنید؛ خالی گذاشتن کادر کلید فعلی را نگه می‌دارد.'
              : 'کلید را از پنل remove.bg بردارید. هر حذف پس‌زمینه یک اعتبار از حساب شما مصرف می‌کند.'
          }
        >
          <Input.Password dir="ltr" autoComplete="new-password" placeholder={data?.hasRemoveBgKey ? '•••••••• (ذخیره شده)' : ''} />
        </Form.Item>
        {data?.hasRemoveBgKey && canEdit && (
          <Button size="small" danger style={{ marginBottom: 16 }} onClick={() => void clearKey('removeBg')}>
            حذف کلید remove.bg
          </Button>
        )}

        <Form.Item
          name="openAiKey"
          label="کلید API ویرایش تصویر (سازگار با OpenAI)"
          extra={
            data?.hasOpenAiKey
              ? 'کلید ذخیره شده است. خالی گذاشتن کادر کلید فعلی را نگه می‌دارد.'
              : 'کلیدی که اجازه‌ی ویرایش تصویر (images/edits) دارد. با تغییر مدل، سرویس‌های سازگار دیگر هم قابل استفاده‌اند.'
          }
        >
          <Input.Password dir="ltr" autoComplete="new-password" placeholder={data?.hasOpenAiKey ? '•••••••• (ذخیره شده)' : ''} />
        </Form.Item>
        {data?.hasOpenAiKey && canEdit && (
          <Button size="small" danger style={{ marginBottom: 16 }} onClick={() => void clearKey('openAi')}>
            حذف کلید ویرایش تصویر
          </Button>
        )}

        <Form.Item
          name="baseUrl"
          label="آدرس سرویس (Base URL)"
          extra="پیش‌فرض https://api.openai.com/v1 است. برای سرور واسط یا سرویس سازگار، نشانی آن را با /v1 بنویسید."
        >
          <Input dir="ltr" placeholder="https://api.openai.com/v1" />
        </Form.Item>

        <Form.Item
          name="model"
          label="مدل ویرایش تصویر"
          extra="پیش‌فرض gpt-image-1. مدل باید از ویرایش تصویر (images/edits) پشتیبانی کند."
        >
          <Input dir="ltr" placeholder="gpt-image-1" />
        </Form.Item>

        <Button type="primary" htmlType="submit" loading={saving} disabled={!canEdit}>
          ذخیره کلیدها
        </Button>
      </Form>
    </Card>
  );
}
