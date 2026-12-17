import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Drawer, Empty, Input, Space, Spin, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { api } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';

type InboxItem = {
  id: number;
  from: string;
  to: string;
  cc: string | null;
  subject: string;
  createdAt: string;
  hasHtml: boolean;
  snippet: string;
};

type InboxList = {
  items: InboxItem[];
  total: number;
  page: number;
  pageSize: number;
};

type InboxDetail = {
  id: number;
  from: string;
  to: string;
  cc: string | null;
  subject: string;
  bodyText: string;
  bodyHtml: string | null;
  createdAt: string;
  messageId: string | null;
};

/** Admin → Mail inbox: received mail (saved by POST /api/mail/inbound from local Postfix), newest first. */
export default function MailInboxPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (term) params.set('q', term);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['mail-inbox', page, term],
    queryFn: () => api.get<InboxList>(`/api/admin/mail/inbox?${params.toString()}`),
  });

  const { data: detail, isFetching: loadingDetail } = useQuery({
    queryKey: ['mail-inbox-item', selectedId],
    queryFn: () => api.get<InboxDetail>(`/api/admin/mail/inbox/${selectedId}`),
    enabled: selectedId !== null,
  });

  function onSearch(value: string) {
    setPage(1);
    setTerm(value.trim());
  }

  return (
    <>
      <div className="page-title">
        <h1>صندوق ایمیل</h1>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="ایمیل‌های دریافتی فروشگاه"
        description="ایمیل‌هایی که Postfix سرور با رمز مشترک به فروشگاه می‌فرستد، اینجا ذخیره و نمایش داده می‌شوند. تنظیمات ارسال و دریافت در «تنظیمات ← ایمیل (SMTP)» است."
      />

      <Card
        title={`${formatNumber(data?.total ?? 0)} ایمیل دریافت‌شده`}
        extra={
          <Space wrap>
            <Input.Search
              allowClear
              placeholder="جستجو در فرستنده، گیرنده یا موضوع"
              enterButton={<SearchOutlined />}
              style={{ width: 280 }}
              onSearch={onSearch}
            />
            <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => void refetch()}>
              به‌روزرسانی
            </Button>
          </Space>
        }
      >
        <Table<InboxItem>
          rowKey="id"
          loading={isFetching}
          dataSource={data?.items ?? []}
          onRow={(row) => ({ onClick: () => setSelectedId(row.id), style: { cursor: 'pointer' } })}
          pagination={{
            current: page,
            pageSize: 20,
            total: data?.total ?? 0,
            showSizeChanger: false,
            onChange: setPage,
            showTotal: (total) => `${formatNumber(total)} ایمیل`,
          }}
          columns={[
            {
              title: 'فرستنده',
              dataIndex: 'from',
              width: 220,
              ellipsis: true,
              render: (v: string) => <span dir="ltr">{v || '—'}</span>,
            },
            {
              title: 'موضوع',
              dataIndex: 'subject',
              ellipsis: true,
              render: (v: string, row) => (
                <Space size={6} style={{ maxWidth: '100%' }}>
                  {row.hasHtml && <Tag color="blue">HTML</Tag>}
                  <span>{v || '(بدون موضوع)'}</span>
                </Space>
              ),
            },
            {
              title: 'گیرنده',
              dataIndex: 'to',
              width: 200,
              ellipsis: true,
              responsive: ['lg'],
              render: (v: string) => <span dir="ltr">{v || '—'}</span>,
            },
            {
              title: 'زمان دریافت',
              dataIndex: 'createdAt',
              width: 160,
              render: (v: string) => formatDate(v),
            },
          ]}
        />
      </Card>

      <Drawer
        open={selectedId !== null}
        onClose={() => setSelectedId(null)}
        width={720}
        title="خواندن ایمیل"
        destroyOnClose
      >
        {loadingDetail || !detail ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Spin />
          </div>
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Typography.Title level={5} style={{ marginBottom: 0 }}>
              {detail.subject || '(بدون موضوع)'}
            </Typography.Title>

            <div>
              <Typography.Text type="secondary">فرستنده: </Typography.Text>
              <Typography.Text dir="ltr">{detail.from || '—'}</Typography.Text>
            </div>
            <div>
              <Typography.Text type="secondary">گیرنده: </Typography.Text>
              <Typography.Text dir="ltr">{detail.to || '—'}</Typography.Text>
              {detail.cc && (
                <div>
                  <Typography.Text type="secondary">رونوشت (Cc): </Typography.Text>
                  <Typography.Text dir="ltr">{detail.cc}</Typography.Text>
                </div>
              )}
            </div>
            <div>
              <Typography.Text type="secondary">زمان دریافت: </Typography.Text>
              <Typography.Text>{formatDate(detail.createdAt)}</Typography.Text>
            </div>
            {detail.messageId && (
              <div>
                <Typography.Text type="secondary">Message-ID: </Typography.Text>
                <Typography.Text dir="ltr" style={{ fontSize: 12 }} copyable>
                  {detail.messageId}
                </Typography.Text>
              </div>
            )}

            <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
              {detail.bodyHtml ? (
                <iframe
                  title={`mail-${detail.id}`}
                  sandbox=""
                  srcDoc={detail.bodyHtml}
                  style={{ width: '100%', height: 520, border: '1px solid #f0f0f0', borderRadius: 8, background: '#fff' }}
                />
              ) : detail.bodyText ? (
                <div
                  dir="auto"
                  style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    background: '#fafafa',
                    border: '1px solid #f0f0f0',
                    borderRadius: 8,
                    padding: 12,
                    fontFamily: 'inherit',
                  }}
                >
                  {detail.bodyText}
                </div>
              ) : (
                <Empty description="این ایمیل بدنه‌ی متنی ندارد." />
              )}
            </div>
          </Space>
        )}
      </Drawer>
    </>
  );
}
