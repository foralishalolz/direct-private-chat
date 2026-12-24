import { Plus, Search, X } from './symbols';
import { useEffect, useState, useRef } from 'react';
import { ListChecks, Trash2, Check, Upload, Film, Sticker, Scissors, RotateCcw } from 'lucide-react';
import { pack, tokenFor, stickerLimit, stickerTypes, type StickerItem } from '@/lib/stickers';
import { Collections } from './Packs';
import { Stamp } from './GlassEmoji';
import { libraryRequest, saveSticker } from './sticker-upload';
import { useApp } from './store';

import CutoutEditor from './CutoutEditor';
import { capture } from './cutout';

export type PickStamp = (value: string, mini: boolean) => void;
let cache: { owner: string; items: StickerItem[] } | undefined;
export function StickerShelf({
  select,
  kind,
  sharePack,
  selectMany,
  term,
}: {
  select: PickStamp;
  term?: string;
  kind: StickerItem['kind'];
  sharePack?: (p: import('@/lib/model').StickerPack) => void;
  selectMany?: (tokens: string[]) => void;
}) {
  const { toast, desk, user } = useApp();
  const [limit, expand] = useState(32),
    [chosen, choose] = useState<string[]>();
  const [makingPack, makePack] = useState(false);
  const [items, setItems] = useState<StickerItem[] | undefined>(() =>
      cache?.owner === user.id ? cache.items : undefined,
    ),
    [query, search] = useState(''),
    [editing, edit] = useState(false),
    [removing, ask] = useState<StickerItem>();
  const [draft, setDraft] = useState<{ file: File; url: string }>(),
    [name, rename] = useState(''),
    [progress, setProgress] = useState<number>(),
    [error, warn] = useState(''),
    [loaded, ready] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    grid = useRef<HTMLDivElement>(null);
  const mini = kind === 'emoji',
    noun = mini ? 'emoji' : 'sticker',
    busy = progress !== undefined;
  const revision = useRef(0);
  const player = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState<HTMLCanvasElement>();
  const [cut, setCut] = useState<{ file: Blob; url: string }>();
  const [incoming, review] = useState<File[]>();
  const [auto, setAuto] = useState(false);
  useEffect(
    () => () => {
      if (cut) URL.revokeObjectURL(cut.url);
    },
    [cut],
  );
  function background() {
    if (cut) {
      setCut(undefined);
      warn('');
      ready(false);
      return;
    }
    const item = player.current?.querySelector('img,video');
    if (!(item instanceof HTMLImageElement || item instanceof HTMLVideoElement)) return;
    try {
      setPhoto(capture(item));
      warn('');
    } catch (e) {
      warn((e as Error).message);
    }
  }
  useEffect(() => {
    if (items) cache = { owner: user.id, items };
  }, [items, user.id]);
  useEffect(() => {
    const abort = new AbortController(),
      seq = revision.current;
    void libraryRequest<StickerItem[]>('', { signal: abort.signal })
      .then((rows) => {
        if (!abort.signal.aborted && seq === revision.current) setItems(rows);
      })
      .catch(() => {
        if (!abort.signal.aborted) warn('Could not load saved items. Reopen to retry.');
      });
    return () => abort.abort();
  }, [user.id]);
  function pick(token: string) {
    if (!chosen) return select(token, mini);
    if (chosen.includes(token)) choose(chosen.filter((t) => t !== token));
    else if (chosen.length < 24) choose([...chosen, token]);
    else toast('Choose up to 24 stickers');
  }
  useEffect(
    () => () => {
      if (draft) URL.revokeObjectURL(draft.url);
    },
    [draft],
  );
  function preview(file?: File) {
    if (!file) return;
    warn('');
    if (!file.size || file.size > stickerLimit || !stickerTypes.includes(file.type)) {
      warn('Choose a PNG, WebP, GIF, JPEG, MP4, MOV or WebM up to 20 MB.');
      return;
    }
    ready(false);
    setDraft({ file, url: URL.createObjectURL(file) });
    rename(file.name.replace(/\.[^.]+$/, '').slice(0, 40));
  }
  async function batch(files: File[]) {
    review(undefined);
    setProgress(0);
    warn('');
    try {
      const { importStickers } = await import('./sticker-batch');
      const { saved, skipped } = await importStickers(files, setProgress, kind, auto);
      revision.current++;
      setItems((prev) => [...saved, ...(prev || [])]);
      search('');
      edit(false);
      const result = `${saved.length} ${mini ? 'emojis' : 'stickers'} saved`;
      toast(result);
      if (skipped || !saved.length)
        warn(
          auto
            ? `${result} · ${skipped} skipped. Open skipped images individually to refine them.`
            : `${result} · ${skipped} skipped. Use images or videos up to 20 MB each (500 files / 512 MB per batch).`,
        );
    } catch {
      warn('Could not import files. Try a smaller batch.');
    } finally {
      setProgress(undefined);
    }
  }
  async function save() {
    if (!draft || busy || !name.trim() || !loaded) return;
    try {
      setProgress(0);
      warn('');
      const item = await saveSticker(cut?.file || draft.file, name, kind, setProgress);
      revision.current++;
      setItems((prev) => [item, ...(prev || [])]);
      setCut(undefined);
      setDraft(undefined);
      search('');
      edit(false);
      toast(mini ? 'Emoji saved' : 'Sticker saved');
    } catch (e) {
      warn((e as Error).message);
    } finally {
      setProgress(undefined);
    }
  }
  async function remove() {
    if (!removing) return;
    try {
      await libraryRequest('?remove=' + removing.id, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      revision.current++;
      setItems((prev) => prev?.filter((i) => i.id !== removing.id));
      ask(undefined);
      edit(false);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  const match = (s: string) => s.toLowerCase().includes((term ?? query).trim().toLowerCase());
  const mine = items?.filter((i) => i.kind === kind && match(i.name));
  const builtins = mini ? [] : Object.entries(pack).filter(([, entry]) => match(entry.join(' ')) || match('Love'));
  const bad = () => {
    ready(false);
    warn('This device could not open the file. Try another format.');
  };
  return (
    <div className={mini ? 'stamp-shelf saved-inline mini-library' : 'stamp-shelf'}>
      <input
        hidden
        type="file"
        multiple
        accept={stickerTypes.join(',') + ',.zip'}
        aria-label={'Upload ' + noun}
        ref={input}
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 1 || /\.zip$/i.test(files[0]?.name)) {
            setAuto(false);
            warn('');
            review(files);
          } else preview(files[0]);
          e.target.value = '';
        }}
      />
      {photo && (
        <CutoutEditor
          source={photo}
          close={() => setPhoto(undefined)}
          apply={(file) => {
            setPhoto(undefined);
            ready(false);
            setCut({ file, url: URL.createObjectURL(file) });
          }}
        />
      )}
      {error && (
        <div role="alert" className="stamp-error">
          {error}
        </div>
      )}
      {incoming ? (
        <div className="cut-batch">
          <strong>{incoming.length === 1 ? 'Import ZIP' : `Import ${incoming.length} files`}</strong>
          <label>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Remove backgrounds
          </label>
          {auto && <small>Still photos only. Videos, animations and images without a clear subject are skipped.</small>}
          <footer>
            <button onClick={() => review(undefined)}>Cancel</button>
            <button onClick={() => void batch(incoming)}>Import {mini ? 'emoji' : 'stickers'}</button>
          </footer>
        </div>
      ) : busy && !draft ? (
        <div className="stamp-confirm" role="status">
          <b>
            Importing {mini ? 'emoji' : 'stickers'} · {progress}%
          </b>
          <progress value={progress} max={100} />
        </div>
      ) : draft ? (
        <div className="stamp-editor">
          <div className="alpha-check" ref={player}>
            {!cut && draft.file.type.startsWith('video/') ? (
              <video
                playsInline
                muted
                autoPlay={desk.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches}
                loop
                src={draft.url}
                onLoadedData={() => ready(true)}
                onError={bad}
              />
            ) : (
              <img src={cut?.url || draft.url} alt="Upload preview" onLoad={() => ready(true)} onError={bad} />
            )}
          </div>
          <div>
            <strong>New {noun}</strong>
            <input
              aria-label="Name"
              placeholder="Name"
              value={name}
              maxLength={40}
              onChange={(e) => rename(e.target.value)}
              disabled={busy}
            />
            <button type="button" className="cut-open" disabled={busy || (!loaded && !cut)} onClick={background}>
              {cut ? <RotateCcw size={16} /> : <Scissors size={16} />}
              {cut ? 'Use original' : draft.file.type.startsWith('video/') ? 'Cut out frame' : 'Remove background'}
            </button>
            <small>
              {cut
                ? 'Transparent PNG'
                : draft.file.type.startsWith('video/')
                  ? 'Original video includes audio. Cutouts save one frame.'
                  : /gif|apng|webp/.test(draft.file.type)
                    ? 'Cutouts save one still frame.'
                    : 'Processed on this device.'}
            </small>
          </div>
          <footer>
            <button
              disabled={busy}
              onClick={() => {
                setCut(undefined);
                setDraft(undefined);
                warn('');
              }}
            >
              Cancel
            </button>
            <button className="gem-cta" disabled={!loaded || !name.trim() || busy} onClick={() => void save()}>
              <Check size={17} />
              {busy ? progress + '%' : 'Save ' + noun}
            </button>
          </footer>
        </div>
      ) : removing ? (
        <div className="stamp-confirm">
          <Stamp value={tokenFor(removing)} />
          <b>Remove {removing.name}?</b>
          <small>Sent copies stay in chats.</small>
          <footer>
            <button onClick={() => ask(undefined)}>Cancel</button>
            <button className="danger" onClick={() => void remove()}>
              Remove
            </button>
          </footer>
        </div>
      ) : mini ? (
        <div className="own-glyphs">
          <div className="rail" aria-label="Saved emoji">
            <button title="Add emoji" aria-label="Add emoji" onClick={() => input.current?.click()}>
              <Plus size={19} />
            </button>
            {mine?.map((item) => (
              <button
                key={item.id}
                aria-label={item.name}
                title={item.name}
                data-placement-token={!editing && !chosen ? tokenFor(item) : undefined}
                onClick={() => (editing ? ask(item) : pick(tokenFor(item)))}
              >
                <Stamp value={tokenFor(item)} label={item.name} />
                {editing && (
                  <i>
                    <X size={12} />
                  </i>
                )}
              </button>
            ))}
            {!mine?.length && !term && (
              <button className="emoji-hint" onClick={() => input.current?.click()}>
                Upload emoji
              </button>
            )}
          </div>
          {!!mine?.length && (
            <button
              className="manage-mine"
              aria-label="Manage saved emoji"
              aria-pressed={editing}
              onClick={() => edit(!editing)}
            >
              {editing ? <Check size={17} /> : <Trash2 size={16} />}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="emoji-row">
            <label>
              <Search size={15} />
              <input
                aria-label={'Search ' + noun + 's'}
                placeholder="Search stickers"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  expand(32);
                  grid.current?.scrollTo({ top: 0 });
                }}
              />
            </label>
            {selectMany && !editing && (
              <button
                aria-label="Select stickers"
                aria-pressed={!!chosen}
                onClick={() => {
                  makePack(false);
                  choose(chosen ? undefined : []);
                  grid.current?.scrollTo({ top: 0 });
                }}
              >
                <ListChecks size={19} />
              </button>
            )}
            {!chosen && !!items?.some((i) => i.kind === kind) && (
              <button aria-label="Manage saved items" aria-pressed={editing} onClick={() => edit(!editing)}>
                {editing ? <Check size={18} /> : <Trash2 size={17} />}
              </button>
            )}
            <button className="stamp-upload" aria-label={'Add ' + noun} onClick={() => input.current?.click()}>
              <Plus size={20} />
            </button>
          </div>
          {chosen && (
            <div className="multi-stamps">
              <button
                onClick={() => {
                  choose(undefined);
                  makePack(false);
                }}
              >
                Cancel
              </button>
              {selectMany && !makingPack && (
                <button disabled={!chosen.length} onClick={() => selectMany(chosen)}>
                  Send {chosen.length} selected
                </button>
              )}
            </div>
          )}
          <div
            ref={grid}
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 200 && limit < (mine?.length || 0))
                expand((n) => n + 32);
            }}
            className="emoji-scroll scroll"
          >
            {!editing && (
              <Collections
                pick={pick}
                key={user.id}
                share={sharePack}
                selected={chosen}
                query={query}
                start={(tokens) => {
                  makePack(true);
                  choose(tokens);
                  search('');
                  grid.current?.scrollTo({ top: 0 });
                }}
                finish={() => {
                  makePack(false);
                  choose(undefined);
                  search('');
                  grid.current?.scrollTo({ top: 0 });
                }}
              />
            )}
            {!items && !error && <p>Loading…</p>}
            {!!mine?.length && (
              <>
                <h4>{editing ? 'Choose an item to remove' : 'Saved'}</h4>
                <div className="stamp-grid">
                  {mine.slice(0, limit).map((item) => (
                    <button
                      key={item.id}
                      title={item.name}
                      aria-label={item.name}
                      aria-pressed={chosen?.includes(tokenFor(item))}
                      data-placement-token={!editing && !chosen ? tokenFor(item) : undefined}
                      onClick={() => (editing ? ask(item) : pick(tokenFor(item)))}
                    >
                      <Stamp value={tokenFor(item)} label={item.name} />
                      {chosen?.includes(tokenFor(item)) ? (
                        <i>{chosen.indexOf(tokenFor(item)) + 1}</i>
                      ) : editing ? (
                        <i>
                          <X size={14} />
                        </i>
                      ) : item.mime.startsWith('video/') ? (
                        <i>
                          <Film size={11} />
                        </i>
                      ) : null}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!mine?.length && !query && (
              <button className="make-stamp" onClick={() => input.current?.click()}>
                <Sticker />
                <span>
                  <b>Add stickers</b>
                  <small>Images, videos or ZIP</small>
                </span>
                <Upload size={18} />
              </button>
            )}
            {!editing && !!builtins.length && (
              <>
                <h4>Love &amp; feelings</h4>
                <div className="stamp-grid">
                  {builtins.map(([value, [name]]) => (
                    <button
                      key={value}
                      aria-label={name}
                      aria-pressed={chosen?.includes(value)}
                      data-placement-token={!chosen && !editing ? value : undefined}
                      onClick={() => pick(value)}
                    >
                      {chosen?.includes(value) && <i>{chosen.indexOf(value) + 1}</i>}
                      <Stamp value={value} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {!mine?.length && !builtins.length && query && <p>No matches</p>}
          </div>
        </>
      )}
    </div>
  );
}
