// A pair joined with ZWJ stays a single grapheme in modern editors. Older
// clients and plain-text exports still show the two meaningful base emoji.
// Keep this mapping stable so old messages retain their expression.
export const glossFaces =
  '😀 😆 😅 😂 🥲 😊 😇 🙂 😉 😌 😍 🥰 😘 😗 😋 😛 😝 🤪 🤨 🤓 😎 🤩 🥳 😏 😒 😞 😢 🥺 😭 😳 🥵 😈 🙄 😮 🤫 🥹 😃 😄 😁 🙃 😚 😙 🫠 🤭 🫣 🧐 🤔 🤗 😔 😟 😡 😤 🤯 😱 😵‍💫 🥴 😴 🤤 😬 😐 ❤️ 🩷 🧡 💛 💚 💙 💜 🖤 🤍 🩵 💕 💋'.split(
    ' ',
  );
export const glossIndex = new Map(glossFaces.map((glyph, i) => [glyph, i]));
export const duets = [
  ['🥰', '🫂', 'Cheek to cheek', 'cuddle snuggle love hug couple'],
  ['😘', '💌', 'Kiss delivery', 'kiss love valentine heart'],
  ['😚', '😚', 'Double kiss', 'kissing couple smooch lips romance'],
  ['🤗', '💗', 'Heart squeeze', 'cuddle hug love'],
  ['😏', '🫦', 'Lip bite', 'flirt flirty spicy tease smirk hot horny hony'],
  ['😋', '👅', 'Tease', 'tongue flirty hot spicy lick blush horny hony'],
  ['🫣', '😳', 'Caught looking', 'shy peek blush funny embarrassed'],
  ['😈', '👅', 'Little trouble', 'devil tongue cheeky spicy horny hony mischief'],
  ['😂', '💦', 'Can’t breathe', 'funny laugh lol tears'],
  ['🤪', '👅', 'Goofball', 'silly funny tongue crazy playful'],
  ['🤨', '🙄', 'Side eye', 'sassy jealous suspicious funny'],
  ['😗', '🐡', 'Puffy cheeks', 'silly funny pout kiss'],
  ['🥺', '🌹', 'For my favorite', 'date romantic rose flower pleading love sorry'],
  ['😴', '🌙', 'Sweet dreams', 'sleep goodnight good night moon'],
  ['🤭', '💕', 'Butterflies', 'crush hearts giggle laugh shy flirt'],
  ['💗', '❤️', 'Better together', 'couple love valentine hug heart cuddle'],
] as const;
const eyes = ['😊', '😆', '😭', '🥺', '🤓', '😍', '😠', '🙂', '😔', '😎', '😴', '🤩', '🥲', '😉', '😏'];
const mouths = ['😸', '🤤', '😷', '😘', '☺️', '😡', '😐', '☹️', '😲', '🤭', '🤢', '😂', '😁', '😛', '😃'];
const look = [
  'Happy',
  'Squinty',
  'Crying',
  'Sweet',
  'Nerdy',
  'Lovestruck',
  'Grumpy',
  'Chill',
  'Sad',
  'Cool',
  'Sleepy',
  'Starry',
  'Teary',
  'Winking',
  'Cheeky',
];
const lips = [
  'grin',
  'drool',
  'mask',
  'kiss',
  'smile',
  'scowl',
  'poker face',
  'frown',
  'gasp',
  'blush',
  'queasy face',
  'laugh',
  'big grin',
  'tongue',
  'wide smile',
];
export const join = (a: string, b: string) => a + '\u200d' + b;
export type Expression = {
  glyph: string;
  name: string;
  tags: string;
  tile: number;
  kind: 'duet' | 'fun';
  eyes?: number;
  mouth?: number;
};
export const couples: Expression[] = duets.map(([a, b, name, tags], tile) => ({
  glyph: join(a, b),
  name,
  tags,
  tile,
  kind: 'duet',
}));
// All 15 eye styles and 15 mouths from Davis Uche's set, paired without
// repetition. Interleave moods instead of showing 15 copies of one face first.
export const funFaces: Expression[] = Array.from({ length: 225 }, (_, tile) => {
  const eye = (tile * 7 + 5) % 15;
  const mouth = (tile * 11 + Math.floor(tile / 15) + 3) % 15;
  return {
    glyph: join(eyes[eye], mouths[mouth]),
    name: look[eye] + ' ' + lips[mouth],
    tags:
      'davis uche fun face funny ' +
      (mouth === 13 ? 'playful tease silly ' : mouth === 3 ? 'love flirty heart ' : '') +
      (eye === 5 ? 'crush heart love' : ''),
    tile,
    kind: 'fun',
    eyes: eye,
    mouth,
  };
});
export const expressions = [...couples, ...funFaces];
export const expressionMap = new Map(expressions.map((v) => [v.glyph, v]));
export const isExpression = (s: string) => expressionMap.has(s);
export const animationGroups: Record<string, string> = {
  kiss: '😘 😚 😗 😙 💋 💌 🫦 😽',
  cheek: '😋 😛 😜 😝 👅 🤪 😏 🥵 😈 🫠 🤤 😼 🥴 🤭 🫣',
  beat: '🥰 😍 💞 ❤️ 🩷 🧡 💛 💚 💙 💜 🩶 🖤 🤍 🤎 🩵 💖 💓 💗 💕 💘 💝 💟 ❣️ 🫶 🤗 🫂 💏 💑 😻 🌹 🧸 💍 💐',
  laugh: '😂 🤣 😹 😅 😄 😆 😁 😃 😀 🙂 😸 😺 🤡 💀 🙊 🐵',
  blush: '☺️ 😊 😇 🥹 🥺 😳 🤫 😌 🫰 🥲 😉 🌷 🌸 🐰',
  rain: '😭 😿 😢 😥 😰 💔 🥀 😓 😪 🌧️ 💧 💦',
  twinkle: '✨ 🌟 ⭐ 🤩 💫 🌠 🌈 💎 👑 🦄 🪄 🪩 🦋 🌞 🎇',
  flare: '🔥 ❤️‍🔥 😡 🤬 😤 👿 💥 🤯 🧨 🌶️ 😱 🥶 ⚡',
  party: '🥳 🎉 🎊 🎂 🎁 🕺 💃 🍾 🥂 🎶 🎈 🪅 👏 🎵',
  snooze: '😴 🌙 💤 🥱 😪 ☁️ 🛌 🐻 🦥 💤',
  peek: '👀 👻 🙄 😒 🤨 🤔 😮 🤓 🧐 😬 🙈 🤐 😐 🫥 😯 😎 😲 😶 🫡',
  wave: '👋 🙌 🤙 👍 👎 🫶 🤝 ✌️ 👌 🫵 🤞 💪 🤟 🫳 👊 ✋ 🙏',
  roll: '🙃 🌀 😵‍💫 🫨 🐱 🐼 🐶 🌍 🏀 ⚽ 🎲 🍒 🍭 🍓 🍑 🎀 🥑 🔮 🫧',
};
export const motions = new Map<string, string>();
for (const [name, list] of Object.entries(animationGroups))
  for (const g of list.split(' ')) if (!motions.has(g)) motions.set(g, name);
export const animatedGlyphs = Array.from(motions.keys());
const duetMotions = [
  'beat',
  'kiss',
  'kiss',
  'beat',
  'cheek',
  'cheek',
  'blush',
  'flare',
  'laugh',
  'roll',
  'peek',
  'kiss',
  'blush',
  'snooze',
  'blush',
  'beat',
];
const funMotions = [
  'blush',
  'cheek',
  'snooze',
  'kiss',
  'beat',
  'flare',
  'peek',
  'rain',
  'party',
  'blush',
  'roll',
  'laugh',
  'laugh',
  'cheek',
  'twinkle',
];
export function motionFor(g: string) {
  const custom = expressionMap.get(g);
  if (custom) return custom.kind === 'duet' ? duetMotions[custom.tile] : funMotions[custom.mouth!];
  const base = g.replace(/\p{Emoji_Modifier}/gu, '').replace(/\uFE0F$/, '');
  return motions.get(g) || motions.get(base) || motions.get(base + '\uFE0F') || 'float';
}
