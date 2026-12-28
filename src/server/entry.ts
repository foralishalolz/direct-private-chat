import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { accounts } from '@/db/schema';
import { dayMs } from '@/lib/model';
import { seedDesk } from '@/lib/seed';
import { attempt, encode, HttpError, lock, log, signIn, signOut, type Account } from './access';
import { verifyPublicImage } from './images';
import { verifyPassword } from './legacy';
import { emailAddress } from './recovery';
import { handle, profile, valid } from './validation';

// Both browser forms and in-app reauthentication use the same checks and session rotation.
export async function enter(
  a: Account | undefined,
  body: {
    op: unknown;
    username?: unknown;
    password?: unknown;
    profile?: unknown;
    email?: unknown;
  },
  backupHash?: string,
): Promise<Account> {
  if (body.op === 'login') {
    await attempt();
    const input = handle.safeParse(body.username);
    if (!input.success) {
      await log('Sign-in failed', 'Invalid username');
      throw new HttpError('Check your username and password.', 401);
    }
    const username = input.data,
      password = valid(z.string().max(128), body.password);
    const [target] = await db.select().from(accounts).where(eq(accounts.username, username));
    if (!(await verifyPassword(target, password))) {
      await log('Sign-in failed', username, target?.id);
      throw new HttpError('Check your username and password.', 401);
    }
    await signOut();
    if (target.desk.welcomeUntil && !lock(target)) {
      await db
        .update(accounts)
        .set({ desk: sql`${accounts.desk} - 'welcomeUntil'` })
        .where(eq(accounts.id, target.id));
      delete target.desk.welcomeUntil;
    }
    await signIn(target.id, target.password!);
    await log(lock(target) ? 'Sign-in blocked' : 'Signed in', username, target.id);
    return target;
  }
  if (body.op === 'register') {
    if (a) throw new HttpError('Already registered.', 409);
    await attempt(false, true);
    const email = emailAddress(body.email);
    const data = valid(profile, body.profile),
      id = crypto.randomUUID();
    if (data.pic) await verifyPublicImage(id, data.pic);
    const password = await encode(valid(z.string().min(10).max(128), body.password));
    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(accounts)
        .values({
          ...data,
          id,
          password,
          desk: { ...seedDesk(), welcomeUntil: Date.now() + dayMs },
          created: Date.now(),
        })
        .returning();
      if (email || backupHash)
        await tx.execute(sql`insert into bkcho.account_recovery(account,email,backup_hash)
        values(${id},${email},${backupHash ?? null})`);
      return row;
    });
    await signOut();
    await signIn(id, password);
    await log('Registered', data.username, id);
    return created;
  }
  throw new HttpError('Invalid request.');
}
