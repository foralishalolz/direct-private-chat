export type Placement = {
  value: string;
  x: number;
  y: number;
  scope?: 'message' | 'chat';
  target?: string;
  size?: number;
};
export type Placements = Record<string, Placement>;
// Legacy single placements keep their original key. New placements get an
// owner-scoped ID, allowing several independently movable stickers per message.
export const placementKey = (owner: string, stickerId?: string) => (stickerId ? owner + ':' + stickerId : owner);
export const placementOwner = (key: string) => key.split(':', 1)[0];
export const maxPlacementsPerSource = 32;
export const stickerLimit = 20 * 1024 * 1024;
export const chunkSize = 3 * 1024 * 1024;
export const stickerTypes = [
  'image/png',
  'image/webp',
  'image/gif',
  'image/jpeg',
  'image/apng',
  'video/mp4',
  'video/webm',
  'video/quicktime',
];
export type StickerItem = {
  id: string;
  name: string;
  mime: string;
  kind: 'sticker' | 'emoji';
};
export const customStamp = /^[sv]:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const tokenFor = (item: Pick<StickerItem, 'id' | 'mime'>) =>
  (item.mime.startsWith('video/') ? 'v:' : 's:') + item.id;
export const stickerUrl = (token: string) => '/api/stickers?asset=' + token.slice(2);
// Animated compositions share the same small identifier across messages, reactions and Live Draw.
export const pack: Record<string, [string, string, string, string]> = {
  'p:smitten': ['Smitten', '🥰', '🩷', '💜'],
  'p:kiss': ['Kiss', '😘', '💋', '❤️'],
  'p:hug': ['Hug', '🧸', '🫶', '💓'],
  'p:flame': ['On fire', '❤️‍🔥', '🔥', '✨'],
  'p:itgirl': ['Blushing', '🥹', '🎀', '💘'],
  'p:flying': ['Butterflies', '🦋', '💫', '🫧'],
  'p:rose': ['For you', '🌹', '💌', '✨'],
  'p:crush': ['Crush', '😍', '💕', '🩷'],
  'p:night': ['Good night', '🌙', '💤', '⭐'],
  'p:cry': ['Big feelings', '😭', '💧', '🫧'],
  'p:lol': ['LOL', '😂', '💥', '🤣'],
  'p:party': ['Celebrate', '🥳', '🎉', '🎊'],
  'p:secret': ['Secret', '🫣', '🤫', '💗'],
  'p:angel': ['Angel', '😇', '☁️', '✨'],
  'p:devil': ['Mischief', '😈', '💜', '🔥'],
  'p:sparkle': ['Magic', '🪄', '🌟', '✨'],
};
export const isPack = (s: string) => Object.hasOwn(pack, s);
export const isSticker = (s: string) => isPack(s) || customStamp.test(s);
