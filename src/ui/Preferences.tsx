import { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  ArchiveRestore,
  Heart,
  Users,
  UserRoundCheck,
  EyeOff,
  UserRoundMinus,
  Globe,
  Bookmark,
  MessageCircle,
  Phone,
  Image as Photo,
} from 'lucide-react';
import { match, bubbleEffects, screenEffects, fonts, typefaces, type Person, type PhotoPolicy } from '@/lib/model';
import { request } from './api';
import { useApp } from './store';
import { Avatar, Row, Search, Sheet, Empty } from './UI';
import { cssName, ScreenEffect, InvisibleInk } from './Effects';
import { EmojiText } from './Bubbles';

const policies = {
  everyone: ['Everyone', Globe, 'Anyone signed in, except blocked accounts.'],
  contacts: ['My contacts', Users, 'People whose friend requests you’ve accepted, or who accepted yours.'],
  except: ['My contacts except…', UserRoundMinus, 'Hide your photo from the contacts you select.'],
  partner: ['My partner', Heart, 'Only your active Love Space partner. Without a match, only you can see it.'],
  chosen: ['Only share with…', UserRoundCheck, 'Choose specific accounts, even if you aren’t friends.'],
  none: ['Nobody', EyeOff, 'Hide your profile photo from all other users.'],
} as const;
export const audienceName = (mode?: PhotoPolicy['mode']) => policies[mode || 'everyone'][0];
type Page = { close: () => void; back: () => void };
export function Audience({ close, back, circle = false }: Page & { circle?: boolean }) {
  const { user, auth, toast, directory, friendships } = useApp();
  const [mode, select] = useState<PhotoPolicy['mode']>(user.photoPolicy?.mode || 'everyone');
  const [ids, pick] = useState(circle ? user.closeFriends || [] : user.photoPolicy?.ids || []);
  const [q, search] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [contacts, list] = useState<Person[]>([]),
    [found, results] = useState<Person[]>([]),
    [loading, load] = useState(true);
  const choosing = circle || mode === 'except' || mode === 'chosen',
    onlyFriends = circle || mode === 'except';
  useEffect(() => {
    let live = true;
    request<Person[]>('session', { op: 'audienceList' })
      .then((r) => {
        if (live) list(r);
      })
      .catch(() => {
        if (live) fail('Could not load contacts. Try again.');
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (onlyFriends || !q.trim()) return;
    const c = new AbortController(),
      t = setTimeout(() => {
        void request<{ people: Person[] }>('sync?q=' + encodeURIComponent(q.trim()), undefined, c.signal)
          .then((r) => results((prev) => [...new Map([...prev, ...r.people].map((p) => [p.id, p])).values()]))
          .catch(() => {});
      }, 200);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [onlyFriends, q]);
  const all = [
    ...new Map(
      [...directory, ...friendships.map((f) => f.person), ...found, ...contacts].map((p) => [p.id, p]),
    ).values(),
  ];
  const people = all
    .filter((p) => !p.members && p.id !== user.id && (!onlyFriends || p.friend) && match(p, q))
    .sort((a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)) || a.name.localeCompare(b.name));
  async function save() {
    if (busy) return;
    if (mode === 'chosen' && !circle && !ids.length) return fail('Choose someone to share with, or select Nobody.');
    wait(true);
    fail('');
    try {
      await auth({
        op: circle ? 'closeFriends' : 'photoPolicy',
        value: circle ? ids : { mode, ids: choosing ? ids : [] },
      });
      toast(circle ? 'Close Friends saved' : 'Photo privacy updated');
      back();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet
      large
      title={circle ? 'Close Friends' : 'Profile photo'}
      back={back}
      close={close}
      className="glass-page audience-page"
      tools={
        <button aria-label="Save audience" className="glass-check" disabled={busy} onClick={() => void save()}>
          <Check />
        </button>
      }
    >
      {!circle && (
        <>
          <div className="audience-hero">
            <Avatar person={user} size={60} />
            <div>
              <h3>Who can see my profile photo?</h3>
              <small>Applies to chats, search, calls and profiles.</small>
            </div>
          </div>
          <div className="grouped choices">
            {(Object.keys(policies) as PhotoPolicy['mode'][]).map((key) => {
              const [title, I] = policies[key];
              return (
                <button
                  aria-pressed={mode === key}
                  key={key}
                  onClick={() => {
                    if (key !== mode) {
                      select(key);
                      pick(key === user.photoPolicy?.mode ? user.photoPolicy.ids : []);
                      search('');
                      fail('');
                    }
                  }}
                >
                  <I size={21} />
                  <span>{title}</span>
                  <i>{mode === key && <Check size={15} />}</i>
                </button>
              );
            })}
          </div>
        </>
      )}
      <p className="setting-caption">
        {circle
          ? 'Select friends for your private Moments and stories. Choose Close Friends when posting.'
          : policies[mode][2]}
      </p>
      {choosing && (
        <>
          <div className="audience-selection">
            <b>{circle ? 'Friends' : mode === 'except' ? 'Exclude contacts' : 'Share with'}</b>
            <small>{ids.length} selected</small>
          </div>
          <Search
            value={q}
            onChange={search}
            placeholder={onlyFriends ? 'Search contacts' : 'Search name or @username'}
          />
          <div className="grouped choices">
            {people.map((p) => (
              <button
                key={p.id}
                aria-pressed={ids.includes(p.id)}
                onClick={() => {
                  fail('');
                  pick(ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids, p.id]);
                }}
              >
                <Avatar person={p} size={38} />
                <span>
                  {p.name}
                  <small>@{p.username}</small>
                </span>
                <i>{ids.includes(p.id) && <Check size={15} />}</i>
              </button>
            ))}
          </div>
          {!people.length && (
            <p className="helper">
              {loading
                ? 'Loading…'
                : q
                  ? 'No matches'
                  : onlyFriends
                    ? 'Your BitChat friends will appear here.'
                    : 'Search for a person to add.'}
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="danger helper">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </Sheet>
  );
}

export function MessageDefaults({ close, back }: Page) {
  const { desk, auth, toast, buzz } = useApp();
  const [font, face] = useState(desk.defaultFont || 'Classic'),
    [style, type] = useState(desk.defaultStyle || 'Normal'),
    [fx, effect] = useState(desk.defaultEffect || 'Automatic'),
    [preview, replay] = useState(0),
    [busy, wait] = useState(false),
    [issue, fail] = useState('');
  const example = 'Thinking of you';
  async function save() {
    if (busy) return;
    wait(true);
    try {
      await auth({ op: 'messageDefaults', value: { font, style, fx } });
      toast('Message defaults saved');
      back();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const options = (
    heading: string,
    values: readonly string[],
    selected: string,
    choose: (s: string) => void,
    kind = 'fx',
  ) => (
    <section>
      <h4>{heading}</h4>
      <div className={'default-grid ' + kind}>
        {values.map((v) => (
          <button
            key={v}
            aria-label={v}
            aria-pressed={v === selected}
            onClick={() => {
              choose(v);
              buzz();
              replay((n) => n + 1);
            }}
          >
            {kind === 'fx' ? null : <span className={(kind === 'font' ? 'face-' : 'format-') + cssName(v)}>Aa</span>}
            {v}
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <Sheet
      title="Message defaults"
      large
      close={close}
      back={back}
      className="glass-page defaults-page"
      tools={
        <button className="glass-check" disabled={busy} aria-label="Apply message defaults" onClick={() => void save()}>
          <Check />
        </button>
      }
    >
      <div className="default-preview">
        <div className={'msg-bubble mine tail ' + cssName(fx)} key={preview}>
          <EmojiText text={example} font={font} style={style} />
          {fx === 'Invisible Ink' && <InvisibleInk />}
        </div>
        {screenEffects.includes(fx) && <ScreenEffect key={preview + fx} name={fx} text={example} />}
      </div>
      <p className="setting-caption">
        New texts use these defaults. Tap Aa to change the style or hold Send to choose an effect for one message.
      </p>
      {options('Font', typefaces, font, face, 'font')}
      {options('Text style', fonts, style, type, 'style')}
      {options('Send effect', ['Automatic', 'None', ...bubbleEffects, ...screenEffects], fx, effect)}
      <p className="setting-caption">Automatic adds effects to phrases like “Happy birthday”. None turns them off.</p>
      {issue && (
        <p role="alert" className="helper danger">
          {issue}
        </p>
      )}
      <button className="primary" onClick={() => void save()} disabled={busy}>
        {busy ? 'Saving…' : 'Save defaults'}
      </button>
    </Sheet>
  );
}
export function Activity({ close, back, archive = false }: Page & { archive?: boolean }) {
  const { desk, rooms, people, posts, user, pref, open, showPost, friendships } = useApp();
  const archived = Object.keys(rooms).filter((k) => desk.prefs[k]?.folder === 'Archived' && people[k]);
  const saved = posts.filter((p) => desk.saved.includes(p.id)),
    liked = posts.filter((p) => p.hearts.includes(user.id)),
    mine = posts.filter((p) => p.by === user.id);
  return (
    <Sheet title={archive ? 'Archive' : 'Your activity'} large close={close} back={back} className="glass-page">
      {archive ? (
        <>
          <p className="setting-caption">Archived chats stay here until you move them back to Messages.</p>
          {!archived.length && <Empty text="No archived chats" icon={<ArchiveRestore size={38} />} />}
          <div className="grouped">
            {archived.map((id) => (
              <div key={id} className="archive-item">
                <button
                  onClick={() => {
                    close();
                    open(id);
                  }}
                >
                  <Avatar size={42} person={people[id]} />
                  {people[id].name}
                </button>
                <button aria-label={'Unarchive ' + people[id].name} onClick={() => pref(id, { folder: 'Messages' })}>
                  <ArchiveRestore size={21} />
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <h4>On BitChat</h4>
          <div className="grouped">
            <Row icon={<MessageCircle />} end={String(Object.keys(rooms).length)}>
              Conversations
            </Row>
            <Row icon={<Users />} end={String(friendships.filter((f) => f.accepted).length)}>
              Friends
            </Row>
            <Row icon={<UserRoundCheck />} end={String(friendships.filter((f) => !f.accepted && !f.outgoing).length)}>
              Friend requests
            </Row>
            <Row icon={<Phone />} end={String(desk.calls.length)}>
              Recent calls
            </Row>
          </div>
          {(
            [
              ['Saved', saved, Bookmark],
              ['Liked', liked, Heart],
              ['Your Moments', mine, Photo],
            ] as const
          ).map(([title, items, I]) => (
            <section className="activity-list" key={title}>
              <h4>
                <I size={17} />
                {title}
              </h4>
              {items.length ? (
                <div className="picture-grid">
                  {items.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        close();
                        showPost(p.id);
                      }}
                    >
                      <img alt={p.text || title} src={p.pic} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="setting-caption">No visible Moments here.</p>
              )}
            </section>
          ))}
        </>
      )}
    </Sheet>
  );
}
export function Summary({ text }: { text: string }) {
  return (
    <span className="row-summary">
      {text}
      <ChevronRight size={16} />
    </span>
  );
}
