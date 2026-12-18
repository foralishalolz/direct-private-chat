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
  ['😘', '🥹', 'Forehead kiss', 'forehead kiss foreheadkiss caring sweet comfort gentle love', 'snuggle'],
  ['😴', '🫂', 'Blanket burrito', 'sleep sleepy blanket snuggle cuddle bed good night goodnight love', 'dream'],
  ['😛', '🤏', 'Cheek pinch', 'squish squeeze pinch tease mischief cute playful', 'hop'],
  ['🌹', '🥰', 'First date', 'crush rose flowers gift date romance love', 'bloom'],
  ['👅', '😳', 'Cheek lick', 'lick tongue blush spicy flirty hot funny tease', 'cheek'],
  ['😝', '😜', 'Silly together', 'goofy silly double tongue funny duo', 'jiggle'],
  ['😈', '😇', 'Opposites attract', 'angel and devil devilish mischievous flirty evil good', 'jiggle'],
  ['💋', '🥰', 'Kiss attack', 'smooch lipstick kisses love cheeks', 'smooch'],
  ['🍜', '😘', 'Noodle date', 'ramen food dinner share spaghetti kiss', 'sip'],
  ['🎧', '🥰', 'Our song', 'shared headphones music listening date song', 'groove'],
  ['☔', '🫂', 'Under one umbrella', 'rain rainy together date snuggle hug', 'drizzle'],
  ['🫶', '🥰', 'Our little heart', 'love hands heart together', 'snuggle'],
  ['🐰', '🐰', 'Bunny kisses', 'bunnies rabbits nose boop love kiss', 'hop'],
  ['🐈', '🐱', 'Cat cuddles', 'cats kittens kitty cuddle snuggle black white love', 'snuggle'],
  ['🧸', '🧸', 'Bear hugs', 'teddy bears heart hug love cuddle', 'snuggle'],
  ['🌞', '🌙', 'Sun and moon', 'day night sunshine moonlight eclipse goodnight', 'dream'],
] as const;
const extras = [
  ['😏', '🤲', 'Evil plan', 'scheme scheming plotting smirk sneaky funny', 'jiggle'],
  ['🥺', '👉', 'Kinda shy', 'shy fingers cute please awkward', 'blush'],
  ['🥹', '💗', 'Handle with care', 'pleading soft heart cry love emotional', 'snuggle'],
  ['🙄', '🧋', 'Boba side eye', 'judging tea gossip shade drink sip', 'sip'],
  ['🥹', '💐', 'Just because', 'tulip bouquet date flowers gift for you', 'bloom'],
  ['😊', '🫰', 'Tiny love', 'finger heart kpop cute love', 'beat'],
  ['😉', '💋', 'Signed with a kiss', 'lipstick mark wink flirty love kiss', 'smooch'],
  ['😈', '😍', 'Devil crush', 'horns flirty love tongue heart eyes purple spicy', 'flare'],
  ['🙄', '🍿', 'Here for the drama', 'popcorn movie gossip funny tea waiting', 'sip'],
  ['😂', '🧻', 'Laughing too hard', 'tissue crying tears laugh wheeze lol', 'laugh'],
  ['🤓', '☝️', 'Well actually', 'nerd um actually glasses finger lecture meme', 'peek'],
  ['😎', '🥥', 'Do not disturb', 'vacation beach unbothered coconut sunglasses', 'sip'],
  ['😴', '🧥', 'Hoodie nap', 'sleep cozy blanket bedtime goodnight', 'dream'],
  ['😤', '🐰', 'Bunny pout', 'mad grumpy bunny pink angry sulk', 'hop'],
  ['🧸', '💗', 'Bear with me', 'teddy bear hoodie cute love hug', 'snuggle'],
  ['🥰', '📱', 'Late night call', 'phone miss you long distance call love', 'groove'],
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
  kind: 'duet' | 'fun' | 'extra';
  motion?: string;
  eyes?: number;
  mouth?: number;
};
export const couples: Expression[] = duets.map(([a, b, name, tags, motion], tile) => ({
  glyph: join(a, b),
  name,
  tags,
  tile,
  kind: 'duet',
  motion,
}));
export const newFaces: Expression[] = extras.map(([a, b, name, tags, motion], tile) => ({
  glyph: join(a, b),
  name,
  tags,
  motion,
  tile,
  kind: 'extra',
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
export const expressions = [...couples, ...newFaces, ...funFaces];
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
  snuggle: '💞 🫶 🫂 🦦 🐨 🐹 🐭 🐻‍❄️ 🐈 🐕 🐩 🐾 🦊 🐣 🦔 🐧 🪺 🐥 🐤 🫀 ❤️‍🩹',
  dream: '🛏️ 🌝 🌚 🌛 🌜 🌕 🌖 🌗 🌘 🌑 🌒 🌓 🌔 🪐 🌌 🌃 🌉 🌆 🕯️ 🛸 🌫️ 🥱',
  hop: '🐇 🐸 🐒 🐝 🐞 🐿️ 🦘 🐢 🦖 🐉 🦎 🐬 🦭 🦜 🦆 🦉 🐷 🐮 🐯 🦁 🐔 🐘 🐑 🐏 🐐 🥎 🏐 🏈 🎾 🏓 🏸 🛹',
  bloom: '🌼 🌻 🌺 🪷 🪻 🏵️ 💮 🪴 🌱 🌿 🍀 ☘️ 🌳 🌴 🌵 🌾 🪸 🍁 🍂 🍃 🌲 🪵 🍄 🪹 🪶 🦚 🐚 🪲',
  jiggle:
    '🫣 😵 🤕 🤒 🤧 🫤 🤢 🤮 🤥 🥸 🫢 🥶 😖 😣 😫 😩 😝 🧠 👽 🤖 👾 👹 👺 🤠 🐙 🦑 🦀 🐡 🪼 🍕 🍔 🍩 🍪 🧁 🍮 🍰 🍫 🥐 🧇 🌮 🥨 🍟 🎮 🕹️',
  smooch: '👄 👩‍❤️‍👨 👩‍❤️‍👩 👨‍❤️‍👨 👩‍❤️‍💋‍👨 👨‍❤️‍💋‍👨 👩‍❤️‍💋‍👩 🧑‍🤝‍🧑 👫 👭 👬 💒 💐',
  sip: '☕ 🍵 🍺 🍻 🍷 🥃 🍹 🍸 🥤 🧃 🧋 🥛 🥥 🫖 🍶 🧉 🍦 🍨 🍧 🍿 🍜 🥣 🍲 🍝 🥢',
  groove: '🎧 🎼 🎤 🎸 🎹 🎷 🎺 🎻 🥁 🪘 🪕 🪗 🪇 🪈 📻 💿 📀 🎙️ 📱 ☎️ 🎬 🎭 🕴️ 🩰 🛼 🤸 🏄 🤹 🏆 🎯',
  drizzle: '☔ 🌦️ ⛈️ 🌩️ ☂️ 🌂 🌨️ ❄️ 💨 🌪️ ☃️ ⛄ 🌊 🛟 🚿 🛀 🐳 🐋 🦈 🐟 🐠 🐊 🏝️ ⛵ 🏊 🚣',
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
  if (custom?.motion) return custom.motion;
  if (custom) return custom.kind === 'duet' ? duetMotions[custom.tile] : funMotions[custom.mouth!];
  const base = g.replace(/\p{Emoji_Modifier}/gu, '').replace(/\uFE0F$/, '');
  return motions.get(g) || motions.get(base) || motions.get(base + '\uFE0F') || 'float';
}
