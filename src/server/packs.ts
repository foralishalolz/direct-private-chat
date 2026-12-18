import { db } from '@/db';
import { accounts } from '@/db/schema';
import { eq, sql } from 'drizzle-orm';
import type { Desk } from '@/lib/model';
import { HttpError } from './access';
type Packs = NonNullable<Desk['stickerPacks']>;
// Serialize per-account edits independently of ordinary preferences. Only item
// IDs and names are stored here. The sticker objects keep their own access rules.
export function editPacks(owner: string, edit: (current: Packs) => Packs) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ desk: accounts.desk }).from(accounts).where(eq(accounts.id, owner)).for('update');
    if (!row) throw new HttpError('Account unavailable.', 404);
    const packs = edit(row.desk.stickerPacks ?? []);
    await tx
      .update(accounts)
      .set({ desk: sql`jsonb_set(${accounts.desk},'{stickerPacks}',${JSON.stringify(packs)}::jsonb)` })
      .where(eq(accounts.id, owner));
    return packs;
  });
}
