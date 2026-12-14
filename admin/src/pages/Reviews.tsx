import { CheckOutlined, CloseOutlined, DeleteOutlined, EyeOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Popconfirm, Segmented, Space, Table, Tag, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import { api } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';

type Review = {
  id: number;
  productId: number;
  productName: string | null;
  productSlug: string | null;
  author: string;
  phone: string | null;
  rating: number;
  body: string;
  isApproved: boolean;
  createdAt: string;
};

type Filter = 'pending' | 'approved' | 'all';

/**
 * Customer reviews of products. A review waits here until it is approved (Product page → reviews).
 * The feature itself is switched on or off in Settings → Product reviews.
 */
export default function ReviewsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('pending');

  const { data, isFetching } = useQuery({
    queryKey: ['reviews', filter],
    queryFn: () => api.get<Review[]>(`/api/admin/reviews?status=${filter}`),
  });

  const { data: pending } = useQuery({
    queryKey: ['reviews-pending-count'],
    queryFn: () => api.get<number>('/api/admin/reviews/pending-count'),
  });

  function refresh() {
    void qc.invalidateQueries({ queryKey: ['reviews'] });
    void qc.invalidateQueries({ queryKey: ['reviews-pending-count'] });
  }

  async function setApproval(review: Review, approved: boolean) {
    try {
      await api.put(`/api/admin/reviews/${review.id}/approval`, { approved });
      message.success(approved ? 'نظر تأیید شد و در سایت نمایش داده می‌شود' : 'نظر از سایت برداشته شد');
      refresh();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در تغییر وضعیت');
    }
  }

  async function remove(id: number) {
    try {
      await api.del(`/api/admin/reviews/${id}`);
      message.success('حذف شد');
      refresh();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'خطا در حذف');
    }
  }

  return (
    <>
      <div className="page-title">
        <h1>نظرات محصولات</h1>
      </div>

      <Card
        title={`${formatNumber(pending ?? 0)} نظر در انتظار تأیید`}
        extra={
          <Segmented
            value={filter}
            onChange={(v) => setFilter(v as Filter)}
            options={[
              { value: 'pending', label: 'در انتظار تأیید' },
              { value: 'approved', label: 'تأییدشده' },
              { value: 'all', label: 'همه' },
            ]}
          />
        }
      >
        <Table<Review>
          rowKey="id"
          loading={isFetching}
          dataSource={data ?? []}
          pagination={{ pageSize: 50, showSizeChanger: false }}
          locale={{ emptyText: filter === 'pending' ? 'هیچ نظری در انتظار تأیید نیست.' : 'نظری ثبت نشده است.' }}
          columns={[
            {
              title: 'محصول',
              dataIndex: 'productName',
              width: 200,
              render: (name: string | null, r) =>
                r.productSlug ? (
                  <Typography.Link
                    href={`${import.meta.env.VITE_STOREFRONT_URL ?? 'http://localhost:3000/fa'}/products/${encodeURIComponent(r.productSlug)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {name ?? '—'} <EyeOutlined />
                  </Typography.Link>
                ) : (
                  (name ?? '—')
                ),
            },
            {
              title: 'نویسنده',
              dataIndex: 'author',
              width: 160,
              render: (author: string, r) => (
                <>
                  <div>{author}</div>
                  {r.phone && (
                    <div dir="ltr" style={{ fontSize: 12, color: '#8c8c8c' }}>
                      {r.phone}
                    </div>
                  )}
                </>
              ),
            },
            {
              title: 'امتیاز',
              dataIndex: 'rating',
              width: 80,
              render: (rating: number) => <Tag color={rating >= 4 ? 'green' : rating === 3 ? 'gold' : 'red'}>{formatNumber(rating)} / ۵</Tag>,
            },
            { title: 'متن نظر', dataIndex: 'body', render: (body: string) => <div style={{ whiteSpace: 'pre-line' }}>{body}</div> },
            { title: 'تاریخ', dataIndex: 'createdAt', width: 170, render: (d: string) => formatDate(d) },
            {
              title: 'وضعیت',
              dataIndex: 'isApproved',
              width: 130,
              render: (approved: boolean) =>
                approved ? <Tag color="green">تأییدشده</Tag> : <Tag color="orange">در انتظار تأیید</Tag>,
            },
            {
              title: '',
              width: 110,
              render: (_, r) => (
                <Space>
                  {r.isApproved ? (
                    <Tooltip title="برداشتن از سایت">
                      <Button icon={<CloseOutlined />} onClick={() => setApproval(r, false)} />
                    </Tooltip>
                  ) : (
                    <Tooltip title="تأیید و نمایش در سایت">
                      <Button type="primary" icon={<CheckOutlined />} onClick={() => setApproval(r, true)} />
                    </Tooltip>
                  )}
                  <Popconfirm title="این نظر حذف شود؟" onConfirm={() => remove(r.id)} okText="حذف" cancelText="انصراف">
                    <Button danger type="text" icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
