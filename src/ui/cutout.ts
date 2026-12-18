// All pixels stay in the browser. The worker receives a tiny RGB preview only.
export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function capture(source: HTMLImageElement | HTMLVideoElement) {
  const [w, h] =
    source instanceof HTMLVideoElement
      ? [source.videoWidth, source.videoHeight]
      : [source.naturalWidth, source.naturalHeight];
  if (!w || !h) throw Error('Wait for the preview to finish loading.');
  const ratio = Math.min(1, 1280 / Math.max(w, h));
  const canvas = surface(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export class CutoutSession {
  private worker?: Worker;
  unavailable = false;
  private stop?: () => void;
  close() {
    this.stop?.();
    this.worker?.terminate();
    this.worker = undefined;
  }
  // One job at a time so a batch keeps just one model in memory.
  async mask(source: HTMLCanvasElement, ready?: () => void) {
    const tiny = surface(320, 320);
    const c = tiny.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 320, 320);
    c.drawImage(source, 0, 0, 320, 320);
    const pixels = c.getImageData(0, 0, 320, 320);
    const worker = (this.worker ??= new Worker('/cutout-worker-v1.mjs', { type: 'module' }));
    const matte = await new Promise<Uint8ClampedArray>((resolve, reject) => {
      const end = (reason?: string) => {
        clearTimeout(timer);
        this.stop = undefined;
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (reason) reject(Error(reason));
      };
      const fail = () => {
        this.unavailable = true;
        end('The background tool could not load.');
        this.close();
      };
      const timer = setTimeout(fail, 60000);
      this.stop = () => end('Cancelled');
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (data === 'ready') return ready?.();
        if (data === 'empty') return end('No clear subject found.');
        if (!(data instanceof Uint8ClampedArray) || data.length !== 320 * 320) return fail();
        end();
        resolve(data);
      };
      worker.postMessage(pixels.data);
    });
    for (let p = 0; p < matte.length; p++) pixels.data[p * 4 + 3] = matte[p];
    c.putImageData(pixels, 0, 0);
    const result = surface(source.width, source.height);
    const context = result.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(tiny, 0, 0, source.width, source.height);
    return result;
  }
}

export function composite(target: HTMLCanvasElement, source: HTMLCanvasElement, mask: HTMLCanvasElement) {
  const ctx = target.getContext('2d')!;
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

// Discard empty margins to keep the subject legible in a small reaction.
export async function exportCutout(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, w, h);
  let l = w,
    t = h,
    r = -1,
    b = -1;
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 12) continue;
    const x = i % w,
      y = Math.floor(i / w);
    if (x < l) l = x;
    if (x > r) r = x;
    if (y < t) t = y;
    if (y > b) b = y;
  }
  if (r < l || b < t) throw Error('Restore some of the image before applying.');
  const pad = Math.max(2, Math.round(Math.max(r - l + 1, b - t + 1) * 0.03));
  const result = surface(r - l + 1 + pad * 2, b - t + 1 + pad * 2);
  result.getContext('2d')!.drawImage(canvas, pad - l, pad - t);
  return new Promise<Blob>((resolve, reject) =>
    result.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('Could not create a PNG. Try a smaller photo.'))),
      'image/png',
    ),
  );
}
