import { produce } from 'immer';
import type { Dashboard, Evidence } from '@/lib/ops';
import type { Scope } from '@/lib/model';

// No operations endpoint or real accounts are used in the unconfigured preview.
export function examples(a: string, b: string): Evidence[] {
  return a === '853E26FC'
    ? [
        {
          id: 'msg1',
          by: a,
          at: Date.now() - 9320000,
          text: 'I have another invitation for you. Interested?',
        },
        { id: 'msg2', by: b, at: Date.now() - 9280000, text: 'No thanks, please stop sending them.' },
        { id: 'msg3', by: a, at: Date.now() - 9010000, text: 'Last chance to join tonight!' },
      ]
    : [
        { id: 'msg4', by: b, at: Date.now() - 9200000, text: 'Which movie are we watching?' },
        { id: 'msg5', by: a, at: Date.now() - 9010000, text: 'I saved two options for us.' },
      ];
}
export function demoAction(state: Dashboard, op: string, fields: Record<string, unknown>) {
  const id = String(fields.id),
    reason = String(fields.reason || ''),
    until = Date.now() + Number(fields.hours || 24) * 3600000;
  return produce(state, (d) => {
    const u = d.users.find((v) => v.id === id);
    if (u) {
      if (['ban', 'suspend', 'restrict', 'restore'].includes(op)) {
        u.banned = op === 'ban';
        u.reason = u.banned || op === 'suspend' ? reason : null;
        u.until = op === 'suspend' ? until : null;
        u.restriction = op === 'restrict' ? { reason, until, scopes: fields.scopes as Scope[] } : null;
        u.appeal = null;
        u.appealedAt = null;
      }
      if (op === 'revoke') u.sessions = 0;
      if (op === 'deny') {
        u.appeal = null;
        u.appealedAt = null;
      }
    }
    if (op === 'resolve') {
      const r = d.reports.find((v) => v.id === id);
      if (r) {
        r.resolution = reason;
        r.resolved = Date.now();
      }
    }
    if (op === 'removePost') {
      if (fields.comment) {
        const p = d.posts.find((v) => v.id === id);
        if (p) p.comments = p.comments.filter((c) => c.id !== fields.comment);
      } else d.posts = d.posts.filter((p) => p.id !== id);
    }
    if (op === 'removeMessage') {
      const t = d.threads.find((v) => v.a === id && v.b === fields.peer);
      if (t) t.total = Math.max(0, t.total - 1);
    }
    const event = (
      {
        resolve: 'Report resolved',
        restrict: 'Restricted',
        suspend: 'Suspended',
        ban: 'Banned',
        restore: 'Restored',
        deny: 'Appeal declined',
        revoke: 'Sessions revoked',
        removeMessage: 'Message removed',
        removePost: fields.comment ? 'Comment removed' : 'Moment removed',
        inspect: 'Conversation reviewed',
      } as Record<string, string>
    )[op];
    d.history.unshift({
      id: String(Date.now()),
      at: Date.now(),
      event,
      detail: reason,
      account: u?.id || null,
      actor: 'Operator',
      location: 'Preview',
      ip: 'Local',
      device: 'Browser',
    });
  });
}
