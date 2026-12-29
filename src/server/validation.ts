import { isExpression } from '@/lib/expressions';
import emojiRegex from 'emoji-regex';
import { isSticker } from '@/lib/stickers';
import { z } from 'zod';
import { themes, typefaces, brushNames, bubbleEffects, fonts, screenEffects } from '@/lib/model';
import { HttpError } from './access';

export function valid<T>(s: z.ZodType<T>, input: unknown) {
  const v = s.safeParse(input);
  if (!v.success) throw new HttpError('Please check your entry.');
  return v.data;
}
export const source = z.string().regex(/^\/(?:media\/[a-zA-Z0-9_-]+\.(?:webp|jpg|mp3|mp4)|api\/media\/[a-f0-9-]{36})$/);
export const handle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_][a-z0-9_.]{2,23}$/);
export const profile = z.object({
  name: z.string().trim().min(1).max(40),
  username: handle,
  pic: z.union([z.literal(''), source]).transform((v) => (v.startsWith('/api/media/') ? v : '')),
  bio: z.string().max(140),
});
const sid = z.string().regex(/^[a-zA-Z0-9_-]{1,72}$/),
  id = z.uuid();
const short = z.string().trim().min(1).max(160),
  // PostgreSQL JSONB cannot store NUL or an unmatched UTF-16 surrogate.
  // Reject only that text so the sender can isolate it from a valid burst.
  text = z
    .string()
    .trim()
    .min(1)
    .max(5000)
    .refine((v) => !v.includes('\0') && !/[\uD800-\uDFFF]/u.test(v));
const singleEmoji = new RegExp('^(?:' + emojiRegex().source + ')$');
export const isEmoji = (s: string) => isExpression(s) || singleEmoji.test(s);
const stamp = z
  .string()
  .max(48)
  .refine((s) => isSticker(s) || isEmoji(s));
const offset = z.number().int().min(0).max(100);
export const placement = z
  .object({
    value: stamp,
    x: offset,
    y: offset,
    scope: z.enum(['message', 'chat']).optional(),
    target: id.optional(),
    size: z.number().int().min(18).max(180).optional(),
  })
  .refine((p) => !p.target || p.scope === 'message');
export const packSchema = z.object({
  name: z.string().trim().min(1).max(40),
  items: z
    .array(z.string().max(48).refine(isSticker))
    .min(1)
    .max(24)
    .refine((a) => new Set(a).size === a.length),
});
export const message = z
  .object({
    id,
    at: z.number(),
    by: z.string(),
    text,
    kind: z
      .enum([
        'photo',
        'video',
        'once',
        'audio',
        'post',
        'request',
        'pulse',
        'invite',
        'game',
        'sticker',
        'sketch',
        'pack',
      ])
      .optional(),
    url: z.union([source, sid, z.string().regex(/^[A-Za-z -]{3,48}$/)]).optional(),
    duration: z.number().min(0).max(2000).optional(),
    reply: id.optional(),
    fx: z.enum([...bubbleEffects, ...screenEffects]).optional(),
    style: z.enum(fonts).optional(),
    font: z.enum(typefaces).optional(),
    sticker: z.string().refine(isSticker).optional(),
    mini: z.boolean().optional(),
    bundle: packSchema.optional(),
    onceType: z.enum(['text', 'photo', 'voice', 'instantPhoto', 'instantVideo']).optional(),
    captionUrl: source.optional(),
  })
  .refine((m) => {
    if ((m.onceType || m.captionUrl) && m.kind !== 'once') return false;
    if (m.kind === 'pack') return !!m.bundle && !m.sticker && !m.url && !m.mini && !m.fx;
    if (m.bundle) return false;
    if (m.kind === 'sticker') return !!m.sticker && !m.url && !m.fx;
    if (m.sticker || m.mini !== undefined) return false;
    if (m.kind === 'audio' || m.kind === 'photo' || m.kind === 'video' || m.kind === 'once')
      return source.safeParse(m.url).success;
    return true;
  });
