import { Archive, Bookmark, Camera, Grid3X3, Heart, Menu, Plus, Share, UserRoundPlus } from './symbols';
import { ChangePassword } from './ChangePassword';
import { Banners, BannerPrivacy, bannerLabels } from './Banners';
import { ProfileEditor } from './ProfileEditor';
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
  ChartNoAxesCombined,
  ChevronRight,
  MessageCircle,
  Music2,
  ImagePlus,
  LogOut,
  Moon,
  Pencil,
  Settings as SettingsIcon,
  Star,
  Users,
  Vibrate,
  Zap,
} from 'lucide-react';
import { dayMs, hasPhoto } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Row, Search, Sheet, Switch } from './UI';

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
function Settings({ close, initial = '' }: { close: () => void; initial?: string }) {
  const { desk, update, user, auth, error, toast } = useApp();
  const [extra, change] = useState(initial),
    [q, search] = useState('');
  const back = () => {
    change('');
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
  if (extra === 'password') return <ChangePassword close={close} back={back} />;
  if (extra === 'bannerPrivacy') return <BannerPrivacy close={close} back={back} />;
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
        ['Profile banner privacy', ImageIcon, 'bannerPrivacy'],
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
        ['Clear local media', Bin, 'photos'],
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
      <p className="helper edition">bitchat 2.54.0</p>
    </Sheet>
  );
}
const sections = ['My Moments', 'Highlights', 'Saved'] as const;
const galleryIcons = [Grid3X3, Star, Bookmark];
export default function Profile() {
  const { user, posts, desk, now, find, showPost, showPhoto, postChange, friendships, friendRequests } = useApp();
  const [section, setSection] = useState<(typeof sections)[number]>('My Moments'),
    [modal, set] = useState<
      | 'edit'
      | 'settings'
      | 'login'
      | 'register'
      | 'create'
      | 'share'
      | 'friends'
      | 'banners'
      | 'menu'
      | 'dashboard'
      | 'archive'
      | 'activity'
      | 'alerts'
      | 'circle'
      | 'highlight'
      | ''
    >('');
  const own = posts.filter((p) => p.by === user.id),
    items =
      section === 'Highlights'
        ? own.filter((p) => p.highlighted)
        : section === 'Saved'
          ? posts.filter((p) => desk.saved.includes(p.id))
          : own.filter((p) => now - p.at < dayMs);
  const highlights = own.filter((p) => p.highlighted);
  const recent = own.filter((p) => now - p.at < dayMs);
  const candidates = recent.filter((p) => !p.highlighted);
  const likes = own.reduce((n, p) => n + p.count + p.hearts.length, 0);
  const comments = own.reduce((n, p) => n + p.comments.length, 0);
  function addMoment() {
    set(section === 'Highlights' && candidates.length ? 'highlight' : 'create');
  }
  function close() {
    set('');
  }
  return (
    <div className="profile full">
      <div className="padded-page scroll full">
        <div className="title-line social-toolbar">
          <Circle label="Edit banners" onClick={() => set('banners')}>
            {user.profileBanners?.some((b) => b.kind === 'music') ? <Music2 size={21} /> : <ImagePlus size={21} />}
          </Circle>
          <h1 title={user.username || user.name}>{user.username || user.name}</h1>
          <Circle label="Settings" onClick={() => set('settings')}>
            <SettingsIcon size={22} />
          </Circle>
          <Circle label="Profile menu" onClick={() => set('menu')}>
            <Menu size={23} />
          </Circle>
        </div>
        <ProfileHero
          person={user}
          own
          create={() => set('create')}
          photo={() => (hasPhoto(user.pic) ? showPhoto({ url: user.pic, temporary: true }) : set('edit'))}
          stats={
            <div className="identity-stats">
              <button onClick={() => set('friends')}>
                <b>{friendships.filter((v) => v.accepted).length}</b>
                <span>Friends {friendRequests > 0 && <i>{friendRequests}</i>}</span>
              </button>
              <button onClick={() => setSection('Highlights')}>
                <b>{own.filter((p) => p.highlighted).length}</b>
                <span>Highlights</span>
              </button>
              <button onClick={() => setSection('My Moments')}>
                <b>{own.filter((p) => now - p.at < dayMs).length}</b>
                <span>Moments</span>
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
        {user.registered && (
          <button className="profile-insights" onClick={() => set('dashboard')}>
            <i>
              <ChartNoAxesCombined size={20} />
            </i>
            <span>
              <b>Your dashboard</b>
              <small>
                {likes} {likes === 1 ? 'like' : 'likes'} · {comments} {comments === 1 ? 'comment' : 'comments'}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        )}
        <div className="profile-buttons">
          <button className="secondary" onClick={() => set('edit')}>
            <Pencil size={16} />
            Edit Profile
          </button>
          <button className="secondary" onClick={() => set('share')}>
            <Share size={17} /> Share profile
          </button>
          <button
            className="profile-find"
            aria-label="Find people"
            onClick={() => find({ title: 'Find People', mode: 'both' })}
          >
            <UserRoundPlus size={19} />
          </button>
        </div>
        {!user.registered && (
          <button className="secondary" onClick={() => set('register')}>
            Create Account or Sign In
          </button>
        )}
        <div className="highlight-strip rail" aria-label="Story highlights">
          <button
            onClick={() => set(candidates.length ? 'highlight' : 'create')}
            aria-label={candidates.length ? 'Choose a highlight' : 'Create a Moment'}
          >
            <i>
              <Plus size={25} />
            </i>
            <span>New</span>
          </button>
          {highlights.map((p) => (
            <button key={p.id} onClick={() => showPost(p.id)}>
              <i>
                <img loading="lazy" src={p.pic} alt="" />
              </i>
              <span>{p.text || p.place || 'Highlight'}</span>
            </button>
          ))}
        </div>
        <div className="gallery-tabs" role="group" aria-label="Profile collections">
          {sections.map((name, i) => {
            const Symbol = galleryIcons[i];
            return (
              <button key={name} aria-pressed={section === name} onClick={() => setSection(name)}>
                <Symbol size={19} />
                {name}
              </button>
            );
          })}
        </div>
        <div key={section} className="collection-body">
          {!items.length ? (
            <div className="collection-empty">
              <span className="collection-emblem" aria-hidden>
                {section === 'Saved' ? <Bookmark /> : section === 'Highlights' ? <Star /> : <Camera />}
              </span>
              <h3>
                {section === 'Saved'
                  ? 'No saved moments'
                  : section === 'Highlights'
                    ? 'No highlights yet'
                    : 'No moments yet'}
              </h3>
              {section !== 'Saved' && (
                <button className="primary" onClick={addMoment}>
                  <Plus size={18} />
                  {section === 'Highlights' ? 'Add Highlight' : 'New Moment'}
                </button>
              )}
            </div>
          ) : (
            <div className="picture-grid profile-grid">
              {section === 'Highlights' && !!candidates.length && (
                <button className="profile-add" onClick={addMoment}>
                  <Plus size={25} />
                  <span>{section === 'Highlights' ? 'Add Highlight' : 'New Moment'}</span>
                </button>
              )}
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
      </div>
      {modal === 'menu' && (
        <Sheet title="Profile menu" close={close} className="account-action-sheet">
          <div className="grouped">
            <Row icon={<SettingsIcon />} onClick={() => set('settings')}>
              Settings and privacy
            </Row>
            <Row icon={<ChartNoAxesCombined />} onClick={() => set('dashboard')}>
              Your dashboard
            </Row>
            <Row icon={<History />} onClick={() => set('activity')}>
              Your activity
            </Row>
            <Row icon={<Archive />} onClick={() => set('archive')}>
              Archive
            </Row>
            <Row
              icon={<Bookmark />}
              onClick={() => {
                setSection('Saved');
                close();
              }}
            >
              Saved
            </Row>
            <Row icon={<Music2 />} onClick={() => set('banners')}>
              Music and banners
            </Row>
          </div>
          <div className="grouped">
            <Row icon={<AlertIcon />} onClick={() => set('alerts')}>
              Notifications
            </Row>
            <Row icon={<Users />} onClick={() => set('friends')}>
              Friends and requests
            </Row>
            <Row icon={<Star />} onClick={() => set('circle')}>
              Close Friends
            </Row>
            <Row
              icon={<UserRoundPlus />}
              onClick={() => {
                close();
                find({ title: 'Find People', mode: 'both' });
              }}
            >
              Discover people
            </Row>
            <Row icon={<Share />} onClick={() => set('share')}>
              Share profile
            </Row>
          </div>
        </Sheet>
      )}
      {modal === 'dashboard' && (
        <Sheet title="Your dashboard" close={close} className="social-metrics">
          <div className="metric-pair">
            <div>
              <Heart size={21} />
              <b>{likes}</b>Likes
            </div>
            <div>
              <MessageCircle size={21} />
              <b>{comments}</b>Comments
            </div>
          </div>
          <div className="grouped">
            <Row
              icon={<Camera />}
              end={recent.length}
              onClick={() => {
                setSection('My Moments');
                close();
              }}
            >
              Live Moments
            </Row>
            <Row
              icon={<Star />}
              end={highlights.length}
              onClick={() => {
                setSection('Highlights');
                close();
              }}
            >
              Highlights
            </Row>
            <Row icon={<Users />} end={friendships.filter((f) => f.accepted).length} onClick={() => set('friends')}>
              Friends
            </Row>
            <Row icon={<History />} onClick={() => set('activity')}>
              Your activity
            </Row>
          </div>
          {!!own.length && (
            <>
              <h4>Moments and highlights</h4>
              <div className="grouped">
                {own.map((p) => (
                  <button
                    className="metric-item"
                    key={p.id}
                    onClick={() => {
                      close();
                      showPost(p.id);
                    }}
                  >
                    <img src={p.pic} loading="lazy" alt="" />
                    <b>{p.text || p.place || 'Moment'}</b>
                    <Heart size={15} />
                    {p.count + p.hearts.length}
                    <MessageCircle size={15} />
                    {p.comments.length}
                  </button>
                ))}
              </div>
            </>
          )}
        </Sheet>
      )}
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
      {['activity', 'archive', 'circle', 'alerts'].includes(modal) && <Settings initial={modal} close={close} />}
      {modal === 'banners' && <Banners back={close} close={close} />}
      {modal === 'friends' && <FriendList close={close} back={close} />}
      {modal === 'share' && <ProfileLink close={close} />}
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
