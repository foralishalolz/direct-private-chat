import { Bin } from '@/ui/icons';
import { useState } from 'react';
import WhatsNew from './WhatsNew';
import { Sparkles } from 'lucide-react';
import { CookieHelp } from './Session';
import Notifications from './Notifications';
import { AlertIcon } from './icons';
import { Blocked, DeleteAccount } from './Safety';
import { ProfileLink } from './Discover';
import { Share, Ban, ShieldAlert, MessagesSquare } from 'lucide-react';
import {
  Bookmark,
  Camera,
  CircleUserRound,
  LogIn,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Settings2,
  Star,
  Sun,
  UserRoundPlus,
  Users,
  Vibrate,
  Zap,
} from 'lucide-react';
import { dayMs, pictures } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Empty, Row, Segments, Sheet, Switch } from './UI';

import { CreateMoment } from './Moments';
import { PhotoGrid } from './Photos';

export function Identity({
  mode = 'register',
  close,
}: {
  mode?: 'register' | 'login' | 'edit';
  close: () => void;
}) {
  const { user, auth, toast, noCookie } = useApp(),
    [view, show] = useState(mode),
    [name, setName] = useState(user.name),
    [handle, setHandle] = useState(user.registered ? user.username : ''),
    [pass, setPass] = useState(''),
    [pic, pick] = useState(user.pic),
    [bio, setBio] = useState(user.bio),
    [change, choose] = useState(false),
    [loading, wait] = useState(false),
    [error, fail] = useState('');
  const edit = view === 'edit',
    login = view === 'login';
  async function submit() {
    if (loading) return;
    const username = handle.trim().replace(/^@/, '').toLowerCase();
    if ((!edit || user.registered) && !/^[a-z0-9_][a-z0-9_.]{2,23}$/.test(username)) {
      fail('Choose a username of 3 to 24 letters, digits, periods or underscores.');
      return;
    }
    if (view === 'register' && pass.length < 10) {
      fail('Use 10 or more characters for your password.');
      return;
    }
    wait(true);
    fail('');
    try {
      await auth({
        op: view,
        profile: {
          name: name.trim(),
          username: username || user.username,
          pic,
          bio: !edit && bio === 'Usually by the water 🌊' ? '' : bio,
        },
        username,
        password: pass,
      });
      close();
      toast(edit ? 'Profile updated' : login ? 'Signed in' : 'Account created');
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  if (change)
    return (
      <Sheet title="Profile Photo" back={() => choose(false)} close={close}>
        <PhotoGrid
          share
          items={[user.pic, ...pictures]}
          choose={(src) => {
            pick(src);
            choose(false);
          }}
        />
      </Sheet>
    );
  return (
    <Sheet
      title={edit ? 'Edit Profile' : login ? 'Sign In' : 'Create Account'}
      close={close}
      className="identity-sheet"
    >
      <form
        className="form-block"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {!login ? (
          <>
            <button
              type="button"
              className="photo-edit"
              aria-label="Change profile photo"
              onClick={() => choose(true)}
            >
              <img src={pic} alt="" />
              <span>
                <Camera size={17} />
              </span>
            </button>
            <label>
              Name
              <input
                required
                maxLength={40}
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          </>
        ) : (
          <h1>bitchat</h1>
        )}
        {(!edit || user.registered) && (
          <label>
            Username
            <input
              type="text"
              required
              autoCapitalize="none"
              maxLength={25}
              autoComplete="username"
              placeholder="@username"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
          </label>
        )}
        {edit ? (
          <label>
            Bio
            <textarea value={bio} rows={2} maxLength={140} onChange={(e) => setBio(e.target.value)} />
          </label>
        ) : (
          <label>
            Password
            <input
              required
              type="password"
              autoComplete={login ? 'current-password' : 'new-password'}
              placeholder={login ? 'Password' : 'At least 10 characters'}
              maxLength={128}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          </label>
        )}
        {noCookie && <CookieHelp />}
        {error && (
          <p role="alert" className="helper danger">
            {error}
          </p>
        )}
        {!edit && !login && (
          <p className="helper">
            Your name, photo and username are visible in people search. Messages are private to participants. Staff can review chats for moderation, and access is logged.
            Authorized moderators can review stored messages for safety.
          </p>
        )}
        <button className="primary" disabled={loading}>
          {loading ? 'Saving…' : edit ? 'Save' : login ? 'Sign In' : 'Create Account'}
        </button>
        {!edit && (
          <button
            type="button"
            className="blue auth-switch"
            onClick={() => {
              show(login ? 'register' : 'login');
              setPass('');
              fail('');
            }}
          >
            {login ? 'Create an account' : 'Already a member? Sign in'}
          </button>
        )}
      </form>
    </Sheet>
  );
}
function Settings({
  close,
  identity,
}: {
  close: () => void;
  identity: (v: 'register' | 'login' | 'edit') => void;
}) {
  const { desk, update, user, auth, error, examples } = useApp();
  const [extra, change] = useState('');
  const back = () => change('');
  if (extra === 'release') return <WhatsNew close={close} back={back} />;
  if (extra === 'alerts') return <Notifications close={close} back={back} initialSettings />;
  if (extra === 'delete') return <DeleteAccount close={close} back={back} />;
  if (extra === 'block') return <Blocked close={close} back={back} />;
  if (extra === 'share') return <ProfileLink close={close} back={back} />;
  return (
    <Sheet title="Settings" close={close}>
      <div className="grouped">
        <Row icon={<CircleUserRound />} onClick={() => identity('edit')}>
          Edit Profile
        </Row>
        {!user.registered ? (
          <>
            <Row icon={<UserRoundPlus />} onClick={() => identity('register')}>
              Create Account
            </Row>
            <Row icon={<LogIn />} onClick={() => identity('login')}>
              Sign In
            </Row>
          </>
        ) : (
          <Row
            danger
            icon={<LogOut />}
            onClick={() => {
              auth({ op: 'logout' }).then(close).catch(error);
            }}
          >
            Sign Out
          </Row>
        )}
      </div>
      <div className="grouped">
        <Row icon={<Sparkles />} onClick={() => change('release')}>
          What’s New in 2.32
        </Row>
        <Row icon={<AlertIcon />} onClick={() => change('alerts')}>
          Notifications
        </Row>
      </div>
      <h4>Appearance & Touch</h4>
      <div className="grouped">
        {(
          [
            ['dark', 'Dark Mode', Moon],
            ['haptics', 'Haptics', Vibrate],
            ['motion', 'Motion Effects', Zap],
          ] as const
        ).map(([field, label, I]) => (
          <Row
            key={field}
            icon={<I />}
            end={
              <Switch
                on={desk[field]}
                label={label}
                toggle={() =>
                  update((d) => {
                    d[field] = !d[field];
                  })
                }
              />
            }
          >
            {label}
          </Row>
        ))}
      </div>
      <div className="grouped">
        <Row
          icon={<MessagesSquare />}
          end={
            <Switch
              label="Sample Chats"
              on={examples}
              toggle={() =>
                update((d) => {
                  d.examples = !examples;
                })
              }
            />
          }
        >
          Sample Chats
        </Row>
      </div>
      <p className="helper">
        Show sample contacts, calls and Moments on this account. Their replies are simulated.
      </p>
      <h4>Account & Privacy</h4>
      <div className="grouped">
        {user.registered && (
          <Row icon={<Share />} onClick={() => change('share')}>
            Share My Profile
          </Row>
        )}
        <Row icon={<Ban />} onClick={() => change('block')}>
          Blocked Users
        </Row>
        <Row danger icon={<Bin />} onClick={() => change('delete')}>
          Delete Account
        </Row>
      </div>
      {user.registered && <p className="helper">Signed in as @{user.username}</p>}
      <p className="helper edition">bitchat 2.32.1 · BkCho</p>
    </Sheet>
  );
}
const sections = ['Highlights', 'Saved', 'My Moments'] as const;
export default function Profile() {
  const { user, posts, desk, update, now, find, showPost, showPhoto, postChange } = useApp();
  const [section, setSection] = useState<(typeof sections)[number]>('Highlights'),
    [modal, set] = useState<'edit' | 'settings' | 'login' | 'register' | 'create' | ''>('');
  const own = posts.filter((p) => p.by === user.id),
    items =
      section === 'Highlights'
        ? own.filter((p) => p.highlighted)
        : section === 'Saved'
          ? posts.filter((p) => desk.saved.includes(p.id))
          : own.filter((p) => now - p.at < dayMs);
  function close() {
    set('');
  }
  return (
    <div className="profile full">
      <div className="padded-page scroll full">
        <div className="title-line">
          <h1>Profile</h1>
          <Circle label="Settings" onClick={() => set('settings')}>
            <Settings2 size={22} strokeWidth={2.3} />
          </Circle>
        </div>
        <div className="profile-main">
          <button aria-label="View profile photo" onClick={() => showPhoto({ url: user.pic })}>
            <Avatar person={user} size={100} />
          </button>
          <h2>{user.name}</h2>
          <p>{user.registered ? '@' + user.username : 'Guest'}</p>
          {user.bio && <span>{user.bio}</span>}
        </div>
        {user.restriction && (
          <div className="limit-notice">
            <ShieldAlert size={20} />
            <div>
              <b>Limited access · {user.restriction.scopes.join(', ')}</b>
              <p>{user.restriction.reason}</p>
              <small>
                {user.restriction.until
                  ? 'Until ' + new Date(user.restriction.until).toLocaleString()
                  : 'Until reviewed'}
              </small>
            </div>
          </div>
        )}
        <div className="profile-buttons">
          <button className="secondary" onClick={() => set('edit')}>
            <Pencil size={16} />
            Edit Profile
          </button>
          <button className="secondary" onClick={() => find({ title: 'Find People', mode: 'both' })}>
            <Users size={18} />
            Find People
          </button>
        </div>
        <div className="grouped appearance-row">
          <Row
            icon={desk.dark ? <Moon fill="currentColor" /> : <Sun />}
            end={
              <Switch
                label="Dark Mode"
                on={desk.dark}
                toggle={() =>
                  update((d) => {
                    d.dark = !d.dark;
                  })
                }
              />
            }
          >
            Dark Mode
          </Row>
          {!user.registered && (
            <Row icon={<UserRoundPlus />} onClick={() => set('register')}>
              Create Account or Sign In
            </Row>
          )}
        </div>
        <Segments options={sections} value={section} onChange={setSection} />
        <div className="picture-grid profile-grid">
          {section === 'My Moments' && (
            <button aria-label="New Moment" className="profile-add" onClick={() => set('create')}>
              <Plus />
            </button>
          )}
          {items.map((p) => (
            <button key={p.id} title={p.text || 'Moment'} onClick={() => showPost(p.id)}>
              <img src={p.pic} alt={p.text} />
              {p.highlighted && <Star size={15} fill="white" />}
            </button>
          ))}
        </div>
        {section === 'Highlights' && (
          <button
            className="new-highlight"
            onClick={() =>
              own.some((p) => now - p.at < dayMs && !p.highlighted) ? setSection('My Moments') : set('create')
            }
          >
            <Plus size={17} />
            Add Highlight
          </button>
        )}
        {section === 'My Moments' &&
          own
            .filter((p) => now - p.at < dayMs)
            .map((p) => (
              <button className="highlight-button" key={p.id} onClick={() => postChange(p.id, 'highlight')}>
                <img src={p.pic} alt="" />
                {p.highlighted ? 'Remove from Highlights' : 'Add to Highlights'}
                <Star className="blue" fill={p.highlighted ? 'currentColor' : 'none'} size={19} />
              </button>
            ))}
        {!items.length && section === 'Saved' && (
          <Empty icon={<Bookmark size={34} />} text="No saved moments" />
        )}
      </div>
      {modal === 'settings' && <Settings close={close} identity={set} />}
      {modal && modal !== 'settings' && modal !== 'create' && <Identity mode={modal} close={close} />}
      {modal === 'create' && (
        <CreateMoment
          close={() => {
            close();
            setSection('My Moments');
          }}
        />
      )}
    </div>
  );
}
