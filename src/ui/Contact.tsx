import { Picture } from './Picture';
import { ProfileHero } from './ProfileHero';
import { NicknameEditor } from './Nickname';
import { hasPhoto } from '@/lib/model';

import { FriendButton } from './Friends';
import { Bin, AlertIcon } from '@/ui/icons';
import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronRight,
  CircleDashed,
  Palette,
  Pin,
  Tag,
  BookOpen,
  ListChecks,
} from 'lucide-react';
import { useApp } from './store';
import { themes } from '@/lib/model';
import { Confirm, PersonRow, Row, Sheet, Switch } from './UI';
import { Icon } from './icons';
import { MatchRows, SafetyRows } from './Safety';
import { effectiveLook } from './Wallpaper';

export function Contact({
  close,
  theme,
  space,
  options,
  notebook,
}: {
  options: () => void;
  notebook: (kind: 'note' | 'live') => void;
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
  const [editingName, editName] = useState(false);
  const [confirm, setConfirm] = useState(false),
    post = posts.find((v) => v.by === id && v.story);
  const photos = r.letters.filter((m) => m.kind === 'photo' && !m.ephemeral && m.url).reverse();
  if (editingName) return <NicknameEditor peer={id} close={() => editName(false)} />;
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
        <ProfileHero
          person={p}
          story={!!post}
          photo={() => {
            if (post) showStory(post.id);
            else if (!p.members && hasPhoto(p.pic)) showPhoto({ url: p.pic, temporary: true });
          }}
        >
          {current.nickname && (
            <button className="personal-name" aria-label="Change nickname" onClick={() => editName(true)}>
              <Tag size={14} />
              <span>{current.nickname}</span>
              <ChevronRight size={14} />
            </button>
          )}
        </ProfileHero>
        <div className="profile-visitor-actions">
          <FriendButton person={p} profile />
          <button className="secondary" onClick={close}>
            <Icon name="Messages" size={18} /> Message
          </button>
        </div>
        <div className="contact-actions shared-actions">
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
              Play together
            </button>
          )}
          {!p.members && (
            <>
              <button className="glass" onClick={() => notebook('note')}>
                <BookOpen size={20} />
                Journal
              </button>
              <button className="glass" onClick={() => notebook('live')}>
                <ListChecks size={20} />
                Live notes
              </button>
            </>
          )}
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
                <button
                  key={m.id}
                  onClick={(e) =>
                    showPhoto({
                      url: m.url!,
                      preview: e.currentTarget.querySelector('img')?.src,
                    })
                  }
                >
                  <Picture src={m.url!} alt="Photo" />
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
