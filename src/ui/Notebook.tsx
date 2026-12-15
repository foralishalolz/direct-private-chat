import { useEffect, useState } from 'react';
import { request } from './api';
import { Sheet } from './UI';
import { useApp } from './store';
import { PhotoGrid } from './Photos';
import { CalendarClock, ImagePlus, ListChecks, Send, Trash2 } from 'lucide-react';
type Kind = 'note' | 'live' | 'capsule' | 'later';
type Plan = {
  id: string;
  owner: string;
  peer: string;
  version: number;
  body: string;
  due?: number;
  image?: string;
  voice?: number;
  kind: Kind;
  changed: number;
};
const titles = { note: 'Journal', live: 'Live notes', capsule: 'Time capsule', later: 'Send later' };
export function Notebook({ initial, peer, close }: { initial: Kind; peer?: string; close: () => void }) {
  const { user, people, directory, toast, error, send, desk } = useApp();
  const [kind, mode] = useState(initial),
    [recipient, pick] = useState(peer || ''),
    [body, write] = useState(''),
    [date, when] = useState(''),
    [image, attach] = useState(''),
    [photo, photos] = useState(false),
    [editing, edit] = useState<Plan>(),
    [items, set] = useState<Plan[]>([]),
    [busy, wait] = useState(false),
    [version, refresh] = useState(0);
  const timed = kind === 'capsule' || kind === 'later';
  useEffect(() => {
    let active = true;
    function load() {
      void request<Plan[]>('plans')
        .then((v) => {
          if (active) set(v);
        })
        .catch(() => {});
    }
    load();
    window.addEventListener('bc:notes', load);
    const t = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(t);
      window.removeEventListener('bc:notes', load);
    };
  }, [version]);
  const list = items.filter((p) =>
    timed
      ? p.due && (!peer || p.peer === peer)
      : p.kind === kind && (kind === 'note' || p.peer === recipient || p.owner === recipient),
  );
  async function save() {
    if (busy) return;
    if (timed && (!date || new Date(date).getTime() <= Date.now())) return toast('Choose a future date and time');
    wait(true);
    try {
      await request('plans', {
        kind,
        peer: recipient,
        options:
          kind === 'later' && body.trim()
            ? {
                font: desk.defaultFont,
                style: desk.defaultStyle,
                fx: desk.defaultEffect === 'None' ? undefined : desk.defaultEffect,
              }
            : undefined,
        body,
        due: timed ? new Date(date).getTime() : undefined,
        image: image.split('/').at(-1),
        id: editing?.id,
        version: editing?.version,
      });
      toast(timed ? 'Scheduled' : 'Note saved');
      write('');
      when('');
      edit(undefined);
      attach('');
      refresh((n) => n + 1);
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  if (photo)
    return (
      <Sheet title="Attach photo" back={() => photos(false)} close={close}>
        <PhotoGrid
          peer={recipient}

          choose={(v) => {
            attach(v);
            photos(false);
          }}
        />
      </Sheet>
    );
  return (
    <Sheet title={titles[kind]} close={close}>
      <div className="notebook">
        <div className="note-tabs rail">
          {(Object.keys(titles) as Kind[]).map((k) => (
            <button
              key={k}
              aria-pressed={kind === k}
              onClick={() => {
                if (kind !== k) {
                  mode(k);
                  edit(undefined);
                  attach('');
                  write('');
                  when('');
                }
              }}
            >
              {titles[k]}
            </button>
          ))}
        </div>
        {kind !== 'note' && !peer && (
          <select
            aria-label="Recipient"
            value={recipient}
            onChange={(e) => {
              pick(e.target.value);
              attach('');
              if (editing) write('');
              edit(undefined);
            }}
          >
            <option value="">Choose a conversation</option>
            {directory.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <p className="helper">
          {
            {
              note: 'Only you can see your journal. Send or schedule any entry when you’re ready.',
              live: 'Both of you can edit. Saved changes appear live.',
              later: 'Delivered within a minute of your chosen local time, even if you’re offline.',
              capsule:
                'A surprise for ' + (people[recipient]?.name || 'a friend') + '. Sealed until the time you choose.',
            }[kind]
          }
        </p>
        <textarea
          value={body}
          placeholder={timed ? 'Write a message…' : 'Add a quick note, list or plan…'}
          maxLength={4900}
          onChange={(e) => write(e.target.value)}
        />
        <div className="note-tools">
          <button onClick={() => write((v) => v + (v ? '\n' : '') + '☐ ')}>
            <ListChecks size={18} />
            List
          </button>
          {timed && (
            <button disabled={!recipient} onClick={() => (image ? attach('') : photos(true))}>
              <ImagePlus size={18} />
              {image ? 'Remove photo' : 'Photo'}
            </button>
          )}
        </div>
        {image && <img className="tiny-photo" src={image} alt="Attachment" />}
        {timed && (
          <input type="datetime-local" aria-label="Delivery time" value={date} onChange={(e) => when(e.target.value)} />
        )}
        {editing && list.some((i) => i.id === editing.id && i.version !== editing.version) && (
          <p className="helper danger">A newer version is below. Copy any changes before reopening it.</p>
        )}
        <button
          className="primary"
          disabled={busy || (!body.trim() && !image) || (kind !== 'note' && !recipient)}
          onClick={save}
        >
          {busy
            ? 'Saving…'
            : timed
              ? kind === 'later'
                ? 'Schedule message'
                : 'Seal capsule'
              : editing
                ? 'Save changes'
                : 'Save note'}
        </button>
        {editing && (
          <button
            onClick={() => {
              edit(undefined);
              write('');
            }}
          >
            Cancel edit
          </button>
        )}
        <h4>{timed ? 'Scheduled' : kind === 'note' ? 'My notes' : 'Shared notes'}</h4>
        {list.map((i) => (
          <article key={i.id}>
            <small>
              {titles[i.kind]} · {new Date(i.due || i.changed).toLocaleString()}{' '}
              {i.due && people[i.peer] ? ' · ' + people[i.peer].name : ''}
            </small>
            <p>
              {i.body}
              {i.voice != null ? ' Voice note' : i.image ? ' 📷' : ''}
            </p>
            {!i.due &&
              i.body.split('\n').map((line, j) =>
                /^[☐☑]/.test(line) ? (
                  <button
                    key={j}
                    className="list-item"
                    onClick={async () => {
                      try {
                        const lines = i.body.split('\n');
                        lines[j] = (line[0] === '☐' ? '☑' : '☐') + line.slice(1);
                        await request('plans', {
                          kind: i.kind,
                          peer: recipient,
                          id: i.id,
                          version: i.version,
                          body: lines.join('\n'),
                        });
                        refresh((n) => n + 1);
                      } catch (e) {
                        error(e);
                      }
                    }}
                  >
                    {line}
                  </button>
                ) : null,
              )}
            <div className="note-tools">
              {!i.due && (
                <>
                  <button
                    onClick={() => {
                      edit(i);
                      write(i.body);
                    }}
                  >
                    Edit
                  </button>
                  {recipient && (
                    <button
                      onClick={() => {
                        send(recipient, { text: i.body });
                        close();
                      }}
                    >
                      <Send size={16} />
                      Send
                    </button>
                  )}
                  <button
                    onClick={() => {
                      mode('later');
                      edit(undefined);
                      write(i.body);
                    }}
                  >
                    <CalendarClock size={16} />
                    Schedule
                  </button>
                </>
              )}
              {i.owner === user.id && (
                <button
                  onClick={async () => {
                    try {
                      await request('plans', { op: 'delete', id: i.id });
                      refresh((n) => n + 1);
                    } catch (e) {
                      error(e);
                    }
                  }}
                >
                  <Trash2 size={16} />
                  {i.due ? 'Cancel' : 'Delete'}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </Sheet>
  );
}
