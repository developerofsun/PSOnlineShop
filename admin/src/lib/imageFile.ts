/** Loads an already uploaded image (e.g. /uploads/abc.webp) as a File so it can be opened in the image editor. */
export async function fileFromImageUrl(url: string): Promise<File> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('تصویر در دسترس نیست. ممکن است حذف شده باشد.');
  const blob = await res.blob();
  const ext = (blob.type.split('/')[1] || 'webp').replace('jpeg', 'jpg');
  const base = url.split('/').pop()?.replace(/\.[^.]+$/, '') || 'image';
  return new File([blob], `${base}.${ext}`, { type: blob.type || 'image/webp' });
}
