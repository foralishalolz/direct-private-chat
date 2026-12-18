import { useEffect, useEffectEvent, useState } from 'react';
import { Layers, Send, Trash2, ChevronRight } from 'lucide-react';
import type { Letter, StickerPack } from '@/lib/model';
import { customStamp, tokenFor } from '@/lib/stickers';
import { copySticker, libraryRequest } from './sticker-upload';
import { Stamp } from './GlassEmoji';
import { useApp } from './store';
type Pack = StickerPack & { id: string };
function save(data: StickerPack | { remove: string }) {
  return libraryRequest<Pack>('/packs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
}
export function Collections({
  pick,
  share,
  selected,
  finish,
  query,
}: {
  pick: (s: string) => void;
  share?: (p: StickerPack) => void;
  selected?: string[];
  finish: () => void;
  query: string;
}) {
  const [packs, load] = useState<Pack[]>([]),
    [expanded, expand] = useState(''),
    [name, rename] = useState(''),
    [busy, wait] = useState(false);
  const { user, toast, error } = useApp();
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
      const p = await save({ name, items: selected });
      load((old) => [p, ...old.filter((v) => v.id !== p.id)]);
      finish();
      rename('');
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
      <div className="pack-maker">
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
          Create pack
        </button>
      </div>
    );
  return (
    <>
      {packs
        .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
        .map((p) => (
          <section className="pack-collection" key={p.id}>
            <div className="pack-line">
              <button
                className="pack-info"
                aria-expanded={expanded === p.id}
                onClick={() => expand(expanded === p.id ? '' : p.id)}
              >
                <Layers size={17} />
                <b>{p.name}</b>
                <small>{p.items.length}</small>
                <ChevronRight size={15} />
              </button>
              {share && (
                <button aria-label={'Share ' + p.name} onClick={() => share({ name: p.name, items: p.items })}>
                  <Send size={15} />
                  Share
                </button>
              )}
              {expanded === p.id && (
                <button disabled={busy} aria-label={'Remove ' + p.name} onClick={() => void remove(p)}>
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            {expanded === p.id && (
              <div className="stamp-grid">
                {p.items.map((v, i) => (
                  <button key={v} aria-label={p.name + ' sticker ' + (i + 1)} onClick={() => pick(v)}>
                    <Stamp value={v} />
                  </button>
                ))}
              </div>
            )}
          </section>
        ))}
    </>
  );
}
export function PackMessage({ m }: { m: Letter }) {
  const { user, toast, error } = useApp();
  const [saved, done] = useState(false),
    [progress, set] = useState(0),
    [open, toggle] = useState(false);
  const p = m.bundle!;
  async function collect() {
    if (progress || saved) return;
    try {
      const items: string[] = [];
      for (const [i, token] of p.items.entries()) {
        set(i + 1);
        items.push(customStamp.test(token) ? tokenFor(await copySticker(token)) : token);
      }
      await save({ name: p.name, items: [...new Set(items)] });
      done(true);
      toast('Saved to Stickers');
    } catch (e) {
      error(e);
    } finally {
      set(0);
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
        <button disabled={!!progress || saved} onClick={() => void collect()}>
          {saved ? 'Pack saved' : progress ? 'Saving ' + progress + ' / ' + p.items.length : 'Save pack'}
        </button>
      )}
    </div>
  );
}
