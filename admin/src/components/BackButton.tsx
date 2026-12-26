import { ArrowRightOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';

/**
 * Back button for pages that open from a list (product edit, page edit...).
 * It returns to the previous page. When the page was opened from a link or after a reload
 * there is no previous admin page in history, so it opens `to` (the list page) instead.
 */
export default function BackButton({ to, label = 'بازگشت' }: { to: string; label?: string }) {
  const nav = useNavigate();
  function goBack() {
    // React Router stores the history index in history.state.idx; 0 means this is the first admin entry.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) nav(-1);
    else nav(to, { replace: true });
  }
  return (
    <Button icon={<ArrowRightOutlined />} onClick={goBack}>
      {label}
    </Button>
  );
}
