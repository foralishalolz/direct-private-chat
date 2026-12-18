import { chunkSize, stickerTypes, stickerLimit, type StickerItem } from '@/lib/stickers';
import { capture, composite, CutoutSession, exportCutout, surface } from './cutout';
import { libraryRequest, saveSticker } from './sticker-upload';

const images = new Map(
  Object.entries({
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    apng: 'image/apng',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
  }),
);

export async function importStickers(
  files: File[],
  progress: (value: number) => void,
  kind: StickerItem['kind'] = 'sticker',
  cutouts = false,
) {
  const jobs: { size: number; read: () => Promise<File> }[] = [];
  const saved: StickerItem[] = [];
  let skipped = 0,
    bytes = 0,
    done = 0;
  function queue(size: number, read: () => Promise<File>) {
    if (!size || size > stickerLimit || jobs.length >= 500 || bytes + size > 512 * 1024 ** 2) {
      skipped++;
      return;
    }
    bytes += size;
    jobs.push({ size, read });
  }
  for (const file of files) {
    if (!/\.zip$/i.test(file.name)) {
      queue(file.size, async () => file);
      continue;
    }
    const { ZipReader, BlobReader, BlobWriter } = await import('@zip.js/zip.js');
    const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
    try {
      let count = 0;
      for await (const entry of reader.getEntriesGenerator()) {
        if (++count > 5000) {
          skipped++;
          break;
        }
        if (entry.directory || /(^|\/)(\.|__MACOSX\/)/.test(entry.filename)) continue;
        const name = entry.filename.split('/').pop()!;
        const type = images.get(name.split('.').pop()!.toLowerCase());
        if (!type || entry.encrypted) {
          skipped++;
          continue;
        }
        queue(entry.uncompressedSize, async () => {
          const blob = await entry.getData(new BlobWriter(type), { checkSignature: true });
          if (blob.size !== entry.uncompressedSize) throw Error();
          return new File([blob], name, { type });
        });
      }
    } catch {
      skipped++;
    } finally {
      await reader.close();
    }
  }

  // Cutouts are larger than the inputs in some cases. Send each PNG in
  // chunks and reuse one worker sequentially to bound memory on phones.
  if (cutouts) {
    const session = new CutoutSession();
    try {
      for (const job of jobs) {
        try {
          const file = await job.read();
          if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error();
          // APNG carries acTL before IDAT. Animated WebP sets bit 1 of VP8X.
          if (file.type !== 'image/jpeg') {
            const raw = new Uint8Array(await file.arrayBuffer());
            if (file.type === 'image/webp' && raw[12] === 86 && raw[15] === 88 && raw[20] & 2) throw Error();
            if (file.type === 'image/png') {
              const view = new DataView(raw.buffer);
              for (let i = 8; i + 12 <= raw.length; i += view.getUint32(i) + 12) {
                const tag = view.getUint32(i + 4);
                if (tag === 0x6163544c) throw Error();
                if (tag === 0x49444154) break;
              }
            }
          }
          const img = new Image();
          img.src = URL.createObjectURL(file);
          try {
            await img.decode();
            const original = capture(img);
            const target = surface(original.width, original.height);
            composite(target, original, await session.mask(original));
            const blob = await exportCutout(target);
            saved.push(
              await saveSticker(
                blob,
                file.name
                  .replace(/\.[^.]+$/, '')
                  .trim()
                  .slice(0, 40) || 'Cutout',
                kind,
              ),
            );
          } finally {
            URL.revokeObjectURL(img.src);
          }
        } catch {
          skipped++;
        }
        if (session.unavailable) {
          skipped += jobs.length - done - 1;
          progress(100);
          break;
        }
        progress(Math.round((++done * 100) / jobs.length));
      }
    } finally {
      session.close();
    }
    return { saved, skipped };
  }
  // Batch small assets in one multipart request. Larger files still use chunked uploads.
  // Limit concurrent extraction so large archives don't exhaust mobile memory.
  const groups: (typeof jobs)[] = [];
  let current: typeof jobs = [],
    sum = 0;
  for (const job of jobs) {
    if (current.length && (current.length >= 24 || sum + job.size > chunkSize - 32768)) {
      groups.push(current);
      current = [];
      sum = 0;
    }
    current.push(job);
    sum += job.size;
  }
  if (current.length) groups.push(current);
  let next = 0;
  async function worker() {
    while (next < groups.length) {
      const batch = groups[next++],
        files: File[] = [];
      for (const job of batch) {
        try {
          const file = await job.read();
          if (!stickerTypes.includes(file.type) || !file.size || file.size > stickerLimit) throw Error();
          if (file.type.startsWith('image/')) {
            const url = URL.createObjectURL(file);
            try {
              const img = new Image();
              img.src = url;
              await img.decode();
            } finally {
              URL.revokeObjectURL(url);
            }
          }
          files.push(file);
        } catch {
          skipped++;
        }
      }
      try {
        if (files.length === 1) {
          const f = files[0];
          saved.push(
            await saveSticker(
              f,
              f.name
                .replace(/\.[^.]+$/, '')
                .trim()
                .slice(0, 40) || 'Sticker',
              kind,
            ),
          );
        } else if (files.length) {
          const form = new FormData();
          for (const f of files) form.append('sticker', f, f.name.slice(-150));
          const result = await libraryRequest<{ saved: StickerItem[]; skipped: number }>('?batch=1&kind=' + kind, {
            method: 'POST',
            body: form,
          });
          saved.push(...result.saved);
          skipped += result.skipped;
        }
      } catch {
        skipped += files.length;
      }
      done += batch.length;
      progress(Math.round((done * 100) / jobs.length));
    }
  }
  await Promise.all([worker(), worker()]);
  return { saved, skipped };
}
