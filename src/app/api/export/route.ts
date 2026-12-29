import { and, eq, gt, or } from 'drizzle-orm';
import { db } from '@/db';
import { moments } from '@/db/schema';
import { dayMs } from '@/lib/model';
import { check, fail, requireAccount } from '@/server/access';
import { friendshipList } from '@/server/social';

// This is an account data download. Keep session, recovery and messaging
// data out of the file and never serialize the account or desk wholesale.
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const [links, posts] = await Promise.all([
      friendshipList(a),
      db
        .select({ post: moments.post, created: moments.created, highlighted: moments.highlighted })
        .from(moments)
        .where(
          and(eq(moments.owner, a.id), or(eq(moments.highlighted, true), gt(moments.created, Date.now() - dayMs))),
        ),
    ]);
    return Response.json(
      {
        exportedAt: new Date().toISOString(),
        profile: {
          id: a.id,
          username: a.username,
          name: a.name,
          bio: a.bio,
          pic: a.pic,
          details: a.desk.details,
          created: a.created,
        },
        preferences: {
          privateAccount: a.desk.privateAccount,
          receipts: a.desk.receipts,
          typing: a.desk.typing,
          presence: a.desk.presence,
        },
        friends: links
          .filter((f) => f.accepted)
          .map(({ person: p }) => ({ id: p.id, username: p.username, name: p.name })),
        moments: posts.map(({ post: p, created, highlighted }) => ({
          id: p.id,
          created,
          highlighted,
          text: p.text,
          place: p.place,
          audience: p.audience,
          story: p.story,
          pic: p.pic,
          video: p.video,
          duo: p.duo,
          retakes: p.retakes,
        })),
      },
      {
        headers: {
          'Content-Disposition': 'attachment; filename="bitchat-profile.json"',
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        },
      },
    );
  } catch (e) {
    return fail(e);
  }
}
