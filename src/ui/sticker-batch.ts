import { chunkSize, stickerTypes, stickerLimit, type StickerItem } from '@/lib/stickers';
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
