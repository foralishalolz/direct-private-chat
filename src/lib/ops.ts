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
  status: { mode: string; title: string | null; message: string | null; updatedAt: number };
};
export type Evidence = Pick<Letter, 'id' | 'by' | 'text' | 'kind' | 'at' | 'edited'>;
export const blankOps = (): Dashboard => ({
  users: [],
  history: [],
  reports: [],
  threads: [],
  posts: [],
  calls: [],
  status: { mode: 'online', title: null, message: null, updatedAt: Date.now() },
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
