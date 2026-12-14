import type { Restriction, Moment, Letter } from './model';
export type Profile = {
  id: string;
  name: string;
  username: string | null;
  bio: string;
  pic: string;
  created: number;
  reason: string | null;
  until: number | null;
  banned: boolean;
  restriction: Restriction | null;
  appeal: string | null;
  appealedAt: number | null;
  sessions: number;
  expires?: number;
};
export type Log = {
  id: string;
  at: number;
  account: string | null;
  actor: string;
  event: string;
  ip: string;
  location: string;
  device: string;
  detail?: string | null;
};
export type Flag = {
  id: string;
  subject: string;
  reporter: string | null;
  kind: string;
  category: string;
  item: string | null;
  note: string;
  at: number;
  resolved: number | null;
  resolution: string | null;
};
export type Conversation = { a: string; b: string; changed: number; total: number; couple: boolean };
export type RecordOfCall = {
  id: string;
  caller: string;
  recipient: string;
  status: string;
  started: number;
  answered: number | null;
  ended: number | null;
};
export type Dashboard = {
  users: Profile[];
  history: Log[];
  reports: Flag[];
  threads: Conversation[];
  posts: Moment[];
  calls: RecordOfCall[];
};
export type Evidence = Pick<Letter, 'id' | 'by' | 'text' | 'kind' | 'at' | 'edited'>;
export const blankOps = (): Dashboard => ({
  users: [],
  history: [],
  reports: [],
  threads: [],
  posts: [],
  calls: [],
});
export const accountStatus = (u: Profile, now: number) =>
  u.banned
    ? 'Banned'
    : u.reason && (!u.until || u.until > now)
      ? 'Suspended'
      : u.restriction && (!u.restriction.until || u.restriction.until > now)
        ? 'Restricted'
        : 'Active';
export const handleOf = (p?: Profile) =>
  p?.username ? '@' + p.username : p ? 'Guest · ' + p.id.slice(0, 8) : 'Deleted account';
export const reasonSample = 'Repeated unsolicited messages in violation of our community standards.';
export const asset = (url: string) =>
  url.startsWith('/api/media/') ? url.replace('/api/media/', '/api/ops/asset/') : url;
export function temporaryDashboard(now = Date.now()): Dashboard {
  const minute = 60000;
  const users: Profile[] = [
    'Jamie Lewis',
    'Dylan Wong',
    'Eli Ramos',
    'Jules Bell',
    'Riley Matthews',
    'Theo Ellis',
    'Layla James',
    'Cameron Hart',
  ].map((name, i) => ({
    id: ['853E26FC', '5F1A9FCC', '1B50B2AD', '27AB31C2', '51B7F43A', '88AB3FDD', 'C62DC3A8', 'ACFE671B'][i],
    name,
    username: name.toLowerCase().replace(' ', '.'),
    pic: '/media/' + ['mia', 'kai', 'noah', 'nina', 'liv', 'jordan', 'ava', 'ben'][i] + '.webp',
    bio: [
      'Always outside',
      'Playlist curator',
      'Travel notes',
      'Slow Sundays',
      'Based in Brighton',
      'City walks',
      'Hi there!',
      'Photographer',
    ][i],
    created: now - (i + 2) * 86400000,
    reason: i === 2 ? reasonSample : i === 5 ? 'Impersonation and repeated abuse.' : null,
    banned: i === 5,
    restriction:
      i === 3
        ? {
            scopes: ['Calls', 'Moments'],
            reason: 'Unwanted calls and repeated promotion.',
            until: now + 18000000,
          }
        : null,
    until: i === 2 ? now + 86400000 : null,
    appeal: i === 2 ? 'My invitations were for friends from my class. Please review the context.' : null,
    appealedAt: i === 2 ? now - 42 * minute : null,
    sessions: [1, 2, 1, 1, 1, 0, 1, 1][i],
    expires: now + 12 * 86400000,
  }));
  const user = (i: number) => users[i].id;
  const history: Log[] = [
    'Signed in',
    'Sign-in failed',
    'Appeal filed',
    'Sign-in blocked',
    'Signed in',
    'Restricted',
    'Signed in',
    'Suspended',
    'Staff sign-in',
    'Report received',
    'Sign-in failed',
    'Signed in',
    'Banned',
    'Registered',
  ].map((event, i) => {
    const k = [0, 1, 2, 2, 3, 3, 4, 2, 0, 0, 6, 7, 5, 1][i];
    return {
      id: 'e' + i,
      at: now - (i + 1) * 820000,
      account: user(k),
      actor: ['Restricted', 'Suspended', 'Staff sign-in', 'Banned'].includes(event)
        ? 'Operator'
        : users[k].username!,
      event,
      ip: `192.0.2.${24 + k}`,
      location: ['London, GB', 'Seoul, KR', 'Portland, US', 'Austin, US'][k % 4],
      device: ['Safari · BkCho', 'Chrome · macOS', 'Chrome · Android', 'Firefox · Windows'][k % 4],
    };
  });
  const posts = [
    {
      id: 'photo1',
      by: user(3),
      text: 'Coffee before work.',
      at: now - 52 * minute,
      pic: '/media/38596625.jpg',
      hearts: [user(2)],
      count: 0,
      place: 'London',
      comments: [{ id: 'c1', text: 'How was it?', by: user(0) }],
    },
    {
      id: 'photo2',
      by: user(4),
      text: 'First stop of summer',
      at: now - 24 * minute,
      pic: '/media/31176160.jpg',
      hearts: [user(1)],
      count: 0,
      place: 'Amalfi Coast',
      comments: [],
    },
  ];
  const reports: Flag[] = [
    {
      id: 'r1',
      reporter: user(1),
      subject: user(0),
      kind: 'Message',
      item: 'msg1',
      category: 'Spam',
      note: 'I asked them to stop sending these invites.',
      at: now - 11 * minute,
      resolved: null,
      resolution: null,
    },
    {
      id: 'r2',
      reporter: user(4),
      subject: user(3),
      kind: 'Moment',
      item: 'photo1',
      category: 'Other',
      note: 'This photo is mine.',
      at: now - 37 * minute,
      resolved: null,
      resolution: null,
    },
  ];
  const threads = [
    { a: user(0), b: user(1), total: 3, couple: false, changed: now - 15 * minute },
    { a: user(6), b: user(7), total: 2, couple: true, changed: now - 105 * minute },
  ];
  const calls = ['Ended', 'Declined', 'Missed', 'Ended'].map((status, i) => ({
    id: 'call' + i,
    caller: user(i),
    recipient: user(i + 1),
    started: now - (i + 1) * 22 * minute,
    answered: status === 'Ended' ? now - (i + 1) * 22 * minute + 8000 : null,
    ended: now - (i + 1) * 22 * minute + (i + 1) * minute,
    status,
  }));
  return { users, history, posts, reports, threads, calls };
}
