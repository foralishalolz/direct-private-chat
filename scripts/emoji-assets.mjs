import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import rgi from '@unicode/unicode-17.0.0/Sequence_Property/RGI_Emoji/index.mjs';
const metadata = createRequire(import.meta.url)('unicode-emoji-json/data-by-emoji.json');
const folder = 'public/emoji-art';
mkdirSync(folder, { recursive: true });
const catalog = JSON.parse(readFileSync('public/media/emoji-v16.json', 'utf8'));
const groups = {
  'Smileys & Emotion': 'Faces',
  'People & Body': 'People',
  'Animals & Nature': 'Nature',
  'Food & Drink': 'Food',
  'Travel & Places': 'Travel',
  Activities: 'Fun',
  Objects: 'Objects',
  Symbols: 'Symbols',
  Flags: 'Flags',
};
const love =
  '🫶 🥰 😍 😘 🫠 💋 💌 🫂 💏 ❤️‍🔥 ❤️‍🩹 🩷 💜 ❤️ 💖 💗 💓 💕 💞 💘 💝 💟 ❣️ 🥹 🌹 🥀 🌷 💐 🎀 🦋 💫 ✨ 🌙 💍 🧸 🍒 🍓 🥂 🪷 🕊️ 🦢 💑 👩‍❤️‍💋‍👩 👨‍❤️‍💋‍👨 👩‍❤️‍💋‍👨 👩‍❤️‍👩 👨‍❤️‍👨 👩‍❤️‍👨'.split(
    ' ',
  );
const existing = new Map(
  Object.values(catalog)
    .flat()
    .map((entry) => [entry[0], entry]),
);
catalog.Love = [...new Set([...love, ...catalog.Love.map((e) => e[0])])].map(
  (c) => existing.get(c) ?? [c, metadata[c]?.name || 'love'],
);
const known = new Set(
  Object.values(catalog)
    .flat()
    .flatMap(([code, , tones]) => [code, ...(tones || [])]),
);
catalog.Tones = [];
for (const code of rgi) {
  if (known.has(code)) continue;
  const data = metadata[code];
  const bare = code.replace(/\p{Emoji_Modifier}/gu, '');
  const group = data ? groups[data.group] : 'Tones';
  const name = data?.name || (metadata[bare]?.name || metadata[bare + '️']?.name || 'couple hands') + ' skin tones';
  catalog[group].push([code, name.toLowerCase()]);
  known.add(code);
}
const standard = new Set(rgi);
for (const code of known) {
  if (!standard.has(code)) throw new Error('Invalid emoji in keyboard: ' + code);
}
writeFileSync(folder + '/keyboard.json', JSON.stringify(catalog));
// Consecutive glyphs share a sprite page. A chat only downloads the pages it actually displays.
const base = 'node_modules/@lobehub/fluent-emoji-3d/assets/';
const byCode = new Map(
  readdirSync(base)
    .filter((n) => n.endsWith('.webp'))
    .sort()
    .map((n) => [
      String.fromCodePoint(
        ...n
          .slice(0, -5)
          .split('-')
          .map((k) => parseInt(k, 16)),
      ),
      n,
    ]),
);
// Keep tile addresses stable when correcting a name, tone or category.
const previous = JSON.parse(readFileSync('src/lib/emoji-art.json','utf8'));
if (previous.some(code=>!byCode.has(code))) throw Error('Missing previously published emoji art');
const order = [
  ...new Set([
    ...previous,
    ...love,
    ...'😂 😮 😢 🔥 👍'.split(' '),
    ...Object.values(catalog)
      .flat()
      .map((entry) => entry[0]),
    ...byCode.keys(),
  ]),
].filter((c) => byCode.has(c));
writeFileSync('src/lib/emoji-art.json', JSON.stringify(order) + '\n');
const size = 96;
for (let start = 0; start < order.length; start += 64) {
  const target = folder + '/v1-' + start / 64 + '.webp';
  if (existsSync(target) && start+64<=previous.length) continue;
  const tiles = await Promise.all(
    order.slice(start, start + 64).map(async (code, i) => ({
      input: await sharp(base + byCode.get(code))
        .resize(size, size, { fit: 'contain', background: '#0000' })
        .png()
        .toBuffer(),
      left: (i % 8) * size,
      top: Math.floor(i / 8) * size,
    })),
  );
  await sharp({ create: { width: size * 8, height: size * 8, channels: 4, background: '#0000' } })
    .composite(tiles)
    .webp({ quality: 89 })
    .toFile(target);
}
console.log(order.length, '3D glyphs,', rgi.length, 'Unicode emoji and variants');
