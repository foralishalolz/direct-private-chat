import { FriendButton } from './Friends';
import { Bin, AlertIcon } from '@/ui/icons';
import { useState } from 'react';
import { Archive, ArchiveRestore, Check, ChevronRight, CircleDashed, Palette, Pin, Plus } from 'lucide-react';
import { useApp } from './store';
import { pictures, themes, type Draft } from '@/lib/model';
import { Avatar, Confirm, PersonRow, Row, Sheet, Switch } from './UI';
import { Icon } from './icons';
import { MatchRows, SafetyRows } from './Safety';
import { PhotoGrid } from './Photos';

export function Contact({
  close,
  theme,
  space,
}: {
  close: () => void;
  theme: () => void;
  space: () => void;
}) {
  const {
    people,
    chatId: id,
    desk,
    room,
    act,
    pref,
    erase,
    open,
    startCall,
    showGames,
    showPhoto,

    posts,
    showStory,
  } = useApp();
  const r = room(id),
    p = people[id],
    current = desk.prefs[id] || {},
    archived = current.folder === 'Archived',
    pin = !!current.pin;
  const [confirm, setConfirm] = useState(false),
    post = posts.find((v) => v.by === id && v.story);
  const photos = r.letters.filter((m) => m.kind === 'photo' && !m.ephemeral && m.url).reverse();
  if (confirm)
    return (
      <Confirm
        title="Delete Conversation?"
        text="This permanently removes these messages from your inbox."
        action={() => {
          erase(id);
          close();
        }}
        close={() => setConfirm(false)}
      />
    );
  return (
    <Sheet title="Contact Info" close={close} large>
      <div className="contact-info">
        <div className="contact-hero">
          <button onClick={() => (post ? showStory(post.id) : !p.members && showPhoto({ url: p.pic }))}>
            <Avatar person={p} size={96} ring={post ? 'story' : ''} />
          </button>
          <h2>{p.name}</h2>
          <p>{p.members ? p.members.length + 1 + ' members' : '@' + p.username}</p>
        </div>
        <FriendButton person={p} />
        <div className="contact-actions">
          <button className="glass" onClick={close}>
            <Icon name="Messages" size={24} />
            Message
          </button>
          <button
            className="glass"
            onClick={() => {
              startCall(p.members?.[0] || id);
              close();
            }}
          >
            <Icon name="Phone" size={22} />
            Call
          </button>
          {!p.members && (
            <button
              className="glass"
              onClick={() => {
                close();
                showGames({ peer: id });
              }}
            >
              <Icon name="playpad" size={24} />
              Games
            </button>
          )}
          <button className="glass" onClick={theme}>
            <Palette size={23} />
            Themes
          </button>
        </div>
        {p.members && (
          <div className="grouped">
            {p.members.map((k) => (
              <PersonRow
                key={k}
                p={people[k]}
                select={() => {
                  close();
                  open(k);
                }}
                call={() => startCall(k)}
              />
            ))}
          </div>
        )}
        <div className="grouped">
          <Row
            icon={<Palette />}
            onClick={theme}
            end={
              <>
                <small>{current.theme || themes[0]}</small>
                <ChevronRight size={17} />
              </>
            }
          >
            Chat Theme
          </Row>
          <Row
            icon={<AlertIcon muted />}
            end={
              <Switch
                label="Hide Alerts"
                on={!!current.muted}
                toggle={() => pref(id, { muted: !current.muted })}
              />
            }
          >
            Hide Alerts
          </Row>
          <Row
            icon={<Pin />}
            end={
              <Switch
                label="Pin Conversation"
                on={pin}
                toggle={() => pref(id, { pin: pin ? undefined : -Date.now() })}
              />
            }
          >
            Pin Conversation
          </Row>
          <Row
            icon={<CircleDashed />}
            end={
              <Switch
                label="Vanish Mode"
                on={r.vanish}
                toggle={() => act(id, { op: 'vanish', on: !r.vanish })}
              />
            }
          >
            Vanish Mode
          </Row>
        </div>
        {!p.members && <MatchRows id={id} close={close} space={space} />}
        {!!photos.length && (
          <>
            <h4>Photos</h4>
            <div className="picture-grid">
              {photos.map((m) => (
                <button key={m.id} onClick={() => showPhoto({ url: m.url! })}>
                  <img src={m.url} alt="Photo" />
                </button>
              ))}
            </div>
          </>
        )}
        <SafetyRows id={id} close={close} />
        <div className="grouped">
          <Row
            icon={archived ? <ArchiveRestore /> : <Archive />}
            onClick={() => {
              pref(id, { folder: archived ? 'Messages' : 'Archived' });
              close();
            }}
          >
            {archived ? 'Unarchive' : 'Archive'}
          </Row>
          <Row icon={<Bin />} danger onClick={() => setConfirm(true)}>
            Delete Conversation
          </Row>
        </div>
      </div>
    </Sheet>
  );
}
export function ThemePicker({ close, back }: { close: () => void; back: () => void }) {
  const { chatId: id, desk, pref, buzz } = useApp(),
    [choose, setChoose] = useState(false);
  const current = desk.prefs[id]?.theme || themes[0];
  function select(theme: string, wallpaper?: string) {
    pref(id, wallpaper ? { theme, wallpaper } : { theme });
    buzz();
    close();
  }
  if (choose)
    return (
      <Sheet title="Wallpaper" back={() => setChoose(false)} close={close}>
        <PhotoGrid peer={id} choose={(src) => select(themes[6], src)} />
      </Sheet>
    );
  return (
    <Sheet title="Chat Theme" close={close} back={back}>
      <div className="theme-grid">
        {themes.map((v, i) => (
          <button key={v} onClick={() => (i === 6 ? setChoose(true) : select(v))}>
            <span className={'theme-sample scheme-' + i}>
              <span
                className={'wall wall-' + i}
                style={
                  i === 6
                    ? { backgroundImage: `url(${desk.prefs[id]?.wallpaper || pictures[0]})` }
                    : undefined
                }
              />
              <i />
              <i />
              {v === current && (
                <b>
                  <Check size={16} strokeWidth={3} />
                </b>
              )}
            </span>
            {v}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
export function PollForm({ save, close }: { save: (m: Draft) => void; close: () => void }) {
  const [q, setQ] = useState(''),
    [items, setItems] = useState(['', '']);
  const options = items.map((s) => s.trim()).filter(Boolean);
  return (
    <Sheet title="New Poll" close={close}>
      <form
        className="form-block"
        onSubmit={(e) => {
          e.preventDefault();
          save({ kind: 'poll', text: q.trim(), options });
          close();
        }}
      >
        <input
          autoFocus
          placeholder="Ask a question"
          maxLength={160}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <h4>Options</h4>
        {items.map((v, i) => (
          <input
            key={i}
            aria-label={'Option ' + (i + 1)}
            value={v}
            placeholder={'Option ' + (i + 1)}
            maxLength={90}
            onChange={(e) => setItems(items.map((x, k) => (i === k ? e.target.value : x)))}
          />
        ))}
        {items.length < 6 && (
          <button type="button" className="secondary" onClick={() => setItems([...items, ''])}>
            <Plus size={17} />
            Add Option
          </button>
        )}
        <button
          className="primary"
          disabled={!q.trim() || options.length < 2 || new Set(options).size !== options.length}
        >
          Send Poll
        </button>
      </form>
    </Sheet>
  );
}
