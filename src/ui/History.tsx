import { useEffect, useState } from 'react';
import { History as Clock, Users, MessageCircle } from 'lucide-react';
import { Row, Search, Sheet } from './UI';
import { request } from './api';
import { useApp } from './store';
type Thread = { thread: string; peer?: string; title: string; total: number };
type Item = { id: string; sender: string; name: string; body: string; stamp: number; image?: string };
type Page = { messages: Item[]; more: boolean };
function Messages({ thread, query }: { thread: string; query: string }) {
  const { user } = useApp();
  const [items, set] = useState<Item[]>([]),
    [before, page] = useState(''),
    [state, status] = useState('loading');
  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams({ thread, q: query, before });
    const t = setTimeout(
      () =>
        void request<Page>('history?' + params, undefined, abort.signal)
          .then((r) => {
            if (abort.signal.aborted) return;
            set((old) => (before ? [...old, ...r.messages] : r.messages));
            status(r.more ? 'more' : 'done');
          })
          .catch(() => {
            if (!abort.signal.aborted) status('error');
          }),
      query ? 200 : 0,
    );
    return () => {
      clearTimeout(t);
      abort.abort();
    };
  }, [thread, query, before]);
  return (
    <div className="past-list">
      {items.map((i) => (
        <article key={i.id} className={i.sender === user.id ? 'mine' : ''}>
          <small>
            {i.sender === user.id ? 'You' : i.name} · {new Date(i.stamp).toLocaleString()}
          </small>
          <p>
            {i.image ? <img loading="lazy" alt="Photo" src={'/api/history?file=' + i.image} /> : null}
            {i.body}
          </p>
        </article>
      ))}
      {state === 'more' ? (
        <button
          className="secondary"
          onClick={() => {
            status('loading');
            page(items.at(-1)!.id);
          }}
        >
          Load older messages
        </button>
      ) : (
        <p className="helper">
          {state === 'error'
            ? 'Could not load history. Reopen to retry.'
            : state === 'loading'
              ? 'Loading…'
              : !items.length
                ? 'No matching messages'
                : 'Beginning of conversation'}
        </p>
      )}
    </div>
  );
}
export default function History({ id, query = '', name }: { id?: string; query?: string; name?: string }) {
  const [active, show] = useState(false),
    [list, set] = useState<Thread[]>(),
    [selected, pick] = useState<Thread>(),
    [q, search] = useState(''),
    [failed, fail] = useState(false);
  const { open } = useApp();
  const thread = id || selected?.thread;
  function close() {
    show(false);
    pick(undefined);
    search('');
    set(undefined);
    fail(false);
  }
  useEffect(() => {
    if (!active || id) return;
    const abort = new AbortController();
    void request<Thread[]>('history', undefined, abort.signal)
      .then(set)
      .catch(() => {
        if (!abort.signal.aborted) fail(true);
      });
    return () => abort.abort();
  }, [active, id]);
  return (
    <>
      <button
        className="history-open"
        onClick={() => {
          search(query);
          show(true);
        }}
      >
        <Clock size={16} />
        {id ? 'Earlier messages' : 'Chat history'}
      </button>
      {active && (
        <Sheet
          title={name || selected?.title || 'Chat history'}
          close={close}
          back={
            selected
              ? () => {
                  pick(undefined);
                  search('');
                }
              : undefined
          }
        >
          {thread ? (
            <>
              <Search value={q} onChange={search} placeholder="Search earlier messages" />
              {selected?.peer && (
                <button
                  className="history-open"
                  onClick={() => {
                    close();
                    open(selected.peer!);
                  }}
                >
                  Continue conversation
                </button>
              )}
              <Messages key={thread + q} thread={thread} query={q} />
            </>
          ) : (
            <>
              <p className="helper">Earlier direct and group conversations</p>
              <div className="grouped">
                {list?.map((t) => (
                  <Row key={t.thread} icon={t.peer ? <MessageCircle /> : <Users />} onClick={() => pick(t)}>
                    {t.title} · {t.total}
                  </Row>
                ))}
              </div>
              {!list?.length && (
                <p className="helper">
                  {failed
                    ? 'Could not load history. Reopen to retry.'
                    : list
                      ? 'No previous messages'
                      : 'Loading…'}
                </p>
              )}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
