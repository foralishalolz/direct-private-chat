import { RichEmoji } from './GlassEmoji';
import { useMemo, useState, useEffect, useRef, useLayoutEffect, type RefObject } from 'react';
import { Sheet } from './UI';
import { Users } from 'lucide-react';
import { request } from './api';
import { useApp } from './store';
import { clock, dayLabel, type Letter } from '@/lib/model';
type Thread = { thread: string; peer?: string; title: string; stamp: number };
type Item = {
  id: string;
  sender: string;
  name: string;
  body: string;
  stamp: number;
  image?: string;
};
type Page = { messages: Item[]; more: boolean };
type Hit = Thread & { id: string; body: string };
export function useScrollback(
  thread: string | undefined,
  ref: RefObject<HTMLDivElement | null>,
  live: Letter[],
  target?: string,
  peer?: string,
) {
  const { error, focusOn, desk, chatId } = useApp();
  const [gap, markGap] = useState('');
  const [old, append] = useState<Item[]>([]),
    [loading, wait] = useState(false),
    [more, allow] = useState(true),
    [limit, expand] = useState(36);
  const busy = useRef(false),
    anchor = useRef(0),
    jump = useRef(''),
    cursor = useRef(''),
    alive = useRef(true);
  const index = target ? live.findIndex((m) => m.id === target) : -1;
  // Keep the first rendered letter in place while bursts arrive or the user
  // reads further back. A full snapshot may prepend older rows after startup.
  const [first] = useState(() => live.at(-Math.min(36, live.length))?.id);
  const start = first ? live.findIndex((m) => m.id === first) : -1;
  const windowSize = Math.max(limit, start < 0 ? Math.min(120, live.length) : Math.min(120, live.length - start));
  const recent = live.slice(-windowSize),
    keys = useMemo(() => new Set(live.map((m) => m.id)), [live]),
    hidden = new Set(desk.hidden?.[peer || chatId]);
  const past = old
    .filter((i) => !keys.has(i.id) && !hidden.has(i.id))
    .map((i) => ({
      id: i.id,
      by: i.sender,
      at: i.stamp,
      text: i.body,
      ...(i.image ? { kind: 'photo' as const, url: '/api/history?file=' + i.image } : {}),
    }));
  const letters: Letter[] = [...past, ...recent];
  async function newer(start = gap) {
    if (!thread || !start || busy.current) return;
    busy.current = true;
    try {
      const page = await request<Page>('history?' + new URLSearchParams({ thread, after: start }));
      if (!alive.current) return;
      append((v) => [...v, ...page.messages]);
      markGap(page.more ? page.messages.at(-1)?.id || '' : '');
    } catch (e) {
      error(e);
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function earlier(around?: string) {
    const el = ref.current;
    if (!el || busy.current) return;
    if (!around && windowSize < live.length) {
      anchor.current = el.scrollHeight - el.scrollTop;
      expand(windowSize + 100);
      return;
    }
    if (!thread || (!more && !around)) return;
    busy.current = true;
    wait(true);
    try {
      const args = new URLSearchParams({ thread });
      if (around) args.set('around', around);
      else if (cursor.current) args.set('before', cursor.current);
      const page = await request<Page>('history?' + args);
      if (!alive.current) return;
      cursor.current = page.messages.at(-1)?.id || '';
      if (around) {
        jump.current = around;
        markGap(around);
        expand((n) => Math.max(n, live.length));
      } else anchor.current = el.scrollHeight - el.scrollTop;
      append((v) => [...page.messages.reverse(), ...(around ? [] : v)]);
      allow(page.more);
    } catch (e) {
      error(e);
    } finally {
      busy.current = false;
      wait(false);
      if (around && alive.current) void newer(around);
    }
  }
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (anchor.current) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = 0;
    }
    if (jump.current) {
      const row = document.getElementById('letter-' + jump.current);
      if (row) {
        row.scrollIntoView({ block: 'center' });
        row.animate([{ backgroundColor: '#a972ff88' }, { backgroundColor: 'transparent' }], 1800);
      }
      jump.current = '';
    }
  }, [old, limit, target, ref]);
  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => {
      if (index >= 0 || old.some((i) => i.id === target)) {
        jump.current = target;
        if (index >= 0) expand((v) => Math.max(v, live.length - index + 5));
      } else void earlier(target);
      focusOn('');
    }, 20);
    return () => clearTimeout(t);
    // Only a new search selection triggers navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return {
    earlier,
    letters,
    loading,
    gap,
    newer,
    boundary: past.length,
    more: windowSize < live.length || (!!thread && more),
    old,
  };
}
function Group({ group, close, around }: { group: Thread; close: () => void; around?: string }) {
  const { user } = useApp(),
    ref = useRef<HTMLDivElement>(null),
    { letters, earlier, old, loading, gap, newer } = useScrollback(group.thread, ref, [], around);
  const first = useRef(true);
  useEffect(() => {
    if (!around) void earlier();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => {
    if (!around && first.current && letters.length && ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
      first.current = false;
    }
  }, [letters.length, around]);
  return (
    <Sheet title={group.title} close={close}>
      <p className="helper">Earlier group · Read only</p>
      <div
        className="past-list group-scroll scroll"
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollTop < 120) void earlier();
          else if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) void newer();
        }}
      >
        {loading && <small>Loading…</small>}
        {letters.map((m) => (
          <article key={m.id} id={'letter-' + m.id} className={m.by === user.id ? 'mine' : ''}>
            <small>
              {old.find((o) => o.id === m.id)?.name} · {new Date(m.at).toLocaleString()}
            </small>
            <p>{m.text}</p>
          </article>
        ))}
        {gap && <button onClick={() => void newer()}>Show newer messages</button>}
      </div>
    </Sheet>
  );
}
export function Groups() {
  const [list, set] = useState<Thread[]>(),
    [failed, fail] = useState(false),
    [group, pick] = useState<Thread>();
  useEffect(() => {
    const c = new AbortController();
    void request<Thread[]>('history', undefined, c.signal)
      .then((r) => set(r.filter((t) => !t.peer)))
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, []);
  return (
    <>
      {(!list || !list.length) && (
        <p className="helper">{failed ? 'Could not load chat history.' : list ? 'No earlier groups' : 'Loading…'}</p>
      )}
      {list?.map((t) => (
        <button key={t.thread} className="group-item" onClick={() => pick(t)}>
          <Users size={22} />
          <b>{t.title}</b>
          <small>{new Date(t.stamp).toLocaleDateString()}</small>
        </button>
      ))}
      {group && <Group group={group} close={() => pick(undefined)} />}
    </>
  );
}
export function Results({
  query,
  peer,
  close,
  folder: target,
}: {
  folder?: string;
  query: string;
  peer?: string;
  close?: () => void;
}) {
  const { rooms, displayName, folder, open, focusOn, desk, now } = useApp(),
    [hits, finish] = useState<{ key: string; rows: Hit[]; failed?: boolean }>(),
    key = JSON.stringify([query, peer]),
    old = hits?.key === key ? hits.rows : [],
    [group, pick] = useState<Hit>();
  useEffect(() => {
    const c = new AbortController(),
      t = setTimeout(() => {
        if (query.trim() && desk.history)
          void request<Hit[]>(
            'history?search=1&q=' + encodeURIComponent(query) + (peer ? '&peer=' + peer : ''),
            undefined,
            c.signal,
          )
            .then((rows) => {
              if (!c.signal.aborted) finish({ key, rows });
            })
            .catch(() => {
              if (!c.signal.aborted) finish({ key, rows: [], failed: true });
            });
      }, 180);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [query, peer, desk.history, key]);
  if (!query.trim()) return null;
  const hit = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const active = Object.entries(rooms).flatMap(([id, r]) =>
    (target && folder(id) !== target) || (peer && id !== peer)
      ? []
      : r.letters
          .filter((m) => !m.ephemeral && m.kind !== 'once' && m.fx !== 'Invisible Ink' && hit(m.text))
          .map((m) => ({
            id: m.id,
            peer: id,
            body: m.text,
            thread: r.history || '',
            title: displayName(id),
            stamp: m.at,
          })),
  );
  const keys = new Set(active.map((m) => m.id));
  const items = [
    ...active,
    ...old.filter(
      (m) =>
        (!target || (m.peer ? folder(m.peer) === target : target === 'Messages')) &&
        hit(m.body) &&
        !keys.has(m.id) &&
        !(m.peer && desk.hidden?.[m.peer]?.includes(m.id)),
    ),
  ]
    .sort((a, b) => b.stamp - a.stamp)
    .slice(0, 70);
  return (
    <div className="search-hits">
      {!!items.length && <h4>Messages</h4>}
      {items.map((h) => (
        <button
          key={h.id}
          onClick={() => {
            if (!h.peer) return pick(h);
            close?.();
            if (peer) focusOn(h.id);
            else open(h.peer, h.id);
          }}
        >
          <b>{h.title}</b>
          <small>
            {dayLabel(h.stamp, now)} · {clock(h.stamp)}
          </small>
          <span>
            <RichEmoji text={h.body} />
          </span>
        </button>
      ))}
      {peer && !items.length && (
        <p role="status" className="helper">
          {desk.history && hits?.key !== key
            ? 'Searching…'
            : hits?.key === key && hits.failed
              ? 'Search unavailable'
              : 'No matching messages'}
        </p>
      )}
      {group && <Group group={group} around={group.id} close={() => pick(undefined)} />}
    </div>
  );
}
