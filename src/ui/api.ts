export class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
    public status?: number,
  ) {
    super(message);
  }
}
export function lostAuth() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('bitchat:reconnect'));
}
export async function request<T>(route: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  signal ??= AbortSignal.timeout(15000);
  const r = await fetch(
    '/api/' + route,
    body === undefined
      ? { cache: 'no-store', signal }
      : {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  const data = await r.json().catch(() => {
    throw new ApiError('The server is unavailable. Try again shortly.', 'NETWORK_RESPONSE', r.ok ? 503 : r.status);
  });
  if (!data || typeof data !== 'object')
    throw new ApiError('Invalid server response. Please retry.', 'NETWORK_RESPONSE', r.ok ? 503 : r.status);
  if (!r.ok) {
    if (data.code === 'AUTH_REQUIRED') lostAuth();
    throw new ApiError(data.error || 'Could not connect.', data.code, r.status);
  }
  return data;
}
export async function upload(
  file: Blob,
  peer?: string,
  once = false,
  share = false,
  prepared = false,
  instant = false,
  group?: string,
) {
  let content = file;
  if (!prepared && file.type.startsWith('image/')) {
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas'),
      k = Math.min(1, (share ? 1500 : 1600) / Math.max(image.width, image.height));
    canvas.width = Math.round(k * image.width);
    canvas.height = Math.round(k * image.height);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    content = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(Error('Could not open this photo.'))), 'image/jpeg', 0.87),
    );
  }
  if (content.size > 20 * 1024 * 1024) throw Error('Choose a file smaller than 20 MB.');
  const q = new URLSearchParams();
  if (peer) q.set('peer', peer);
  if (group) q.set('group', group);
  if (instant) q.set('instant', '1');
  if (once) q.set('once', '1');
  if (share) q.set('share', '1');
  const partSize = 3 * 1024 * 1024;
  if (content.size > partSize) {
    q.set('total', String(content.size));
    let id = '';
    for (let pos = 0; pos < content.size; pos += partSize) {
      q.set('offset', String(pos));
      if (id) q.set('upload', id);
      const response = await fetch('/api/media?' + q, {
        method: 'POST',
        body: content.slice(pos, pos + partSize, content.type),
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) lostAuth();
      if (!response.ok || !result?.id) throw Error(result?.error || 'Upload interrupted. Please retry.');
      id = result.id;
    }
    return '/api/media/' + id;
  }
  const r = await fetch('/api/media?' + q, { method: 'POST', body: content });
  if (r.status === 413) throw Error('This server limits upload size. Choose a smaller file.');
  const data = await r.json().catch(() => {
    throw new ApiError('The server is unavailable. Try again shortly.', undefined, r.status);
  });
  if (!r.ok) {
    if (data.code === 'AUTH_REQUIRED') lostAuth();
    throw new ApiError(data.error || 'Upload failed.', data.code, r.status);
  }
  return data.url as string;
}
export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
