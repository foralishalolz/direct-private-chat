export async function saveBannerMedia(blob: Blob, source = false) {
  const res = await fetch('/api/banners' + (source ? '?source=1' : ''), {
    method: 'POST',
    body: blob,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not upload this banner.');
  return data.id as string;
}
export function bannerUrl(owner: string, id: string) {
  return '/api/banners?owner=' + encodeURIComponent(owner) + '&id=' + encodeURIComponent(id);
}
export function paintBanner(canvas: HTMLCanvasElement, img: ImageBitmap, zoom: number, x: number, y: number) {
  const ctx = canvas.getContext('2d')!;
  const scale = Math.max(1200 / img.width, 400 / img.height) * zoom;
  const w = img.width * scale,
    h = img.height * scale;
  canvas.width = 1200;
  canvas.height = 400;
  ctx.fillStyle = '#120a1d';
  ctx.fillRect(0, 0, 1200, 400);
  ctx.drawImage(img, ((1200 - w) * x) / 100, ((400 - h) * y) / 100, w, h);
}
export async function audioSample(source: AudioBuffer, start: number, duration = 30) {
  const count = Math.floor(Math.min(30, duration, source.duration - start) * 22050);
  if (count < 1) throw Error('Choose a different start time.');
  const render = new OfflineAudioContext(1, count, 22050);
  const node = render.createBufferSource();
  node.buffer = source;
  node.connect(render.destination);
  node.start(0, start);
  const raw = (await render.startRendering()).getChannelData(0);
  const array = new ArrayBuffer(44 + 2 * count),
    v = new DataView(array);
  const ascii = (i: number, s: string) => {
    for (const c of s) v.setUint8(i++, c.charCodeAt(0));
  };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + 2 * count, true);
  ascii(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 22050, true);
  v.setUint32(28, 44100, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, 2 * count, true);
  for (let i = 0; i < raw.length; i++)
    v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, raw[i])) * 32767), true);
  return new Blob([array], { type: 'audio/wav' });
}

export async function bannerSource(image: ImageBitmap) {
  const c = document.createElement('canvas');
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  c.width = Math.max(1, Math.round(image.width * scale));
  c.height = Math.max(1, Math.round(image.height * scale));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#120a1d';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(image, 0, 0, c.width, c.height);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(Error('Could not prepare image.'))), 'image/jpeg', 0.9),
  );
}