export const stroke = z.object({
  id,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  tool: z.enum(brushNames),
  stamp: stamp.optional(),
  mirror: z.boolean().optional(),
  filled: z.boolean().optional(),
  opacity: z.number().min(0.1).max(1).optional(),
  size: z.number().min(1).max(48),
  points: z
    .array(z.array(z.number().min(-1).max(2)).length(2))
    .min(1)
    .max(1500),
});
const party = z.object({
  source: z.union([source, z.string().regex(/^https:\/\/www\.instagram\.com\/reel\/[A-Za-z0-9_-]+\/$/)]),
  title: short,
  mode: z.enum(['Video', 'Music', 'Reels']),
  at: z.number(),
  position: z.number().min(0).max(86400),
  playing: z.boolean(),
  by: z.string(),
});
export const actionSchema = z.union([
  z.object({
    op: z.literal('record'),
    mode: z.number().int().min(1).max(3),
    score: z.number().int().min(0).max(300),
  }),
  z.object({
    op: z.literal('closer'),
    intent: z.enum(['invite', 'accept', 'beat', 'leave']),
    session: id,
    icon: z.string().max(15).optional(),
  }),
  z.object({
    op: z.literal('affinity'),
    pick: z.number().int().min(-1).max(5),
    day: z.number().int(),
    attempt: z.number().int().min(0).max(3),
  }),
  z.object({
    op: z.literal('hunt'),
    stars: z.number().int().min(1).max(12),
    day: z.number().int(),
  }),
  z.object({ op: z.literal('gift'), day: z.number().int() }),
  z.object({
    op: z.literal('arcade'),
    round: id,
    version: z.number().int().nonnegative(),
    game: z.enum(['chess', 'ludo', 'four', 'grid', 'flip', 'boxes']),
    command: z.enum(['invite', 'accept', 'decline', 'cancel', 'move', 'resign', 'roll']),
    value: z.string().max(6).optional(),
  }),
  z.object({
    op: z.literal('adopt'),
    species: z.enum(['puppy', 'kitten', 'bunny']),
    name: z.string().trim().min(1).max(24),
  }),
  z.object({
    op: z.literal('petName'),
    name: z.string().trim().min(1).max(24),
  }),
  z.object({
    op: z.literal('care'),
    care: z.enum(['Feed', 'Play', 'Cuddle', 'Rest']),
  }),
  z.object({ op: z.literal('scene'), index: z.number().int().min(0).max(2) }),
  z.object({ op: z.literal('outfit'), index: z.number().int().min(0).max(8) }),
  z.object({ op: z.literal('ritual'), day: z.number().int().positive() }),
  z.object({
    op: z.literal('pairs'),
    seed: z.number().int().min(0).max(3000000000),
    index: z.number().int().min(-1).max(15),
  }),
  z.object({
    op: z.literal('quiz'),
    round: z.number().int().nonnegative(),
    vote: z.number().int().min(-1).max(1),
  }),
  z.object({
    op: z.literal('appearance'),
    look: z
      .object({
        theme: z.preprocess(
          (v) => (v === 'iOS Classic' ? 'Plain' : v),
          z.enum(themes).refine((v) => v !== 'Vanish'),
        ),
        strength: z.number().int().min(0).max(100).optional(),
        blurred: z.boolean().optional(),
        wallpaper: z
          .string()
          .regex(/^\/api\/media\/[0-9a-f-]{36}$/)
          .optional(),
      })
      .refine((v) => (v.theme === 'My Photo' ? !!v.wallpaper : !v.wallpaper)),
  }),
  z.object({ op: z.literal('send'), message }),
  z.object({
    op: z.literal('typing'),
    stop: z.boolean().optional(),
    order: z.number().int().optional(),
  }),
  z.object({
    op: z.enum(['read', 'leave', 'beat', 'miss', 'clearInk', 'clear']),
  }),
  z.object({ op: z.literal('edit'), id, text }),
  z.object({
    op: z.literal('place'),
    id,
    stickerId: id.optional(),
    placement: placement.nullable(),
  }),
  z.object({
    op: z.literal('react'),
    mode: z.literal('set').optional(),
    id,
    text: z.union([stamp, z.literal(''), z.literal('HAHA')]),
  }),
  z.object({ op: z.enum(['open', 'undo', 'removeStroke', 'decline']), id }),
  z.object({ op: z.enum(['couple', 'vanish']), on: z.boolean() }),
  z.object({ op: z.literal('stroke'), stroke }),
  z.object({ op: z.literal('award'), points: z.number().int().min(1).max(30) }),
  z.object({
    op: z.literal('goal'),
    goal: z.object({ id: sid, text: short, done: z.boolean() }),
    remove: z.boolean().optional(),
  }),
  z.object({
    op: z.literal('memory'),
    memory: z.object({ id: sid, title: short, pic: source, at: z.number() }),
    remove: z.boolean().optional(),
  }),
  z.object({ op: z.enum(['mood', 'emoji']), text: z.string().max(16) }),
  z.object({ op: z.literal('answer'), text: short }),
  z.object({ op: z.literal('party'), party }),
  z.object({ op: z.literal('move'), index: z.number().int().min(-1).max(8) }),
  z.object({
    op: z.literal('choice'),
    round: z.number().int().nonnegative(),
    choice: z.number().int().min(-1).max(1),
  }),
]);
export const postSchema = z.object({
  video: source.refine((v) => v.startsWith('/api/media/')).optional(),
  retakes: z.number().int().min(0).max(999).optional(),
  duo: z.boolean().optional(),
  audience: z.enum(['friends', 'mutual', 'public', 'close']).optional(),
  id,
  pic: source.refine((v) => v.startsWith('/api/media/')),
  text: z.string().max(1000),
  place: z.string().max(60),
  story: z.boolean(),
});
export const signalSchema = z
  .object({
    to: id,
    call: id,
    type: z.enum(['ring', 'accept', 'reject', 'end', 'offer', 'answer', 'ice']),
    data: z.string().max(24000),
  })
  .refine(({ type, data }) => {
    if (type === 'ice') return true;
    if (type !== 'answer' && type !== 'offer') return data === '';
    try {
      const d = JSON.parse(data);
      if (d.type !== type || typeof d.sdp !== 'string') return false;
      const sections = d.sdp.split(/\r?\n/).filter((line: string) => line.startsWith('m='));
      const kinds = sections.map((line: string) => line.slice(2).split(' ')[0]);
      return (
        kinds[0] === 'audio' &&
        kinds.length <= 4 &&
        kinds.every((k: string) => ['audio', 'video', 'application'].includes(k)) &&
        kinds.filter((k: string) => k === 'audio').length <= 2 &&
        kinds.filter((k: string) => k === 'video').length <= 1 &&
        kinds.filter((k: string) => k === 'application').length <= 1
      );
    } catch {
      return false;
    }
  }, 'Unsupported call format.');
