import { useQuery } from '@tanstack/react-query';
import { Empty, Modal, Pagination, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Media, Paged } from '../lib/types';

/**
 * Gallery picker for the media library. Every image field can pick an already-uploaded picture instead of
 * uploading a new file. With `multiple`, several pictures can be picked and added together.
 */
export default function MediaLibraryModal({
  open,
  onClose,
  onPick,
  multiple = false,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (urls: string[]) => void;
  multiple?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const { data, isFetching } = useQuery({
    queryKey: ['media', 'gallery', page],
    queryFn: () => api.get<Paged<Media>>(`/api/admin/media?page=${page}&pageSize=24`),
    enabled: open,
  });

  // Each time the picker opens it starts from the first page with nothing picked.
  useEffect(() => {
    if (open) {
      setPage(1);
      setSelected([]);
    }
  }, [open]);

  function pick(url: string) {
    if (multiple) {
      setSelected((prev) => (prev.includes(url) ? prev.filter((x) => x !== url) : [...prev, url]));
    } else {
      onPick([url]);
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={860}
      title="انتخاب تصویر از کتابخانه رسانه"
      okText={multiple ? `افزودن ${selected.length} تصویر` : 'انتخاب'}
      okButtonProps={{ style: multiple ? undefined : { display: 'none' }, disabled: multiple && selected.length === 0 }}
      cancelText="بستن"
      onOk={() => {
        if (multiple && selected.length) {
          onPick(selected);
          onClose();
        }
      }}
    >
      {isFetching && !data ? (
        <div style={{ display: 'grid', placeItems: 'center', height: 180 }}>
          <Spin />
        </div>
      ) : data && data.items.length === 0 ? (
        <Empty description="هنوز تصویری در کتابخانه رسانه نیست. ابتدا یک تصویر آپلود کنید." />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
            {data?.items.map((m) => {
              const on = selected.includes(m.url);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => pick(m.url)}
                  title={m.originalName}
                  style={{
                    padding: 0,
                    border: on ? '3px solid #1677ff' : '1px solid #e5e7eb',
                    borderRadius: 8,
                    overflow: 'hidden',
                    background: '#f5f5f5',
                    cursor: 'pointer',
                    aspectRatio: '1 / 1',
                  }}
                >
                  <img
                    src={m.url}
                    alt={m.originalName}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </button>
              );
            })}
          </div>
          {data && data.total > data.pageSize && (
            <Pagination
              style={{ marginTop: 16, textAlign: 'center' }}
              current={page}
              pageSize={data.pageSize}
              total={data.total}
              onChange={setPage}
              showSizeChanger={false}
            />
          )}
        </>
      )}
    </Modal>
  );
}
