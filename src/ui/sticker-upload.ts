import { chunkSize, stickerLimit, stickerTypes, stickerUrl, type StickerItem } from '@/lib/stickers';
export async function libraryRequest<T>(path = '', init?: RequestInit): Promise<T> {
  const response = await fetch('/api/stickers' + path, { cache: 'no-store', ...init });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || 'Sticker library unavailable.');
  return response.json();
}
export async function saveSticker(file: Blob, name: string, kind: StickerItem['kind'], progress?: (n: number) => void) {
  const type = file.type.split(';')[0];
  if (!file.size || file.size > stickerLimit || !stickerTypes.includes(type))
    throw new Error('Choose a supported photo or video up to 20 MB.');
  const q = new URLSearchParams({ name: name.trim(), kind, size: String(file.size) });
  let item: StickerItem | undefined;
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    q.set('offset', String(offset));
    item = await libraryRequest<StickerItem>('?' + q, {
      method: 'POST',
      headers: { 'content-type': type },
      body: file.slice(offset, offset + chunkSize),
    });
    q.set('upload', item.id);
    progress?.(Math.min(100, Math.round(((offset + chunkSize) / file.size) * 100)));
  }
  return item!;
}
export async function copySticker(value: string, mini?: boolean) {
  const r = await fetch(stickerUrl(value));
  if (!r.ok) throw Error('Sticker unavailable.');
  return saveSticker(await r.blob(), mini ? 'Saved emoji' : 'Saved sticker', mini ? 'emoji' : 'sticker');
}
