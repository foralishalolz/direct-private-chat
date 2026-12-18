import { z } from 'zod';
import { pool } from '@/db';
import { HttpError } from './access';
import { valid } from './validation';
const safeUrl = z
  .url({ protocol: /^https?$/ })
  .max(512)
  .refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  });
export const cardsSchema = z
  .array(
    z
      .object({
        id: z.uuid(),
        kind: z.enum(['image', 'music', 'social', 'prompt']),
        title: z.string().trim().min(1).max(90),
        subtitle: z.string().trim().max(140).optional(),
        url: safeUrl.optional(),
        asset: z.uuid().optional(),
        tint: z.enum(['violet', 'rose', 'ocean', 'amber', 'jade', 'neutral']).optional(),
        crop: z
          .object({
            zoom: z.number().min(1).max(3),
            x: z.number().min(0).max(100),
            y: z.number().min(0).max(100),
          })
          .optional(),
      })
      .refine((card) => {
        if (card.crop && card.kind !== 'image') return false;
        switch (card.kind) {
          case 'image':
            return !!card.asset && !card.url;
          case 'music':
            return !!card.asset || !!card.url;
          case 'social':
            return !!card.url && !card.asset;
          case 'prompt':
            return !!card.subtitle && !card.asset && !card.url;
        }
      }),
  )
  .max(8)
  .refine((cards) => new Set(cards.map((c) => c.id)).size === cards.length)
  .refine(
    (cards) => new Set(cards.filter((c) => c.crop).map((c) => c.asset)).size === cards.filter((c) => c.crop).length,
  );
export async function validateBanners(owner: string, input: unknown) {
  const cards = valid(cardsSchema, input);
  const files = cards.filter((c) => c.asset);
  if (files.length) {
    const { rows } = await pool.query('select id,mime from bkcho.banner_media where owner=$1 and id=any($2::uuid[])', [
      owner,
      files.map((c) => c.asset),
    ]);
    if (
      files.some(
        (c) => !rows.some((r) => r.id === c.asset && r.mime === (c.kind === 'music' ? 'audio/wav' : 'image/jpeg')),
      )
    )
      throw new HttpError('Choose media from your own profile.', 403);
  }
  return cards;
}
