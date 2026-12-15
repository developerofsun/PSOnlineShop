import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, InputNumber, Space, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';

type SmsStatus = {
  username: string;
  hasPassword: boolean;
  baseUrl: string;
  templateId: number;
  codeParameter: string;
  ready: boolean;
  missing: string | null;
};

type Values = {
  username: string;
  password: string;
  baseUrl: string;
  templateId: number | null;
  codeParameter: string;
};

/**
 * Admin → Settings → SMS. Asanak template settings are stored in the database and take effect at once.
 * The password is write-only: an empty box keeps the stored password. The test button sends a real code.
 */
export default function SmsSettingsCard({ canEdit }: { canEdit: boolean }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testPhone, setTestPhone] = useState('');

  const { data } = useQuery({
    queryKey: ['sms-settings'],
    queryFn: () => api.get<SmsStatus>('/api/admin/sms'),
  });

  useEffect(() => {
    if (!data) return;
    form.setFieldsValue({
      username: data.username,
      password: '',
      baseUrl: data.baseUrl,
      templateId: data.templateId || null,
      codeParameter: data.codeParameter,
    });
  }, [data, form]);

  async function onFinish(v: Values) {
    setSaving(true);
    try {
      const next = await api.put<SmsStatus>('/api/admin/sms', {
        'sms.asanak.username': toAscii(v.username ?? '').trim(),
        // undefined = do not send it, so an empty box keeps the stored password
        'sms.asanak.password': v.password?.trim() ? toAscii(v.password).trim() : undefined,
        'sms.asanak.base_url': toAscii(v.baseUrl ?? '').trim(),
        'sms.asanak.template_id': String(v.templateId ?? 0),
        'sms.asanak.code_parameter': toAscii(v.codeParameter ?? '').trim() || 'Code',
      });
      qc.setQueryData(['sms-settings'], next);
      form.setFieldsValue({ password: '' });
      if (next.missing) message.warning(next.missing, 8);
      else message.success('تنظیمات پیامک ذخیره شد');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    const phone = toAscii(testPhone).trim();
    if (!phone) {
      message.error('شماره موبایل برای تست را وارد کنید.');
      return;
    }
    setTesting(true);
    try {
      const res = await api.post<{ sent: boolean; message: string }>('/api/admin/sms/test', { phone });
      message.success(res.message || 'پیامک آزمایشی فرستاده شد.');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'ارسال پیامک آزمایشی ناموفق بود');
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card title="پیامک (آسانک) — کد ورود و ثبت‌نام" style={{ marginBottom: 16 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="ورود و ثبت‌نام با کد پیامکی"
        description="نام کاربری، رمز عبور و شماره قالب پنل آسانک را اینجا وارد کنید. این مقادیر در پایگاه‌داده ذخیره می‌شوند و بدون ری‌استارت سرور اعمال می‌شوند. رمز عبور فقط نوشته می‌شود و دیگر نمایش داده نمی‌شود."
      />

      <Space size={8} wrap style={{ marginBottom: 16 }}>
        <Typography.Text type="secondary">وضعیت:</Typography.Text>
        <Tag color={data?.ready ? 'green' : 'orange'}>{data?.ready ? 'آماده برای ارسال' : 'تنظیمات کامل نیست'}</Tag>
        {!data?.ready && data?.missing && <Typography.Text type="secondary">{data.missing}</Typography.Text>}
      </Space>

      <Form form={form} layout="vertical" onFinish={onFinish} disabled={!canEdit}>
        <Form.Item name="username" label="نام کاربری پنل آسانک" rules={[{ required: true, message: 'نام کاربری را وارد کنید.' }]}>
          <Input dir="ltr" autoComplete="off" placeholder="iranksi" />
        </Form.Item>

        <Form.Item
          name="password"
          label="رمز عبور پنل آسانک"
          extra={
            data?.hasPassword
              ? 'رمز ذخیره شده است. برای تغییر، رمز جدید را وارد کنید؛ خالی گذاشتن این کادر رمز فعلی را نگه می‌دارد.'
              : 'رمز عبور حساب آسانک را وارد کنید.'
          }
          rules={data?.hasPassword ? [] : [{ required: true, message: 'رمز عبور را وارد کنید.' }]}
        >
          <Input.Password dir="ltr" autoComplete="new-password" placeholder={data?.hasPassword ? '•••••••• (ذخیره شده)' : ''} />
        </Form.Item>

        <Form.Item
          name="templateId"
          label="شماره قالب پیامک (Template ID)"
          extra="شماره قالب «کد ورود» که در پنل آسانک ساخته‌اید. قالب باید یک پارامتر برای کد داشته باشد."
          rules={[{ required: true, message: 'شماره قالب را وارد کنید.' }]}
        >
          <InputNumber min={1} precision={0} style={{ width: '100%' }} placeholder="2029" />
        </Form.Item>

        <Form.Item
          name="codeParameter"
          label="نام پارامتر کد در قالب"
          extra="پیش‌فرض Code است. فقط اگر در پنل آسانک نام دیگری برای پارامتر کد گذاشته‌اید تغییر دهید."
        >
          <Input dir="ltr" placeholder="Code" />
        </Form.Item>

        <Form.Item
          name="baseUrl"
          label="آدرس سرویس آسانک"
          extra="معمولاً همین مقدار پیش‌فرض درست است."
        >
          <Input dir="ltr" placeholder="https://panel.asanak.com/webservice/v2rest" />
        </Form.Item>

        <Button type="primary" htmlType="submit" loading={saving} disabled={!canEdit}>
          ذخیره تنظیمات پیامک
        </Button>
      </Form>

      <div style={{ borderTop: '1px dashed #d9d9d9', marginTop: 18, paddingTop: 14 }}>
        <Typography.Text strong>تست ارسال پیامک</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
          ابتدا تنظیمات را ذخیره کنید، سپس شماره موبایل خود را وارد کنید و دکمه‌ی تست را بزنید. یک کد ۶ رقمی واقعی با
          همین قالب برای آن شماره فرستاده می‌شود.
        </Typography.Paragraph>
        <Space wrap>
          <Input
            dir="ltr"
            inputMode="tel"
            placeholder="09123456789"
            style={{ width: 190 }}
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
          />
          <Button onClick={() => void sendTest()} loading={testing} disabled={!canEdit}>
            ارسال پیامک آزمایشی
          </Button>
        </Space>
      </div>
    </Card>
  );
}

/** Persian/Arabic digits to ASCII, so numbers typed with a Persian keyboard are accepted. */
function toAscii(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}
