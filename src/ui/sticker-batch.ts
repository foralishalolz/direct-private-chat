import { stickerLimit, type StickerItem } from '@/lib/stickers';
import { saveSticker } from './sticker-upload';

const images = new Map(
  Object.entries({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }),
);

export async function importStickers(files: File[], progress: (value: number) => void) {
  const jobs: (() => Promise<File>)[] = [];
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
    jobs.push(read);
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
          return new File([blob], name, { type });
        });
      }
    } catch {
      skipped++;
    } finally {
      await reader.close();
    }
  }
  // Extract only as upload slots become available.
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const read = jobs[next++];
      try {
        const file = await read();
        if (![...images.values()].includes(file.type) || file.size > stickerLimit) throw Error();
        const url = URL.createObjectURL(file);
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
        } finally {
          URL.revokeObjectURL(url);
        }
        const name =
          file.name
            .replace(/\.[^.]+$/, '')
            .trim()
            .slice(0, 40) || 'Sticker';
        saved.push(await saveSticker(file, name, 'sticker', () => {}));
      } catch {
        skipped++;
      }
      progress(Math.round((++done * 100) / jobs.length));
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return { saved, skipped };
}
