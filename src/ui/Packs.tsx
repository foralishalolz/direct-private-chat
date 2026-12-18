import { useEffect, useEffectEvent, useState } from 'react';
import { Layers, Send, Trash2, ChevronRight, Plus, Pencil, Share2, Check } from 'lucide-react';
import type { Letter, StickerPack } from '@/lib/model';
import { libraryRequest } from './sticker-upload';
import { Stamp } from './GlassEmoji';
import { useApp } from './store';
type Pack = StickerPack & { id: string };
function save(data: (StickerPack & { id?: string }) | { remove: string } | { collect: { peer: string; id: string } }) {
  return libraryRequest<Pack>('/packs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
}
function useSharePack() {
  const { find, send, open } = useApp();
  return (pack: StickerPack) =>
    find({
      title: 'Share sticker pack',
      mode: 'select',
      section: 'Friends',
      select: (id) => {
        send(id, {
          kind: 'pack',
          text: 'Sticker pack · ' + pack.name,
          bundle: { name: pack.name, items: pack.items },
        });
        open(id);
      },
    });
}
export function Collections({
  pick,
  share,
  selected,
  finish,
  query,
  start,
  mode,
}: {
  pick: (s: string) => void;
  share?: (p: StickerPack) => void;
  selected?: string[];
  finish: () => void;
  query: string;
  start: (items: string[]) => void;
  mode: boolean;
}) {
  const [packs, load] = useState<Pack[]>([]),
    [expanded, expand] = useState(''),
    [name, rename] = useState(''),
    [editing, edit] = useState(''),
    [busy, wait] = useState(false);
  const { user, toast, error } = useApp();
  const shareFriends = useSharePack();
  const loadError = useEffectEvent(() => toast('Could not load packs.'));
  useEffect(() => {
    const abort = new AbortController();
    void libraryRequest<Pack[]>('/packs', { signal: abort.signal })
      .then((p) => {
        if (!abort.signal.aborted) load(p);
      })
      .catch(() => {
        if (!abort.signal.aborted) loadError();
      });
    return () => abort.abort();
  }, [user.id]);
  async function create() {
    if (!name.trim() || !selected?.length || busy) return;
    wait(true);
    try {
      const p = await save({ id: editing || undefined, name, items: selected });
      load((old) => [p, ...old.filter((v) => v.id !== p.id)]);
      finish();
      rename('');
      edit('');
      expand(p.id);
      toast('Sticker pack saved');
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  async function remove(p: Pack) {
    if (busy || !window.confirm('Remove “' + p.name + '” from your packs? Your stickers will stay saved.')) return;
    wait(true);
    try {
      await save({ remove: p.id });
      load((old) => old.filter((v) => v.id !== p.id));
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  if (selected)
    return (
      <div className="pack-maker pack-maker-full">
        <div className="pack-heading">
          <Layers size={17} />
          <b>{editing ? 'Edit pack' : 'New sticker pack'}</b>
          <small>{selected.length}/24</small>
        </div>
        <div className="pack-selection">
          {selected.map((v) => (
            <button key={v} aria-label="Remove from selection" onClick={() => pick(v)}>
              <Stamp value={v} />
            </button>
          ))}
          {!selected.length && <small>Choose stickers below to start your pack.</small>}
        </div>
        <div className="pack-maker-input">
          <input
            aria-label="Pack name"
            placeholder="Name your pack"
            value={name}
            maxLength={40}
            onChange={(e) => rename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create();
            }}
          />
          <button disabled={!name.trim() || !selected.length || busy} onClick={() => void create()}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create pack'}
          </button>
        </div>
      </div>
    );
  return (
    <>
      <div className="pack-heading pack-library-heading">
        <Layers size={18} />
        <b>My packs</b>
        <button
          onClick={() => {
            edit('');
            rename('');
            start([]);
          }}
          aria-label="New sticker pack"
        >
          <Plus size={16} /> New pack
        </button>
      </div>
      {!!packs.length &&
        packs
          .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
          .map((p) => (
            <section className="pack-collection" key={p.id}>
              <div className="pack-line">
                <button
                  className="pack-info"
                  aria-expanded={expanded === p.id}
                  onClick={() => expand(expanded === p.id ? '' : p.id)}
                >
                  <span className="pack-cover">
                    <Stamp value={p.items[0]} />
                  </span>
                  <span className="pack-title">
                    <b>{p.name}</b>
                    <small>{p.items.length} stickers</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
                {share && (
                  <button aria-label={'Share ' + p.name} onClick={() => share({ name: p.name, items: p.items })}>
                    <Send size={15} /> Send
                  </button>
                )}
                <button aria-label={'Share with friends: ' + p.name} onClick={() => shareFriends(p)}>
                  <Share2 size={17} />
                </button>
              </div>
              {expanded === p.id && (
                <>
                  <div className="pack-actions">
                    <button
                      onClick={() => {
                        edit(p.id);
                        rename(p.name);
                        start(p.items);
                      }}
                    >
                      <Pencil size={15} /> Edit pack
                    </button>
                    <button disabled={busy} aria-label={'Remove ' + p.name} onClick={() => void remove(p)}>
                      <Trash2 size={15} /> Remove
                    </button>
                  </div>
                  <div className="stamp-grid">
                    {p.items.map((v, i) => (
                      <button key={v} aria-label={p.name + ' sticker ' + (i + 1)} onClick={() => pick(v)}>
                        <Stamp value={v} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          ))}
      {!packs.length && !query && !mode && (
        <small className="pack-empty">Make a collection of your favorite stickers to send to friends.</small>
      )}
    </>
  );
}
export function PackMessage({ m }: { m: Letter }) {
  const { user, toast, error } = useApp();
  const [saved, done] = useState<Pack>(),
    [progress, set] = useState(false),
    [open, toggle] = useState(false);
  const shareFriends = useSharePack();
  const p = m.bundle!;
  async function collect() {
    if (progress || saved) return;
    set(true);
    try {
      const pack = await save({ collect: { peer: m.by, id: m.id } });
      done(pack);
      toast('Saved to Stickers');
    } catch (e) {
      error(e);
    } finally {
      set(false);
    }
  }
  return (
    <div className="pack-message" onClick={(e) => e.stopPropagation()}>
      <b>{p.name}</b>
      <small>
        {p.items.length} {p.items.length === 1 ? 'sticker' : 'stickers'}
      </small>
      <div>
        {p.items.slice(0, open ? 24 : 4).map((v) => (
          <Stamp key={v} value={v} />
        ))}
      </div>
      {p.items.length > 4 && <button onClick={() => toggle(!open)}>{open ? 'Show less' : 'View all stickers'}</button>}
      {m.by !== user.id && !m.ephemeral && (
        <button disabled={progress || !!saved} onClick={() => void collect()}>
          {saved ? (
            <>
              <Check size={15} /> Pack saved
            </>
          ) : progress ? (
            'Saving…'
          ) : (
            'Save pack'
          )}
        </button>
      )}
      {!m.ephemeral && !m.sending && !m.failed && (saved || m.by === user.id) && (
        <button onClick={() => shareFriends(saved || p)}>
          <Share2 size={15} /> Share pack
        </button>
      )}
    </div>
  );
}
