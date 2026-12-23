import { Archive, Bookmark, Camera, Menu, Plus, UserRoundPlus } from './symbols';
import { ChangePassword } from './ChangePassword';
import { BannerPrivacy, bannerLabels } from './Banners';
import { ProfileEditor, type ProfileShortcut } from './ProfileEditor';
import { ProfileHero } from './ProfileHero';
import { MessageDefaults, Audience, Activity, Summary, audienceName } from './Preferences';
import { History, Image as ImageIcon, Type } from 'lucide-react';
import { clearPictures } from './cache';
import { FriendList } from './Friends';
import { Bin } from '@/ui/icons';
import { useState } from 'react';

import { LockKeyhole, CheckCheck, Keyboard } from 'lucide-react';
import { CookieHelp } from './Session';
import Notifications from './Notifications';
import { AlertIcon } from './icons';
import { Blocked, DeleteAccount } from './Safety';
import { ProfileLink } from './Discover';
import { Ban, ShieldAlert } from 'lucide-react';
import {
  CircleUserRound,
  Smartphone,
  AtSign,
  Grid3X3,
  MessageCircle,
  ShieldCheck,
  LogOut,
  Moon,
  Star,
  Vibrate,
  Zap,
} from 'lucide-react';
import { dayMs, hasPhoto } from '@/lib/model';
import { useApp } from './store';
import { Row, Search, Sheet, Switch } from './UI';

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
          <img className="auth-mark" src="/app-192.png" alt="bitchat" width="54" height="54" />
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
        {login && error && (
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
            Your name and username are searchable. Staff can review chats for moderation. Access is logged.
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
    [page, openPage] = useState<'privacy' | 'device' | ''>(''),
    [q, search] = useState('');
  const back = () => change('');
  if (extra === 'photoPrivacy' || extra === 'circle')
    return <Audience back={back} close={close} circle={extra === 'circle'} />;
  if (extra === 'defaults') return <MessageDefaults back={back} close={close} />;
  if (extra === 'activity' || extra === 'archive')
    return <Activity back={back} close={close} archive={extra === 'archive'} />;
  if (extra === 'alerts') return <Notifications close={close} back={back} initialSettings />;
  if (extra === 'delete') return <DeleteAccount close={close} back={back} />;
  if (extra === 'block') return <Blocked close={close} back={back} />;
  if (extra === 'password') return <ChangePassword close={close} back={back} />;
  if (extra === 'bannerPrivacy') return <BannerPrivacy close={close} back={back} />;
  const main = [
    [
      'Preferences',
      [
        ['Dark mode', Moon, 'dark'],
        ['Notifications', AlertIcon, 'alerts'],
        ['Message defaults', Type, 'defaults'],
        ['Device and media', Smartphone, 'device'],
      ],
    ],
    [
      'Account',
      [
        ['Privacy', ShieldCheck, 'privacy'],
        ['Password and security', LockKeyhole, 'password'],
        ['Your activity', History, 'activity'],
        ['Archive', Archive, 'archive'],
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
  const privacy = [
    [
      'Profile visibility',
      [
        ['Private account', LockKeyhole, 'privateAccount'],
        ['Profile photo privacy', ImageIcon, 'photoPrivacy'],
        ['Profile banner privacy', ImageIcon, 'bannerPrivacy'],
        ['Close Friends', Star, 'circle'],
        ['Blocked accounts', Ban, 'block'],
      ],
    ],
    [
      'Conversations',
      [
        ['Activity status', CircleUserRound, 'presence'],
        ['Read receipts', CheckCheck, 'receipts'],
        ['Typing indicator', Keyboard, 'typing'],
      ],
    ],
  ] as const;
  const device = [
    [
      'Feedback',
      [
        ['Haptic feedback', Vibrate, 'haptics'],
        ['Motion effects', Zap, 'motion'],
      ],
    ],
    ['Storage', [['Clear local media', Bin, 'photos']]],
  ] as const;
  const match = page ? '' : q.toLowerCase().trim();
  const sections =
    page === 'privacy' ? privacy : page === 'device' ? device : match ? [...main, ...privacy, ...device] : main;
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
            : field === 'alerts'
              ? ' message sounds in-app banners banner previews push'
              : field === 'photoPrivacy'
                ? ' picture profile picture visibility audience dp contacts partner'
                : field === 'privateAccount'
                  ? ' account privacy'
                  : field === 'dark'
                    ? ' appearance theme light mode'
                    : '')
        )
          .toLowerCase()
          .includes(match),
      ),
    }))
    .filter((g) => g.rows.length);
  return (
    <Sheet
      key={page}
      title={page === 'privacy' ? 'Privacy' : page === 'device' ? 'Device and media' : 'Settings'}
      large
      close={close}
      back={page ? () => openPage('') : close}
      className="glass-page activity-settings"
    >
      {!page && <Search value={q} onChange={search} placeholder="Search settings" />}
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
                    field === 'bannerPrivacy' ? (
                      <Summary text={bannerLabels[user.bannerMode || 'account']} />
                    ) : field === 'photoPrivacy' ? (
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
                          .then(() => toast('Local media cleared'))
                          .catch(error)
                      : field === 'privacy' || field === 'device'
                        ? openPage(field)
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
      {!page && <p className="helper edition">bitchat 2.55.0</p>}
    </Sheet>
  );
}

