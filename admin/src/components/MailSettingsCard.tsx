import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, InputNumber, Select, Space, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { toAscii } from '../lib/format';

type MailStatus = {
  inboundSecret: string;
  host: string;
  port: number;
  security: 'none' | 'starttls' | 'ssl';
  username: string;
  hasPassword: boolean;
  fromAddress: string;
  fromName: string;
  ready: boolean;
  missing: string | null;
  queue: { queued: number; sent: number; failed: number };
};

type Values = {
  host: string;
  port: number | null;
  security: 'none' | 'starttls' | 'ssl';
  username: string;
  password: string;
  fromAddress: string;
  fromName: string;
};

/**
 * Admin → Settings → Mail (phase 1: sending). SMTP settings are stored in the database and take effect at once.
 * The password is write-only: an empty box keeps the stored password. The test button sends a real email
 * through the same queue as shop mail.
 */
export default function MailSettingsCard({ canEdit }: { canEdit: boolean }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [testTo, setTestTo] = useState('');

  const { data } = useQuery({
    queryKey: ['mail-settings'],
    queryFn: () => api.get<MailStatus>('/api/admin/mail'),
  });

  useEffect(() => {
    if (!data) return;
    form.setFieldsValue({
      host: data.host,
      port: data.port,
      security: data.security,
      username: data.username,
      password: '',
      fromAddress: data.fromAddress,
      fromName: data.fromName,
    });
  }, [data, form]);

  async function onFinish(v: Values) {
    setSaving(true);
    try {
      const next = await api.put<MailStatus>('/api/admin/mail', {
        'mail.smtp.host': toAscii(v.host ?? '').trim(),
        'mail.smtp.port': String(v.port ?? 587),
        'mail.smtp.security': v.security ?? 'none',
        'mail.smtp.username': toAscii(v.username ?? '').trim(),
        // undefined = do not send it, so an empty box keeps the stored password
        'mail.smtp.password': v.password?.trim() ? toAscii(v.password).trim() : undefined,
        'mail.from_address': toAscii(v.fromAddress ?? '').trim(),
        'mail.from_name': (v.fromName ?? '').trim(),
      });
      qc.setQueryData(['mail-settings'], next);
      form.setFieldsValue({ password: '' });
      if (next.missing) message.warning(next.missing, 8);
      else message.success('تنظیمات ایمیل ذخیره شد');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    const to = toAscii(testTo).trim();
    if (!to) {
      message.error('نشانی ایمیل گیرنده برای تست را وارد کنید.');
      return;
    }
    setTesting(true);
    try {
      const res = await api.post<{ sent: boolean; message: string }>('/api/admin/mail/test', { to });
      message.success(res.message || 'ایمیل آزمایشی فرستاده شد.', 8);
      void qc.invalidateQueries({ queryKey: ['mail-settings'] });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'ارسال ایمیل آزمایشی ناموفق بود', 10);
      void qc.invalidateQueries({ queryKey: ['mail-settings'] });
    } finally {
      setTesting(false);
    }
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(data?.inboundSecret ?? '');
      message.success('رمز دریافت ایمیل کپی شد');
    } catch {
      message.error('کپی نشد. رمز را دستی انتخاب و کپی کنید.');
    }
  }

  async function rotateSecret() {
    setRotating(true);
    try {
      const res = await api.post<{ inboundSecret: string }>('/api/admin/mail/inbound-secret');
      qc.setQueryData<MailStatus>(['mail-settings'], (old) => (old ? { ...old, inboundSecret: res.inboundSecret } : old));
      message.success('رمز جدید ساخته شد. رمز قبلی دیگر کار نمی‌کند؛ اسکریپت Postfix را به‌روز کنید.');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در ساخت رمز جدید');
    } finally {
      setRotating(false);
    }
  }

  return (
    <Card title="ایمیل (SMTP) — ارسال و دریافت" style={{ marginBottom: 16 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="ارسال ایمیل با صف در پایگاه‌داده"
        description="آدرس و پورت سرور SMTP را وارد کنید (برای Postfix روی همین سرور: 127.0.0.1 و پورت 587 با امنیت none). هر ایمیل ابتدا در صف ذخیره می‌شود و اگر سرور ایمیل یا اینترنت در دسترس نباشد، خودکار دوباره تلاش می‌شود. رمز عبور فقط نوشته می‌شود و دیگر نمایش داده نمی‌شود."
      />

      <Space size={8} wrap style={{ marginBottom: 16 }}>
        <Typography.Text type="secondary">وضعیت:</Typography.Text>
        <Tag color={data?.ready ? 'green' : 'orange'}>{data?.ready ? 'آماده برای ارسال' : 'تنظیمات کامل نیست'}</Tag>
        {!data?.ready && data?.missing && <Typography.Text type="secondary">{data.missing}</Typography.Text>}
        {data && (
          <Typography.Text type="secondary">
            صف: {data.queue.queued} در انتظار، {data.queue.sent} ارسال‌شده، {data.queue.failed} ناموفق
          </Typography.Text>
        )}
      </Space>

      <Form form={form} layout="vertical" onFinish={onFinish} disabled={!canEdit}>
        <Form.Item
          name="host"
          label="آدرس سرور SMTP"
          extra="برای Postfix روی همین سرور: 127.0.0.1. برای سرویس واسط (relay): آدرس سرور آن."
          rules={[{ required: true, message: 'آدرس سرور SMTP را وارد کنید.' }]}
        >
          <Input dir="ltr" autoComplete="off" placeholder="127.0.0.1" />
        </Form.Item>

        <Form.Item
          name="port"
          label="پورت SMTP"
          extra="معمولاً 587 (ارسال محلی یا STARTTLS) یا 465 (SSL)."
          rules={[{ required: true, message: 'پورت را وارد کنید.' }]}
        >
          <InputNumber min={1} max={65535} precision={0} style={{ width: '100%' }} placeholder="587" />
        </Form.Item>

        <Form.Item
          name="security"
          label="نوع امنیت اتصال"
          extra="none برای Postfix محلی (بدون رمزنگاری در شبکه‌ی خود سرور)، starttls برای relay روی پورت 587، ssl برای پورت 465."
        >
          <Select
            options={[
              { value: 'none', label: 'بدون رمزنگاری (none) — Postfix محلی' },
              { value: 'starttls', label: 'STARTTLS — relay روی پورت 587' },
              { value: 'ssl', label: 'SSL/TLS — پورت 465' },
            ]}
          />
        </Form.Item>

        <Form.Item
          name="fromAddress"
          label="نشانی فرستنده (From)"
          extra="مثلاً info@yourdomain.ir. باید روی سرور ایمیل شما تعریف شده باشد."
          rules={[
            { required: true, message: 'نشانی فرستنده را وارد کنید.' },
            { type: 'email', message: 'نشانی ایمیل معتبر نیست.' },
          ]}
        >
          <Input dir="ltr" autoComplete="off" placeholder="info@yourdomain.ir" />
        </Form.Item>

        <Form.Item name="fromName" label="نام نمایشی فرستنده" extra="اختیاری؛ مثلاً نام فروشگاه. در صندوق گیرنده کنار نشانی دیده می‌شود.">
          <Input placeholder="فروشگاه آن‌شاپ" />
        </Form.Item>

        <Form.Item name="username" label="نام کاربری SMTP" extra="برای Postfix محلی معمولاً خالی می‌ماند. برای relay، نام کاربری سرویس را وارد کنید.">
          <Input dir="ltr" autoComplete="off" />
        </Form.Item>

        <Form.Item
          name="password"
          label="رمز عبور SMTP"
          extra={
            data?.hasPassword
              ? 'رمز ذخیره شده است. برای تغییر، رمز جدید را وارد کنید؛ خالی گذاشتن این کادر رمز فعلی را نگه می‌دارد.'
              : 'اگر سرور شما احراز هویت لازم دارد، رمز عبور را وارد کنید.'
          }
        >
          <Input.Password dir="ltr" autoComplete="new-password" placeholder={data?.hasPassword ? '•••••••• (ذخیره شده)' : ''} />
        </Form.Item>

        <Button type="primary" htmlType="submit" loading={saving} disabled={!canEdit}>
          ذخیره تنظیمات ایمیل
        </Button>
      </Form>

      <div style={{ borderTop: '1px dashed #d9d9d9', marginTop: 18, paddingTop: 14 }}>
        <Typography.Text strong>تست ارسال ایمیل</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
          ابتدا تنظیمات را ذخیره کنید، سپس نشانی ایمیل خودتان را وارد کنید و دکمه‌ی تست را بزنید. یک ایمیل واقعی از
          همان مسیر صف ارسال می‌شود.
        </Typography.Paragraph>
        <Space wrap>
          <Input
            dir="ltr"
            inputMode="email"
            placeholder="you@example.com"
            style={{ width: 240 }}
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
          />
          <Button onClick={() => void sendTest()} loading={testing} disabled={!canEdit}>
            ارسال ایمیل آزمایشی
          </Button>
        </Space>
      </div>

      <div style={{ borderTop: '1px dashed #d9d9d9', marginTop: 18, paddingTop: 14 }}>
        <Typography.Text strong>دریافت ایمیل (صندوق ورودی با Postfix)</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
          برای دریافت ایمیل، Postfix پیام خام را با این رمز مشترک به نشانی زیر می‌فرستد. ایمیل‌های دریافتی در صفحه‌ی
          «صندوق ایمیل» پیشخوان دیده می‌شوند.
        </Typography.Paragraph>
        <Space direction="vertical" style={{ width: '100%' }} size={8}>
          <Space.Compact style={{ width: '100%' }}>
            <Input dir="ltr" readOnly value="/api/mail/inbound" />
            <Button onClick={() => {
              navigator.clipboard.writeText('/api/mail/inbound').then(() => message.success('نشانی کپی شد')).catch(() => message.error('کپی نشد'));
            }}>کپی نشانی</Button>
          </Space.Compact>
          <Space.Compact style={{ width: '100%' }}>
            <Input dir="ltr" readOnly value={data?.inboundSecret ?? ''} />
            <Button onClick={() => void copySecret()} disabled={!data?.inboundSecret}>کپی رمز</Button>
            <Button danger onClick={() => void rotateSecret()} loading={rotating} disabled={!canEdit}>
              ساخت رمز جدید
            </Button>
          </Space.Compact>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Postfix این رمز را در هدر X-Mail-Secret می‌فرستد. اسکریپت آماده و راهنمای نصب در
            <span dir="ltr"> deploy/postfix/onshop-mail-pipe.sh </span>
            است. با ساخت رمز جدید، رمز قبلی دیگر کار نمی‌کند.
          </Typography.Text>
        </Space>
      </div>
    </Card>
  );
}
