import {
  bigint,
  boolean,
  customType,
  index,
  jsonb,
  pgSchema,
  type PgTableFn,
  primaryKey,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Desk, Moment, Room, Restriction } from '@/lib/model';

// Never fall back to public, where older deployments store unrelated tables.
export const bkcho = pgSchema('bkcho');
const pgTable = bkcho.table as PgTableFn<'bkcho'>;
const ms = (name: string) => bigint(name, { mode: 'number' });
const data = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
export const accounts = pgTable('accounts', {
  activeMs: ms('active_ms'),
  activity: text(),
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  username: text().unique(),
  pic: text().notNull(),
  bio: text().notNull().default(''),
  password: text(),
  desk: jsonb().$type<Desk>().notNull(),
  created: ms('created').notNull(),
  reason: text(),
  until: ms('until'),
  appeal: text(),
  appealedAt: ms('appealed_at'),
  banned: boolean().notNull().default(false),
  restriction: jsonb().$type<Restriction>(),
  blocked: jsonb().$type<string[]>().notNull().default([]),
});
export const sessions = pgTable(
  'app_sessions',
  {
    hash: text().primaryKey(),
    account: uuid().references(() => accounts.id, { onDelete: 'cascade' }),
    staff: boolean().notNull().default(false),
    expires: ms('expires').notNull(),
  },
  (t) => [index('session_owner').on(t.account)],
);
export const conversations = pgTable(
  'conversations',
  {
    a: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    b: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    room: jsonb().$type<Room>().notNull(),
    changed: ms('changed').notNull(),
  },
  (t) => [primaryKey({ columns: [t.a, t.b] }), index('second_peer').on(t.b)],
);
export const moments = pgTable(
  'moments',
  {
    id: uuid().primaryKey(),
    owner: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    post: jsonb().$type<Moment>().notNull(),
    created: ms('created').notNull(),
    highlighted: boolean().notNull().default(false),
  },
  (t) => [index('post_owner').on(t.owner, t.created)],
);
export const signals = pgTable(
  'call_signals',
  {
    id: uuid().primaryKey().defaultRandom(),
    from: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    to: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    call: uuid().notNull(),
    type: text().$type<'ring' | 'accept' | 'reject' | 'end' | 'offer' | 'answer' | 'ice'>().notNull(),
    data: text().notNull(),
    at: ms('at').notNull(),
  },
  (t) => [index('signals_inbox').on(t.to, t.at)],
);
export const media = pgTable('media', {
  id: uuid().primaryKey().defaultRandom(),
  owner: uuid()
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  peer: uuid(),
  share: boolean().notNull().default(false),
  once: boolean().notNull().default(false),
  claimed: boolean().notNull().default(false),
  mime: text().notNull(),
  bytes: data('bytes').notNull(),
  created: ms('created').notNull(),
});
export const audit = pgTable(
  'audit_log',
  {
    id: uuid().primaryKey().defaultRandom(),
    at: ms('at').notNull(),
    account: uuid(),
    actor: text().notNull(),
    event: text().notNull(),
    ip: text().notNull(),
    location: text().notNull(),
    device: text().notNull(),
    detail: text(),
  },
  (t) => [index('event_time').on(t.at), index('attempts').on(t.ip, t.at)],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid().primaryKey().defaultRandom(),
    subject: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    reporter: uuid().references(() => accounts.id, { onDelete: 'set null' }),
    kind: text().notNull(),
    item: uuid(),
    category: text().notNull(),
    note: text().notNull(),
    at: ms('at').notNull(),
    resolved: ms('resolved'),
    resolution: text(),
  },
  (t) => [index('reports_subject').on(t.subject, t.at)],
);
export const callRecords = pgTable(
  'call_records',
  {
    id: uuid().primaryKey(),
    caller: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    recipient: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    started: ms('started').notNull(),
    answered: ms('answered'),
    ended: ms('ended'),
    status: text().notNull(),
  },
  (t) => [index('calls_started').on(t.started)],
);

export const subscriptions = pgTable(
  'web_push_devices',
  {
    id: uuid().primaryKey().defaultRandom(),
    owner: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    device: text()
      .notNull()
      .references(() => sessions.hash, { onDelete: 'cascade' }),
    endpoint: text().notNull().unique(),
    auth: text().notNull(),
    publicKey: text().notNull(),
    created: ms('created').notNull(),
    lastTest: ms('last_test'),
  },
  (t) => [index('push_owner').on(t.owner), index('push_device').on(t.device)],
);

export const appStatus = pgTable('app_status', {
  id: smallint('id').primaryKey().default(1),
  mode: text('mode').notNull().default('online'),
  title: text('title'),
  message: text('message'),
  updatedAt: ms('updated_at').notNull(),
});