const collections = ['Moments', 'Highlights', 'Saved'] as const;
type ProfilePanel =
  ProfileShortcut | 'settings' | 'edit' | 'share' | 'friends' | 'register' | 'create' | 'highlight' | '';

export default function Profile() {
  const { user, posts, desk, now, showPost, showPhoto, postChange, friendships, friendRequests, find } = useApp();
  const [section, setSection] = useState<(typeof collections)[number]>('Moments');
  const [modal, set] = useState<ProfilePanel>('');
  const count = friendships.filter((f) => f.accepted).length;
  const own = posts.filter((p) => p.by === user.id);
  const recent = own.filter((p) => now - p.at < dayMs);
  const highlights = own.filter((p) => p.highlighted);
  const items =
    section === 'Saved'
      ? posts.filter((p) => desk.saved.includes(p.id))
      : section === 'Highlights'
        ? highlights
        : recent;
  const candidates = recent.filter((p) => !p.highlighted);
  const action =
    section === 'Moments' ? 'New Moment' : section === 'Highlights' && candidates.length ? 'Add Highlight' : '';
  const tabs = { Moments: Grid3X3, Highlights: Star, Saved: Bookmark };
  const steps = [
    { field: 'picture', icon: Camera, label: 'Profile photo', done: hasPhoto(user.pic) },
    { field: 'bio', icon: MessageCircle, label: 'Bio', done: !!user.bio?.trim() },
    { field: 'name', icon: CircleUserRound, label: 'Name', done: !!user.name?.trim() },
    { field: 'username', icon: AtSign, label: 'Username', done: !!user.username },
  ] as const;
  const complete = steps.filter((step) => step.done).length;
  const shortcut = steps.find((step) => step.field === modal)?.field;
  const add = () => set(section === 'Highlights' ? 'highlight' : 'create');
  const close = () => set('');
  return (
    <div className="profile full">
      <div className="padded-page scroll full">
        <header className="profile-heading">
          <button aria-label="Create Moment" onClick={() => set('create')}>
            <Plus size={27} />
          </button>
          <h1>
            {desk.privateAccount && <LockKeyhole size={16} aria-label="Private account" />}
            <span>{user.username || 'Profile'}</span>
          </h1>
          <button aria-label="Settings" onClick={() => set('settings')}>
            <Menu size={25} />
          </button>
        </header>
        <ProfileHero
          person={user}
          own
          photo={() => (hasPhoto(user.pic) ? showPhoto({ url: user.pic, temporary: true }) : set('picture'))}
          stats={
            <div className="profile-counts">
              <button onClick={() => setSection('Moments')}>
                <b>{recent.length}</b>
                {recent.length === 1 ? 'Moment' : 'Moments'}
              </button>
              <button className="friends-link" onClick={() => set('friends')}>
                <b>
                  {count}
                  {friendRequests > 0 && (
                    <span aria-label={friendRequests + ' pending requests'}>{friendRequests}</span>
                  )}
                </b>
                {count === 1 ? 'Friend' : 'Friends'}
              </button>
              <button onClick={() => setSection('Highlights')}>
                <b>{highlights.length}</b>
                {highlights.length === 1 ? 'Highlight' : 'Highlights'}
              </button>
            </div>
          }
        />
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

        <div className="profile-actions">
          <button onClick={() => set('edit')}>Edit Profile</button>
          <button onClick={() => set('share')}>Share profile</button>
          <button aria-label="Find people" onClick={() => find({ title: 'Find People', mode: 'both' })}>
            <UserRoundPlus size={20} />
          </button>
        </div>
        {!user.registered && (
          <button className="secondary" onClick={() => set('register')}>
            Create Account or Sign In
          </button>
        )}
        <div className="collection-nav">
          <div role="group" aria-label="Profile collections">
            {collections.map((name) => {
              const TabIcon = tabs[name];
              return (
                <button
                  key={name}
                  title={name}
                  aria-label={name === 'Moments' ? 'My Moments' : name}
                  aria-pressed={section === name}
                  onClick={() => setSection(name)}
                >
                  <TabIcon size={23} strokeWidth={section === name ? 2.2 : 1.8} />
                </button>
              );
            })}
          </div>
          {section === 'Highlights' && !!action && !!items.length && (
            <button className="new-item" aria-label={action} title={action} onClick={add}>
              <Plus size={21} />
            </button>
          )}
        </div>
        <div key={section} className="collection-body">
          {!items.length ? (
            <div className="empty-gallery">
              <h3>
                {section === 'Saved'
                  ? 'No saved moments'
                  : section === 'Highlights'
                    ? 'No highlights yet'
                    : own.length
                      ? 'Share a new moment'
                      : 'Create your first moment'}
              </h3>
              <p>
                {section === 'Saved'
                  ? 'Moments you bookmark appear here.'
                  : section === 'Highlights'
                    ? 'Keep a favorite moment on your profile.'
                    : 'Moments stay up for 24 hours.'}
              </p>
              {action && <button onClick={add}>{section === 'Moments' ? 'Create' : action}</button>}
              {!action && section === 'Highlights' && <button onClick={() => set('create')}>New Moment</button>}
            </div>
          ) : (
            <div className="picture-grid profile-grid">
              {items.map((p) => (
                <div key={p.id} className="moment-tile">
                  <button title={p.text || 'Moment'} onClick={() => showPost(p.id)}>
                    <img loading="lazy" src={p.pic} alt={p.text || 'Moment'} />
                  </button>
                  {section !== 'Saved' && (
                    <button
                      className="tile-star"
                      aria-label={p.highlighted ? 'Remove from Highlights' : 'Add to Highlights'}
                      aria-pressed={!!p.highlighted}
                      onClick={() => postChange(p.id, 'highlight')}
                    >
                      <Star size={16} fill={p.highlighted ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        {section === 'Moments' && complete < steps.length && (
          <section className="profile-progress" aria-label="Complete your profile">
            <h3>Complete your profile</h3>
            <p>
              {complete} of {steps.length} complete
            </p>
            <div className="rail">
              {[...steps]
                .sort((a, b) => Number(a.done) - Number(b.done))
                .map(({ field, label, done, icon: StepIcon }) => (
                  <button
                    key={field}
                    onClick={() => set(field)}
                    aria-label={(done ? 'Edit ' : 'Set ') + label.toLowerCase()}
                  >
                    <span>
                      <StepIcon size={27} strokeWidth={1.65} />
                    </span>
                    {label}
                    <small>{done ? 'Added' : 'Add'}</small>
                  </button>
                ))}
            </div>
          </section>
        )}
      </div>
      {modal === 'highlight' && (
        <Sheet title="Add to Highlights" close={close}>
          <div className="picture-grid profile-grid">
            {candidates.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  postChange(p.id, 'highlight');
                  close();
                  setSection('Highlights');
                }}
              >
                <img src={p.pic} alt={p.text || 'Moment'} loading="lazy" />
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {modal === 'friends' && <FriendList close={close} back={close} />}
      {modal === 'share' && <ProfileLink close={close} />}
      {modal === 'settings' && <Settings close={close} />}
      {(modal === 'edit' || shortcut) && <ProfileEditor close={close} initial={shortcut} />}
      {modal === 'register' && <Identity close={close} />}
      {modal === 'create' && <CreateMoment close={close} />}
    </div>
  );
}
