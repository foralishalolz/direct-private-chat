import { RichEmoji } from './GlassEmoji';
import { ProfileExtras } from './ProfileEditor';
import { hasPhoto } from '@/lib/model';
import { FollowButton, FollowList } from './Follows';
import { FriendButton, FriendList } from './Friends';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Copy, Heart, Link2, SearchIcon, Share, UserRoundPlus, UsersRound, X } from 'lucide-react';
import { firstName, match, real, type Person } from '@/lib/model';
import { request } from './api';
import { useApp } from './store';
import { Avatar, Empty, Row, Search, Segments, Sheet } from './UI';
import { Icon } from './icons';
import { SafetyRows, MatchRows } from './Safety';

export function ProfileLink({ close, back }: { close: () => void; back?: () => void }) {
  const { user, toast } = useApp();
  const url = location.origin + '/?user=' + encodeURIComponent(user.username);
  const [copied, set] = useState(false),
    link = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      set(true);
      toast('Profile link copied');
    } catch {
      link.current?.focus();
      link.current?.select();
      if (document.execCommand('copy')) {
        set(true);
        toast('Profile link copied');
      }
    }
  }
  return (
    <Sheet title="Share Profile" close={close} back={back}>
      <div className="share-profile">
        <div className="share-id">
          <Avatar person={user} size={86} />
          <h2>{user.name}</h2>
          <p>@{user.username}</p>
          <span>
            <Icon name="Messages" size={17} />
            bitchat
          </span>
        </div>
        <div className="copy-box">
          <Link2 size={18} />
          <input value={url} readOnly ref={link} onFocus={(e) => e.target.select()} aria-label="Profile link" />
          <button aria-label="Copy link" onClick={copy}>
            {copied ? <Check /> : <Copy size={17} />}
          </button>
        </div>
        <button
          className="primary"
          onClick={async () => {
            if (!navigator.share) {
              void copy();
              return;
            }
            try {
              await navigator.share({
                title: 'bitchat · ' + user.name,
                text: `Find me on bitchat @${user.username}`,
                url,
              });
            } catch (e) {
              if ((e as Error).name !== 'AbortError') void copy();
            }
          }}
        >
          <Share size={18} />
          Share Link
        </button>
      </div>
    </Sheet>
  );
}
function ProfileCard({ person: p, close, back }: { person: Person; close: () => void; back: () => void }) {
  const { open, showPhoto, startCall, desk, update, user, joinFor } = useApp(),
    id = p.id;
  const favorite = desk.favorites.includes(id),
    needsAccount = real(id) && !user.registered;
  return (
    <Sheet title="Profile" back={back} close={close}>
      <div className="found-card">
        <div className="contact-hero">
          <button onClick={() => hasPhoto(p.pic) && showPhoto({ url: p.pic, temporary: true })}>
            <Avatar person={p} size={100} />
          </button>
          <h2>{p.name}</h2>
          <p>@{p.username}</p>
          {!!p.bio && (
            <span>
              <RichEmoji text={p.bio} />
            </span>
          )}
          <ProfileExtras person={p} />
        </div>
        <div className="contact-actions">
          <button
            className="glass"
            onClick={() => {
              close();
              open(id);
            }}
          >
            <Icon name="Messages" size={23} />
            Message
          </button>
          <button
            className="glass"
            onClick={() => {
              close();
              startCall(id);
            }}
          >
            <Icon name="Phone" size={21} />
            Call
          </button>
          <button
            className="glass"
            onClick={() => {
              if (needsAccount) {
                close();
                joinFor(p.username);
                return;
              }
              update((d) => {
                d.favorites = favorite ? d.favorites.filter((k) => k !== id) : [id, ...d.favorites];
              });
            }}
          >
            <Heart size={22} fill={favorite ? 'currentColor' : 'none'} />
            {favorite ? 'Favorited' : 'Favorite'}
          </button>
        </div>
        <div className="connection-buttons">
          <FollowButton person={p} wide />
          <FriendButton person={p} />
        </div>
        {needsAccount ? (
          <button
            className="primary"
            onClick={() => {
              close();
              joinFor(p.username);
            }}
          >
            Join bitchat to connect
          </button>
        ) : (
          <>
            <MatchRows id={id} close={close} jump />
            <SafetyRows id={id} close={close} />
          </>
        )}
      </div>
    </Sheet>
  );
}
const modes = ['People', 'Follows', 'Requests'] as const;
export default function Discover() {
  const {
    finder,
    follows,
    followRequests,
    showDiscovery,
    find,
    user,
    desk,
    people,
    rooms,
    update,
    setRegister,
    joinFor,
    blockedIds,
    startCall,
    open,
    remember,
    act,
    buzz,
    toast,
  } = useApp();
  const [q, input] = useState(finder?.query || ''),
    [mode, switchTo] = useState<(typeof modes)[number]>(finder?.section || 'People');
  const [selected, pick] = useState(finder?.profileId || ''),
    [link, share] = useState(false),
    [network, results] = useState<Person[]>([]),
    [status, setStatus] = useState('loading');
  const [friends, showFriends] = useState(false);
  const [reload, refresh] = useState(0);
  const term = q.trim().toLowerCase().replace(/^@/, '');
  useEffect(() => {
    if (mode !== 'People' || selected || (!term && !showDiscovery)) return;
    const abort = new AbortController();
    const t = setTimeout(
      () => {
        setStatus('loading');
        request<{ people: Person[] }>('sync?q=' + encodeURIComponent(q.trim()), undefined, abort.signal)
          .then((r) => {
            if (!abort.signal.aborted) {
              results(r.people || []);
              setStatus('ready');
            }
          })
          .catch(() => {
            if (!abort.signal.aborted) setStatus('error');
          });
      },
      q ? 145 : 5,
    );
    return () => {
      abort.abort();
      clearTimeout(t);
    };
  }, [q, reload, term, showDiscovery, selected, mode]);
  useEffect(() => {
    const tick = setInterval(() => {
      if (!document.hidden) refresh((n) => n + 1);
    }, 18000);
    return () => clearInterval(tick);
  }, []);
  const pending = Object.entries(rooms).flatMap(([id, r]) => {
    const message = r.letters.find((m) => m.kind === 'request' && !m.declined);
    return message && people[id] ? [{ p: people[id], message }] : [];
  });
  const recent = (desk.recents || [])
    .filter((k) => real(k) && !blockedIds.includes(k))
    .map((id) => network.find((p) => p.id === id) || people[id])
    .filter((v): v is Person => !!v);
  const matches = (!term && !showDiscovery ? [] : network).filter(
    (p) => !blockedIds.includes(p.id) && match(p, term) && (term || !recent.some((k) => k.id === p.id)),
  );
  const close = () => find(null);
  function choose(p: Person, action: 'contact' | 'call' | 'chat') {
    remember([p]);
    update((d) => {
      d.recents = [p.id, ...(d.recents || []).filter((i) => i !== p.id)].slice(0, 6);
    });
    if (action === 'contact') {
      pick(p.id);
      return;
    }
    if (real(p.id) && !user.registered) {
      close();
      joinFor(p.username);
      return;
    }
    close();
    if (action === 'call') startCall(p.id);
    else open(p.id);
  }
  function row(p: Person, remove = false) {
    return (
      <div className="person-row discovery-user" key={p.id}>
        <button className="person-pick" onClick={() => choose(p, 'contact')}>
          <Avatar person={p} size={50} />
          <span>
            <b>{p.name}</b>
            <small>@{p.username}</small>
          </span>
        </button>
        <FollowButton person={p} />
        <button
          className="soft-icon"
          title={'Message ' + p.name}
          aria-label={'Message ' + p.name}
          onClick={() => choose(p, 'chat')}
        >
          <Icon name="Messages" size={19} />
        </button>
        <button
          className="soft-icon"
          title={'Call ' + p.name}
          aria-label={'Call ' + p.name}
          onClick={() => choose(p, 'call')}
        >
          <Icon name="Phone" size={17} />
        </button>
        {remove && (
          <button
            className="muted"
            aria-label="Remove search"
            onClick={() =>
              update((d) => {
                d.recents = d.recents?.filter((k) => k !== p.id);
              })
            }
          >
            <X size={17} />
          </button>
        )}
      </div>
    );
  }
  const profile = people[selected] || network.find((p) => p.id === selected);
  if (link) return <ProfileLink close={close} back={() => share(false)} />;
  if (selected && profile) return <ProfileCard person={profile} close={close} back={() => pick('')} />;
  return (
    <Sheet title={showDiscovery ? 'Find People' : 'People'} className="discover-layer" large close={close}>
      <div className="discover-top">
        <Search
          placeholder="Search name or @username"
          value={q}
          onChange={(v) => {
            input(v);
            switchTo('People');
            setStatus('loading');
          }}
        />
        <Segments
          options={modes}
          value={mode}
          onChange={(next) => {
            if (mode !== next) {
              switchTo(next);
              input('');
              results([]);
            }
          }}
        />
        {pending.length + followRequests > 0 && (
          <span className="request-count">{pending.length + followRequests}</span>
        )}
      </div>
      {mode === 'People' ? (
        <>
          {!term && (
            <div className="grouped">
              <Row
                icon={user.registered ? <Share /> : <UserRoundPlus />}
                onClick={() => {
                  if (user.registered) share(true);
                  else {
                    close();
                    setRegister(true);
                  }
                }}
              >
                {user.registered ? 'Share my profile' : 'Create a searchable profile'}
              </Row>
            </div>
          )}
          {status === 'error' && (
            <button className="search-retry" onClick={() => refresh((n) => n + 1)}>
              Couldn’t refresh accounts. Retry
            </button>
          )}
          {!term && (
            <button className="history-open" onClick={() => showFriends(true)}>
              Friends and requests
            </button>
          )}
          {friends && <FriendList close={() => showFriends(false)} back={() => showFriends(false)} />}
          {matches.length > 0 && (
            <>
              <h4>{term ? 'On bitchat' : 'Friends of friends'}</h4>
              <div className="person-list">{matches.map((p) => row(p))}</div>
            </>
          )}
          {!term && !!recent.length && (
            <>
              <h4 className="recent-caption">
                Recent
                <button
                  onClick={() =>
                    update((d) => {
                      d.recents = [];
                    })
                  }
                >
                  Clear
                </button>
              </h4>
              <div className="person-list">{recent.map((p) => row(p, true))}</div>
            </>
          )}
          {!term && !showDiscovery && !recent.length && (
            <Empty
              icon={<SearchIcon size={39} />}
              text="Search by name or @username"
              detail="Tap Follow to send a request."
            />
          )}
          {(!!term || showDiscovery) &&
            !matches.length &&
            (term || !recent.length) &&
            (status === 'loading' ? (
              <div className="searching">
                <i />
                Searching bitchat…
              </div>
            ) : (
              <Empty
                icon={<SearchIcon size={39} />}
                text={term ? 'No people found' : 'Invite someone to bitchat'}
                detail={term ? 'Try a different name or username.' : 'Share your profile link to start a conversation.'}
              />
            ))}
        </>
      ) : mode === 'Follows' ? (
        <>
          <FollowList pending={false} inspect={(p) => choose(p, 'contact')} />
          {!follows.some((f) => f.accepted) && (
            <Empty icon={<UsersRound size={43} />} text="No follows yet" detail="Search for someone and tap Follow." />
          )}
        </>
      ) : (
        <div className="pending-list">
          <FollowList pending inspect={(p) => choose(p, 'contact')} />
          {!!pending.length && <h4>Love Space requests</h4>}
          {!pending.length && !follows.some((f) => !f.accepted) && (
            <Empty icon={<UsersRound size={43} />} text="No pending requests" />
          )}
          {pending.map(({ p, message: m }) => (
            <div className="pending-card" key={m.id}>
              <button onClick={() => choose(p, 'chat')}>
                <Avatar person={p} />
                <span>
                  <b>{p.name}</b>
                  <small>{m.by === user.id ? 'Sent' : 'Received'} · Couple request</small>
                </span>
                <ChevronRight size={18} />
              </button>
              <div>
                {m.by === user.id ? (
                  <button className="secondary" onClick={() => act(p.id, { op: 'undo', id: m.id })}>
                    Cancel Request
                  </button>
                ) : (
                  <>
                    <button className="secondary" onClick={() => act(p.id, { op: 'decline', id: m.id })}>
                      Decline
                    </button>
                    <button
                      className="primary"
                      onClick={() => {
                        act(p.id, { op: 'couple', on: true });
                        buzz();
                        close();
                        open(p.id);
                        toast('Connected with ' + firstName(p));
                      }}
                    >
                      Accept
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
