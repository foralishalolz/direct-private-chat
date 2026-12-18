import { Stamp } from './GlassEmoji';
import { copySticker } from './sticker-upload';
import { customStamp, tokenFor } from '@/lib/stickers';
import { useState } from 'react';
import { Copy, Bookmark, Forward, Trash2, X } from 'lucide-react';
import { useApp } from './store';
import { type Letter } from '@/lib/model';
import { PersonRow, Search, Sheet, usePeople } from './UI';
import { upload } from './api';
import { localFile, forget } from './cache';
export function Selection({ messages, close }: { messages: Letter[]; close: () => void }) {
  const { update, chatId, toast, user, send, error } = useApp(),
    [forward, pick] = useState(false),
    [q, search] = useState(''),
    [busy, wait] = useState(false),
    list = usePeople(q);
  const saved = messages.filter((m) => !m.ephemeral && m.kind !== 'once');
  async function share(id: string) {
    if (busy) return;
    wait(true);
    try {
      for (const m of saved) {
        if (m.kind === 'pack' && m.bundle) {
          const items: string[] = [];
          for (const v of m.bundle.items) items.push(customStamp.test(v) ? tokenFor(await copySticker(v)) : v);
          send(id, { kind: 'pack', text: m.text, bundle: { name: m.bundle.name, items: [...new Set(items)] } });
        } else if (m.kind === 'sticker' && m.sticker) {
          const sticker = customStamp.test(m.sticker) ? tokenFor(await copySticker(m.sticker)) : m.sticker;
          send(id, { kind: 'sticker', sticker, mini: m.mini, text: m.text });
        } else if (m.kind === 'photo' && m.url) {
          const file = await localFile(user.id, m.url);
          const url = await upload(file, id);
          send(id, { kind: 'photo', text: 'Photo', url });
        } else if (m.kind === 'audio' && m.url) {
          const blob = await localFile(user.id, m.url);
          send(id, {
            kind: 'audio',
            text: m.text,
            duration: m.duration,
            url: await upload(blob, id),
          });
        } else send(id, { text: m.text });
      }
      close();
      toast('Forwarded');
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  if (forward)
    return (
      <Sheet title="Forward to" close={close} back={() => pick(false)}>
        <Search value={q} onChange={search} placeholder="Name or username" />
        {list.map((p) => (
          <PersonRow key={p.id} p={p} select={() => void share(p.id)} />
        ))}
      </Sheet>
    );
  return (
    <div className="select-bar glass">
      <button aria-label="Cancel selection" onClick={close}>
        <X />
        {messages.length}
      </button>
      <button
        disabled={!saved.length}
        aria-label="Copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(saved.map((m) => m.text).join('\n'));
            close();
            toast('Copied');
          } catch {
            toast('Clipboard unavailable');
          }
        }}
      >
        <Copy />
      </button>
      <button
        disabled={!saved.length}
        aria-label="Save"
        onClick={() => {
          update((d) => {
            d.bookmarks ??= {};
            const list = (d.bookmarks[chatId] ??= []);
            for (const m of saved) if (!list.some((l) => l.id === m.id)) list.push(m);
          });
          close();
          toast('Saved messages');
        }}
      >
        <Bookmark />
      </button>
      <button disabled={!saved.length} aria-label="Forward" onClick={() => pick(true)}>
        <Forward />
      </button>
      <button
        disabled={!messages.length}
        aria-label="Delete for me"
        onClick={() => {
          const ids = messages.map((m) => m.id);
          update((d) => {
            d.hidden ??= {};
            d.hidden[chatId] = [...new Set([...(d.hidden[chatId] || []), ...ids])];
            if (d.bookmarks) d.bookmarks[chatId] = (d.bookmarks[chatId] || []).filter((m) => !ids.includes(m.id));
          });
          for (const m of messages)
            if ((m.kind === 'photo' || m.kind === 'audio') && m.url) void forget(user.id, m.url);
          close();
          toast('Deleted for you');
        }}
      >
        <Trash2 />
      </button>
    </div>
  );
}
export function Saved({ close }: { close: () => void }) {
  const { desk, chatId, update, focusOn } = useApp(),
    items = desk.bookmarks?.[chatId] || [];
  return (
    <Sheet title="Saved messages" close={close}>
      <div className="notebook">
        {!items.length && <p>Select messages in the chat and tap the bookmark to save them.</p>}
        {items.map((m) => (
          <article key={m.id}>
            <small>{new Date(m.at).toLocaleString()}</small>
            <p>
              {m.sticker ? (
                <span className="stamp-lift">
                  <Stamp value={m.sticker} />
                </span>
              ) : (
                m.text
              )}
            </p>
            <div className="note-tools">
              <button
                onClick={() => {
                  close();
                  focusOn(m.id);
                }}
              >
                Show in chat
              </button>
              <button
                onClick={() =>
                  update((d) => {
                    if (d.bookmarks) d.bookmarks[chatId] = items.filter((l) => l.id !== m.id);
                  })
                }
              >
                Unsave
              </button>
            </div>
          </article>
        ))}
      </div>
    </Sheet>
  );
}
