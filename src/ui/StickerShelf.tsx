import { useEffect, useState, useRef } from 'react';
import { Plus, Trash2, Check, Upload, Search, Film, Smile, Sticker, X } from 'lucide-react';
import { pack, tokenFor, stickerLimit, stickerTypes, type StickerItem } from '@/lib/stickers';
import { Stamp } from './GlassEmoji';
import { libraryRequest, saveSticker } from './sticker-upload';
import { useApp } from './store';

export type PickStamp = (value: string, mini: boolean) => void;
export function StickerShelf({ select, kind }: { select: PickStamp; kind: StickerItem['kind'] }) {
  const { toast, desk } = useApp();
  const [items, setItems] = useState<StickerItem[]>(),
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
  useEffect(() => {
    const abort = new AbortController();
    void libraryRequest<StickerItem[]>('', { signal: abort.signal })
      .then((rows) =>
        setItems((old) => (old ? [...old, ...rows.filter((row) => !old.some((v) => v.id === row.id))] : rows)),
      )
      .catch(() => {
        if (!abort.signal.aborted) warn('Could not load saved items. Reopen to retry.');
      });
    return () => abort.abort();
  }, []);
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
    setProgress(0);
    warn('');
    try {
      const { importStickers } = await import('./sticker-batch');
      const { saved, skipped } = await importStickers(files, setProgress);
      setItems((prev) => [...saved, ...(prev || [])]);
      search('');
      edit(false);
      const result = `${saved.length} stickers saved`;
      toast(result);
      if (skipped || !saved.length)
        warn(
          `${result} · ${skipped} skipped. Use PNG, JPEG, WebP or GIF up to 20 MB each (500 images / 512 MB per batch).`,
        );
    } catch {
      warn('Could not import stickers. Try a smaller batch.');
    } finally {
      setProgress(undefined);
    }
  }
  async function save() {
    if (!draft || busy || !name.trim() || !loaded) return;
    try {
      setProgress(0);
      warn('');
      const item = await saveSticker(draft.file, name, kind, setProgress);
      setItems((prev) => [item, ...(prev || [])]);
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
      setItems((prev) => prev?.filter((i) => i.id !== removing.id));
      ask(undefined);
      edit(false);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const mine = items?.filter((i) => i.kind === kind && match(i.name));
  const builtins = mini ? [] : Object.entries(pack).filter(([, entry]) => match(entry.join(' ')) || match('Love'));
  const bad = () => {
    ready(false);
    warn('This device could not open the file. Try another format.');
  };
  return (
    <div className="stamp-shelf">
      <input
        hidden
        type="file"
        multiple={!mini}
        accept={stickerTypes.join(',') + (mini ? '' : ',.zip')}
        aria-label={'Upload ' + noun}
        ref={input}
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (!mini && (files.length > 1 || /\.zip$/i.test(files[0]?.name))) void batch(files);
          else preview(files[0]);
          e.target.value = '';
        }}
      />
      {error && (
        <div role="alert" className="stamp-error">
          {error}
        </div>
      )}
      {busy && !draft ? (
        <div className="stamp-confirm" role="status">
          <b>Importing stickers · {progress}%</b>
          <progress value={progress} max={100} />
        </div>
      ) : draft ? (
        <div className="stamp-editor">
          <div className="alpha-check">
            {draft.file.type.startsWith('video/') ? (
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
              <img src={draft.url} alt="Upload preview" onLoad={() => ready(true)} onError={bad} />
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
            <small>
              {draft.file.type.startsWith('video/')
                ? 'Loops muted. The original audio is still shared.'
                : 'Transparent backgrounds stay clear.'}
            </small>
          </div>
          <footer>
            <button
              disabled={busy}
              onClick={() => {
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
      ) : (
        <>
          <div className="emoji-row">
            <label>
              <Search size={15} />
              <input
                aria-label={'Search ' + noun + 's'}
                placeholder={mini ? 'Search custom emoji' : 'Search stickers'}
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  grid.current?.scrollTo({ top: 0 });
                }}
              />
            </label>
            {!!items?.some((i) => i.kind === kind) && (
              <button aria-label="Manage saved items" aria-pressed={editing} onClick={() => edit(!editing)}>
                {editing ? <Check size={18} /> : <Trash2 size={17} />}
              </button>
            )}
            <button className="stamp-upload" aria-label={'Add ' + noun} onClick={() => input.current?.click()}>
              <Plus size={20} />
            </button>
          </div>
          <div ref={grid} className={'emoji-scroll scroll ' + (mini ? 'mini-library' : '')}>
            {!items && !error && <p>Loading…</p>}
            {!!mine?.length && (
              <>
                <h4>{editing ? 'Choose an item to remove' : mini ? 'Saved' : 'Saved · + Add images or ZIP'}</h4>
                <div className="stamp-grid">
                  {mine.map((item) => (
                    <button
                      key={item.id}
                      title={item.name}
                      aria-label={item.name}
                      onClick={() => (editing ? ask(item) : select(tokenFor(item), mini))}
                    >
                      <Stamp value={tokenFor(item)} label={item.name} />
                      {editing ? (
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
                {mini ? <Smile /> : <Sticker />}
                <span>
                  <b>{mini ? 'Create an emoji' : 'Add stickers'}</b>
                  <small>
                    {mini ? 'Photo, transparent cutout or video · 20 MB' : 'Images or ZIP · 20 MB per image'}
                  </small>
                </span>
                <Upload size={18} />
              </button>
            )}
            {!editing && !!builtins.length && (
              <>
                <h4>Love &amp; feelings</h4>
                <div className="stamp-grid">
                  {builtins.map(([value, [name]]) => (
                    <button key={value} aria-label={name} onClick={() => select(value, false)}>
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
