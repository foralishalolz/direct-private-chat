import { RichEmoji } from './GlassEmoji';
import { ProfileExtras } from './ProfileEditor';
import { hasPhoto } from '@/lib/model';

import { FriendButton } from './Friends';
import { Bin, AlertIcon } from '@/ui/icons';
import { useState } from 'react';
import { Archive, ArchiveRestore, Check, ChevronRight, CircleDashed, Palette, Pin, Plus } from 'lucide-react';
import { useApp } from './store';
import { themes, type Draft } from '@/lib/model';
import { Avatar, Confirm, PersonRow, Row, Sheet, Switch } from './UI';
import { Icon } from './icons';
import { MatchRows, SafetyRows } from './Safety';
import { effectiveLook } from './Wallpaper';

export function Contact({
  close,
  theme,
  space,
  options,
}: {
  options: () => void;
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
  const [nickname, setNickname] = useState(current.nickname || '');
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
          <button
            onClick={() =>
              post ? showStory(post.id) : !p.members && hasPhoto(p.pic) && showPhoto({ url: p.pic, temporary: true })
            }
          >
            <Avatar person={p} size={96} ring={post ? 'story' : ''} />
          </button>
          <h2>{p.name}</h2>
          <p>{p.members ? p.members.length + 1 + ' members' : '@' + p.username}</p>
          {p.bio && (
            <span>
              <RichEmoji text={p.bio} />
            </span>
          )}
          <ProfileExtras person={p} />
        </div>
        <form
          className="nick-form"
          onSubmit={(e) => {
            e.preventDefault();
            pref(id, { nickname: nickname.trim() || undefined });
            setNickname(nickname.trim());
            close();
          }}
        >
          <label>
            Nickname
            <input
              maxLength={40}
              aria-label="Nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={p.name}
            />
          </label>
          <button className="blue" disabled={nickname.trim() === (current.nickname || '')}>
            Save
          </button>
        </form>
        <div className="connection-buttons">
          <FriendButton person={p} />
        </div>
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
        <div className="grouped">
          <Row icon={<Icon name="more" />} onClick={options}>
            Chat options
          </Row>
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
                <small>{effectiveLook(current, r.bond).theme}</small>
                <ChevronRight size={17} />
              </>
            }
          >
            Chat Theme
          </Row>
          <Row
            icon={<AlertIcon muted />}
            end={<Switch label="Hide Alerts" on={!!current.muted} toggle={() => pref(id, { muted: !current.muted })} />}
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
            end={<Switch label="Vanish Mode" on={r.vanish} toggle={() => act(id, { op: 'vanish', on: !r.vanish })} />}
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
