import { RichEmoji } from './GlassEmoji';
import { ProfileEditor, ProfileExtras } from './ProfileEditor';
import { MessageDefaults, Audience, Activity, Summary, audienceName } from './Preferences';
import { Archive, History, Image as ImageIcon, Type } from 'lucide-react';
import { clearPictures } from './cache';
import { FriendList } from './Friends';
import { Notebook } from './Notebook';
import { Bin, Icon } from '@/ui/icons';
import { useState } from 'react';

import { LockKeyhole, CheckCheck, Keyboard } from 'lucide-react';
import { CookieHelp } from './Session';
import Notifications from './Notifications';
import { AlertIcon } from './icons';
import { Blocked, DeleteAccount } from './Safety';
import { ProfileLink } from './Discover';
import { Share, Ban, ShieldAlert } from 'lucide-react';
import {
  Bookmark,
  CircleUserRound,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Settings as SettingsIcon,
  Star,
  Sun,
  UserRoundPlus,
  Users,
  Vibrate,
  Zap,
} from 'lucide-react';
import { dayMs, hasPhoto } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Empty, Row, Search, Segments, Sheet, Switch } from './UI';

import { CreateMoment } from './Moments';

export function Identity({ mode = 'register', close }: { mode?: 'register' | 'login'; close: () => void }) {
  const { user, auth, toast, noCookie } = useApp(),
    [view, show] = useState(mode),
    [name, setName] = useState(''),
    [handle, setHandle] = useState(''),
    [pass, setPass] = useState(''),
    [loading, wait] = useState(false),
    [error, fail] = useState('');
  const login = view === 'login';
  async function submit() {
    if (loading) return;
    const username = handle.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_][a-z0-9_.]{2,23}$/.test(username)) {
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
          pic: '',
          bio: user.bio,
        },
        username,
        password: pass,
      });
      close();
      toast(login ? 'Signed in' : 'Account created');
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Sheet title={login ? 'Sign In' : 'Create Account'} close={close} className="identity-sheet">
      <form
        className="form-block"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {!login ? (
          <>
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
        {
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
        }
        {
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
        }
        {login && (
          <p className="helper">
            Use your original username and password for earlier chats. If you registered the same name again, add .new
            to open the newer account.
          </p>
        )}
        {noCookie && <CookieHelp />}
        {error && (
          <p role="alert" className="helper danger">
            {error}
          </p>
        )}
        {!login && (
          <p className="helper">
            Your name and username appear in search. You can limit photo visibility in Settings. Messages are private to
            participants. Staff can review chats for moderation, and access is logged.
          </p>
        )}
        <button className="primary" disabled={loading}>
          {loading ? 'Saving…' : login ? 'Sign In' : 'Create Account'}
        </button>
        {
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
        }
      </form>
    </Sheet>
  );
}
function Settings({ close }: { close: () => void }) {
  const { desk, update, user, auth, error, toast } = useApp();
  const [extra, change] = useState(''),
    [q, search] = useState(''),
    [busy, wait] = useState(false),
    [issue, report] = useState('');
  const back = () => {
    change('');
    report('');
  };
  if (extra === 'edit') return <ProfileEditor close={back} />;
  if (extra === 'photoPrivacy' || extra === 'circle')
    return <Audience back={back} close={close} circle={extra === 'circle'} />;
  if (extra === 'defaults') return <MessageDefaults back={back} close={close} />;
  if (extra === 'activity' || extra === 'archive')
    return <Activity back={back} close={close} archive={extra === 'archive'} />;
  if (extra === 'alerts') return <Notifications close={close} back={back} initialSettings />;
  if (extra === 'delete') return <DeleteAccount close={close} back={back} />;
  if (extra === 'block') return <Blocked close={close} back={back} />;
  if (extra === 'share') return <ProfileLink close={close} back={back} />;
  if (extra === 'password')
    return (
      <Sheet title="Change password" close={close} back={back}>
        <form
          className="form-block"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const d = new FormData(e.currentTarget);
            if (d.get('next') !== d.get('confirm')) {
              report('Passwords do not match.');
              return;
            }
            wait(true);
            report('');
            try {
              await auth({ op: 'password', current: d.get('current'), password: d.get('next') });
              back();
              toast('Password updated');
            } catch (e) {
              report((e as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Current password
            <input name="current" type="password" required maxLength={128} autoComplete="current-password" />
          </label>
          <label>
            New password
            <input
              name="next"
              type="password"
              required
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              placeholder="At least 10 characters"
            />
          </label>
          <label>
            Confirm password
            <input name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
          </label>
          <p className="helper">Updating your password signs out your other bitchat sessions.</p>
          {issue && (
            <p className="helper danger" role="alert">
              {issue}
            </p>
          )}
          <button disabled={busy} className="primary">
            Change password
          </button>
        </form>
      </Sheet>
    );
  if (extra === 'friends') return <FriendList close={close} back={back} />;
  const sections = [
    [
      'Your account',
      [
        ['Edit profile', CircleUserRound, 'edit'],
        ['Password and security', LockKeyhole, 'password'],
        ['Share profile', Share, 'share'],
      ],
    ],
    [
      'How you use BitChat',
      [
        ['Message defaults', Type, 'defaults'],
        ['Archive', Archive, 'archive'],
        ['Your activity', History, 'activity'],
        ['Notifications', AlertIcon, 'alerts'],
      ],
    ],
    [
      'Who can see your content',
      [
        ['Profile photo privacy', ImageIcon, 'photoPrivacy'],
        ['Close Friends', Star, 'circle'],
        ['Blocked accounts', Ban, 'block'],
        ['Friends and requests', Users, 'friends'],
        ['Private account', LockKeyhole, 'privateAccount'],
        ['Activity status', CircleUserRound, 'presence'],
      ],
    ],
    [
      'Messages and interactions',
      [
        ['In-app banners', AlertIcon, 'banners'],
        ['Banner previews', AlertIcon, 'previews'],
        ['Message sounds', Vibrate, 'sounds'],
        ['Read receipts', CheckCheck, 'receipts'],
        ['Typing indicator', Keyboard, 'typing'],
      ],
    ],
    [
      'Your app and media',
      [
        ['Dark mode', Moon, 'dark'],
        ['Haptic feedback', Vibrate, 'haptics'],
        ['Motion effects', Zap, 'motion'],
        ['Clear local photos', Bin, 'photos'],
      ],
    ],
    [
      'Account access',
      [
        ['Log out', LogOut, 'logout'],
        ['Delete account', Bin, 'delete'],
      ],
    ],
  ] as const;
  const match = q.toLowerCase().trim();
  const groups = sections
    .map(([title, rows]) => ({
      title,
      rows: rows.filter(([label, , field]) =>
        (
          title +
          ' ' +
          label +
          (field === 'defaults'
            ? ' default effects fonts text styles'
            : field === 'photoPrivacy'
              ? ' picture profile picture visibility audience dp contacts partner'
              : field === 'privateAccount'
                ? ' account privacy'
                : '')
        )
          .toLowerCase()
          .includes(match),
      ),
    }))
    .filter((g) => g.rows.length);
  return (
    <Sheet title="Settings and activity" large close={close} back={close} className="glass-page activity-settings">
      <Search value={q} onChange={search} placeholder="Search settings" />
      {!match && (
        <button className="settings-user" onClick={() => change('edit')}>
          <Avatar person={user} size={48} />
          <span>
            <b>{user.name}</b>
            <small>@{user.username} · Edit profile</small>
          </span>
          <Pencil size={18} />
        </button>
      )}
      {groups.map(({ title, rows }) => (
        <section key={title}>
          <h4>{title}</h4>
          <div className="grouped">
            {rows.map(([label, I, field]) => {
              if (
                field === 'dark' ||
                field === 'haptics' ||
                field === 'motion' ||
                field === 'presence' ||
                field === 'privateAccount' ||
                field === 'sounds' ||
                field === 'banners' ||
                field === 'previews' ||
                field === 'typing' ||
                field === 'receipts'
              )
                return (
                  <Row
                    key={field}
                    icon={
                      <span className="setting-glyph" data-icon={field}>
                        <I size={22} />
                      </span>
                    }
                    end={
                      <Switch
                        label={label}
                        on={desk[field] ?? field !== 'privateAccount'}
                        toggle={() =>
                          update((d) => {
                            d[field] = !(d[field] ?? field !== 'privateAccount');
                          })
                        }
                      />
                    }
                  >
                    {label}
                  </Row>
                );
              return (
                <Row
                  key={field}
                  end={
                    field === 'photoPrivacy' ? (
                      <Summary text={audienceName(user.photoPolicy?.mode)} />
                    ) : field === 'circle' ? (
                      <Summary text={String(user.closeFriends?.length || 0)} />
                    ) : field === 'block' ? (
                      <Summary text={String(user.blocked?.length || 0)} />
                    ) : field === 'defaults' ? (
                      <Summary text={desk.defaultEffect || desk.defaultStyle || 'Automatic'} />
                    ) : undefined
                  }
                  danger={field === 'delete' || field === 'logout'}
                  icon={
                    <span className="setting-glyph" data-icon={field}>
                      <I size={22} />
                    </span>
                  }
                  onClick={() =>
                    field === 'photos'
                      ? void clearPictures(user.id)
                          .then(() => toast('Local photos cleared'))
                          .catch(error)
                      : field === 'edit'
                        ? change('edit')
                        : field === 'logout'
                          ? void auth({ op: 'logout' }).then(close).catch(error)
                          : change(field)
                  }
                >
                  {label}
                </Row>
              );
            })}
          </div>
        </section>
      ))}
      {!groups.length && <p className="helper">No settings found</p>}
      <p className="helper edition">bitchat 2.38.0</p>
    </Sheet>
  );
}
const sections = ['Highlights', 'Saved', 'My Moments'] as const;
export default function Profile() {
  const { showGames, user, posts, desk, update, now, find, showPost, showPhoto, postChange } = useApp();
  const [journal, setJournal] = useState(false);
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
            <SettingsIcon size={23} strokeWidth={2.15} />
          </Circle>
        </div>
        <div className="profile-main">
          <button
            aria-label={hasPhoto(user.pic) ? 'View profile photo' : 'Add profile photo'}
            onClick={() => (hasPhoto(user.pic) ? showPhoto({ url: user.pic }) : set('edit'))}
          >
            <Avatar person={user} size={100} />
          </button>
          <h2>{user.name}</h2>
          <p>{user.registered ? '@' + user.username : 'Guest'}</p>
          {user.bio && (
            <span>
              <RichEmoji text={user.bio} />
            </span>
          )}
          <ProfileExtras person={user} />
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
            <Icon name="search" size={19} />
            People
          </button>
        </div>
        <div className="grouped appearance-row">
          <Row icon={<Pencil />} onClick={() => setJournal(true)}>
            Journal and quick notes
          </Row>
          {journal && <Notebook initial="note" close={() => setJournal(false)} />}
          <Row icon={<Icon name="playpad" />} onClick={() => showGames({})}>
            Play Together
          </Row>
          <Row
            icon={desk.dark ? <Icon name="moon" /> : <Sun />}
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
        {!items.length && section === 'Saved' && <Empty icon={<Bookmark size={34} />} text="No saved moments" />}
      </div>
      {modal === 'settings' && <Settings close={close} />}
      {modal === 'edit' && <ProfileEditor close={close} />}
      {(modal === 'login' || modal === 'register') && <Identity mode={modal} close={close} />}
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
