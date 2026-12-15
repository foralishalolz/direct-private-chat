-- New, invitation-only groups are separate from archived history.
create table if not exists bkcho.chat_groups (
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 1 and 60),
 icon text not null, description text not null default '', announcements boolean not null default false,
 created bigint not null, changed bigint not null
);
create table if not exists bkcho.chat_members (
 gid uuid references bkcho.chat_groups on delete cascade,
 person uuid references bkcho.accounts on delete cascade, role text not null check(role in ('invited','member','admin','owner')),
 inviter uuid references bkcho.accounts on delete set null,
 joined bigint not null, seen bigint not null default 0, muted boolean not null default false,
 primary key(gid, person)
);
create index if not exists chat_members_person on bkcho.chat_members(person,gid);
create table if not exists bkcho.chat_posts (
 id uuid primary key default gen_random_uuid(),gid uuid not null references bkcho.chat_groups on delete cascade,
 author uuid not null references bkcho.accounts on delete cascade, body text not null check(length(body) between 1 and 3000),
 sent bigint not null, reply uuid references bkcho.chat_posts on delete set null,
 pinned boolean not null default false, edited boolean not null default false,
 reactions jsonb not null default '{}',poll jsonb
);
create index if not exists chat_posts_page on bkcho.chat_posts(gid,sent desc);
alter table bkcho.chat_groups enable row level security;
alter table bkcho.chat_members enable row level security;
alter table bkcho.chat_posts enable row level security;
revoke all on bkcho.chat_groups,bkcho.chat_members,bkcho.chat_posts from public;
do $$ begin
 if exists(select from pg_roles where rolname='anon') then
 revoke all on bkcho.chat_groups,bkcho.chat_members,bkcho.chat_posts from anon;
 end if;
 if exists(select from pg_roles where rolname='authenticated') then
 revoke all on bkcho.chat_groups,bkcho.chat_members,bkcho.chat_posts from authenticated;
 end if;
end $$;
