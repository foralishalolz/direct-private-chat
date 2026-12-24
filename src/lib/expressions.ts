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
  kind: 'duet' | 'fun' | 'extra' | 'pair' | 'charm' | 'moment';
  accent?: string;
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
// New faces use the original artwork as independently animated layers.
// Never assign another meaning to an existing joined pair.
const scenes = [
  ['😘', '😳', 'Kiss and blush', '💗', 'smooch'],
  ['😊', '😊', 'Matching smiles', '💕', 'snuggle'],
  ['😍', '🥰', 'Love at first sight', '❤️', 'beat'],
  ['🥰', '😴', 'Midnight cuddle', '🌙', 'dream'],
  ['😴', '😴', 'Sleepover', '💤', 'dream'],
  ['😂', '😂', 'Inside joke', '💧', 'laugh'],
  ['🥺', '🥹', 'Miss you', '💔', 'rain'],
  ['😚', '🥰', 'Good morning kiss', '☀️', 'kiss'],
  ['😇', '😈', 'Good influence', '💜', 'jiggle'],
  ['🤪', '🤪', 'Two weirdos', '⭐', 'roll'],
  ['😏', '😉', 'Secret glance', '✨', 'peek'],
  ['🤗', '🥺', 'Here for you', '🩷', 'snuggle'],
  ['🤭', '😳', 'Gossip partners', '💬', 'blush'],
  ['😌', '🥰', 'My safe place', '🤍', 'snuggle'],
  ['😡', '😚', 'Make up kiss', '💋', 'kiss'],
  ['😉', '😏', 'Partners in crime', '🔥', 'cheek'],
  ['😎', '😎', 'Cool kids', '☀️', 'groove'],
  ['🤩', '🤩', 'Star crossed', '💫', 'twinkle'],
  ['🤓', '🤓', 'Study date', '📚', 'peek'],
  ['🥳', '🥳', 'Dance partners', '🎵', 'groove'],
  ['🤗', '🤗', 'Long distance hug', '🌍', 'snuggle'],
  ['😭', '😭', 'Cry together', '💧', 'rain'],
  ['😒', '🙄', 'Same opinion', '💅', 'peek'],
  ['😋', '😋', 'Ice cream date', '🍦', 'sip'],
  ['😚', '😙', 'Meet halfway', '💕', 'smooch'],
  ['🥹', '🥹', 'Happy tears', '💞', 'blush'],
  ['🥺', '🥺', 'Pretty please', '🌷', 'bloom'],
  ['😌', '😌', 'Quiet moments', '🌙', 'dream'],
  ['🤔', '🤨', 'Double take', '❔', 'peek'],
  ['😈', '😈', 'Double trouble', '🔥', 'flare'],
  ['🤭', '🤭', 'Trying not to laugh', '✨', 'jiggle'],
  ['🥰', '🥰', 'Soulmates', '💞', 'beat'],
  ['😘', '😘', 'Kisses for two', '💋', 'kiss'],
  ['😳', '😳', 'Awkward silence', '💦', 'blush'],
  ['😇', '😇', 'Two angels', '🪽', 'hop'],
  ['😋', '😛', 'Pizza date', '🍕', 'jiggle'],
  ['😜', '😉', 'Play fight', '⚡', 'cheek'],
  ['😉', '😊', 'First crush', '🌹', 'bloom'],
  ['🥰', '🥹', 'You and me', '💍', 'twinkle'],
  ['😚', '😴', 'Goodnight kiss', '⭐', 'smooch'],
];
export const pairsInMotion: Expression[] = scenes.map(([a, b, name, accent, motion], tile) => ({
  glyph: join(a, b),
  name,
  accent,
  motion,
  tile,
  tags: 'couples duo date love animated',
  kind: 'pair',
}));
const details = [
  ['🥰', '🌷', 'Tulip crush', 'bloom'],
  ['😎', '👑', 'Royal mood', 'twinkle'],
  ['😁', '✌️', 'Peace out', 'wave'],
  ['🙃', '💔', 'Totally fine', 'roll'],
  ['😊', '🌞', 'Morning sunshine', 'bloom'],
  ['😘', '🌹', 'Rose kiss', 'smooch'],
  ['😴', '☕', 'Need coffee', 'sip'],
  ['😏', '🔥', 'Hot take', 'flare'],
  ['🥺', '🎀', 'Soft spot', 'blush'],
  ['😳', '💌', 'Love letter', 'beat'],
  ['🥳', '🎂', 'Birthday wish', 'party'],
  ['🤩', '🎤', 'Karaoke', 'groove'],
  ['😭', '🥀', 'Heartbreak', 'rain'],
  ['😡', '💢', 'Fuming', 'flare'],
  ['😂', '💀', 'I am dead', 'laugh'],
  ['😒', '☕', 'Spill the tea', 'sip'],
  ['🤔', '💡', 'Bright idea', 'twinkle'],
  ['🥹', '🦋', 'Flutter', 'hop'],
  ['🥵', '🌶️', 'Too spicy', 'flare'],
  ['😱', '👻', 'Jump scare', 'jiggle'],
  ['😤', '💪', 'Gym time', 'wave'],
  ['😔', '🌧️', 'Rainy mood', 'drizzle'],
  ['😜', '🍭', 'Sugar rush', 'roll'],
  ['🥰', '🧸', 'Cuddle buddy', 'snuggle'],
  ['🤓', '💻', 'Locked in', 'peek'],
  ['🤪', '🎮', 'Game night', 'groove'],
  ['😇', '🦋', 'Angel wings', 'hop'],
  ['😊', '🍀', 'Lucky you', 'bloom'],
  ['😈', '🌹', 'Dangerous crush', 'cheek'],
  ['🙄', '💅', 'Unimpressed', 'peek'],
  ['😮', '🍿', 'Plot twist', 'jiggle'],
  ['😌', '🎧', 'Headphones on', 'groove'],
  ['🥲', '🫶', 'Thank you', 'beat'],
  ['🤫', '🔒', 'Secret keeper', 'peek'],
  ['😆', '🎉', 'Big win', 'party'],
  ['😞', '🩹', 'Healing', 'snuggle'],
  ['😚', '🩷', 'Pink kiss', 'kiss'],
  ['😋', '🍓', 'Strawberry sweet', 'sip'],
  ['😴', '☁️', 'Daydream', 'dream'],
  ['😍', '💎', 'Precious', 'twinkle'],
];
export const charms: Expression[] = details.map(([a, b, name, motion], tile) => ({
  glyph: join(a, b),
  name,
  motion,
  tile,
  tags: 'animated charm',
  kind: 'charm',
}));
// Hand-designed paired scenes share a sheet with sixteen tiles each. Codes
// are append-only, so a message sent with any older expression stays unchanged.
const moments = [
  ['🤗', '❤️', 'Heart embrace', 'hug squeeze cuddle', 'snuggle'],
  ['😘', '😌', 'Nose kiss', 'kiss shy sweet', 'smooch'],
  ['🥺', '💐', 'Roses for you', 'flowers bouquet roses date', 'bloom'],
  ['🥰', '🧣', 'Wrapped together', 'scarf winter cozy', 'snuggle'],
  ['😋', '😳', 'Cheek nibble', 'bite playful tease shy', 'cheek'],
  ['🥰', '🧋', 'Boba for two', 'milk tea drink date', 'sip'],
  ['😴', '🛏️', 'Pillow partners', 'sleep bedtime night', 'dream'],
  ['😊', '🎀', 'Matching bows', 'ribbon sweetheart pink', 'beat'],
  ['😳', '😈', 'Devilish kiss', 'surprise cheeky horns purple', 'smooch'],
  ['😗', '🫧', 'Bubblegum kiss', 'gum blowing bubble', 'kiss'],
  ['🐈', '🤍', 'Kitten love', 'black white cats cuddling', 'snuggle'],
  ['🧸', '💞', 'Teddy sweethearts', 'bear nose plush cuddle', 'beat'],
  ['😡', '😘', 'Kiss the grump', 'angry sulky forgiveness', 'smooch'],
  ['🤣', '😂', 'Laughing together', 'tears of joy funny', 'laugh'],
  ['😴', '💜', 'Cozy blanket', 'sleepy moon night', 'dream'],
  ['🤩', '🥰', 'Starry love', 'stars heart joy', 'twinkle'],
  ['🎧', '😘', 'Listening together', 'headphones song music', 'groove'],
  ['☔', '🥰', 'Rainy day date', 'rain umbrella shelter', 'drizzle'],
  ['🍓', '😘', 'Sharing a strawberry', 'fruit bite sweet', 'kiss'],
  ['🍜', '🥰', 'Ramen for two', 'noodles dinner bowl', 'sip'],
  ['😢', '🤗', 'Comfort cuddle', 'sad cry comfort pat', 'snuggle'],
  ['😒', '😏', 'Jealous sweetheart', 'side eye sassy teasing', 'peek'],
  ['🤞', '🥰', 'Pinky promise', 'promise hands loyalty', 'beat'],
  ['🫶', '😊', 'Heart in our hands', 'sweet hand holding', 'beat'],
  ['🐰', '🐇', 'Little bunny boop', 'rabbits kiss plush', 'hop'],
  ['🐧', '🐧', 'Penguin partners', 'earmuffs winter cuddles', 'snuggle'],
  ['🌞', '🌛', 'Day and night love', 'sun crescent moon', 'dream'],
  ['💗', '💜', 'Heart to heart', 'pink violet hearts', 'beat'],
  ['🧁', '🥰', 'Cupcake date', 'cake dessert share', 'sip'],
  ['😴', '😊', 'Sleeping on you', 'tired shoulder rest', 'snooze'],
  ['📱', '😘', 'Long distance kiss', 'phone texting miss you', 'smooch'],
  ['🧣', '😘', 'Winter warmers', 'warm scarves laughing together', 'snuggle'],
];
export const coupleMoments: Expression[] = moments.map(([a, b, name, tags, motion], tile) => ({
  glyph: join(a, b),
  name,
  tags: 'couples love romantic duo animated ' + tags,
  tile,
  motion,
  kind: 'moment',
}));
export const expressions = [...couples, ...newFaces, ...funFaces, ...pairsInMotion, ...charms, ...coupleMoments];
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
