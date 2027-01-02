import { Archive, Bookmark, Camera, Plus, UserRoundPlus } from './symbols';
import { ChangePassword } from './ChangePassword';
import { BannerPrivacy, bannerLabels } from './Banners';
import { ProfileEditor, type ProfileShortcut } from './ProfileEditor';
import { ProfileHero } from './ProfileHero';
import { MessageDefaults, Audience, Activity, Summary, audienceName } from './Preferences';
import {
  Download,
  History,
  Image as ImageIcon,
  Type,
  Pencil,
  QrCode,
  Settings2,
  Heart,
  ChevronRight,
  Bell,
  Search as Magnifier,
} from 'lucide-react';
import { clearPictures } from './cache';
import { FriendList } from './Friends';
import { Bin } from '@/ui/icons';
import { useState } from 'react';

import { LockKeyhole, CheckCheck, Keyboard } from 'lucide-react';
import { AccountForm, type AccountMode } from './AccountForm';
import { CookieHelp } from './Session';
import Notifications from './Notifications';
import { AlertIcon } from './icons';
import { Blocked, DeleteAccount } from './Safety';
import { ProfileLink } from './Discover';
import { Ban, ShieldAlert } from 'lucide-react';
import { CircleUserRound, Smartphone, Grid3X3, ShieldCheck, LogOut, Moon, Star, Vibrate, Zap } from 'lucide-react';
import { dayMs, hasPhoto } from '@/lib/model';
import { useApp } from './store';
import { Row, Search, Sheet, Switch } from './UI';

import { CreateMoment } from './Moments';

export function Identity({ mode = 'register', close }: { mode?: AccountMode; close: () => void }) {
  const { user, auth, toast, noCookie } = useApp();
  return (
    <AccountForm
      mode={mode}
      close={close}
      bio={user.bio}
      help={noCookie && <CookieHelp />}
      authenticate={async (data) => {
        await auth(data);
        close();
        toast(data.op === 'login' ? 'Signed in' : 'Account created');
      }}
    />
  );
}
function Settings({
  close,
  initial = '',
  alerts = false,
}: {
  close: () => void;
  initial?: 'privacy' | 'device' | '';
  alerts?: boolean;
}) {
  const { desk, update, user, auth, error, toast } = useApp();
  const [exporting, busy] = useState(false);
  async function download() {
    if (exporting) return;
    busy(true);
    try {
      const result = await fetch('/api/export', { cache: 'no-store' });
      if (!result.ok || !result.headers.get('Content-Type')?.includes('application/json'))
        throw Error('Export unavailable');
      const url = URL.createObjectURL(await result.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bitchat-profile.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      error(e);
    } finally {
      busy(false);
    }
  }
  const [extra, change] = useState(alerts ? 'alerts' : ''),
    [page, openPage] = useState<'privacy' | 'device' | ''>(initial),
    [q, search] = useState('');
  const back = () => {
    search('');
    change('');
  };
  if (extra === 'photoPrivacy' || extra === 'circle')
    return <Audience back={back} close={close} circle={extra === 'circle'} />;
  if (extra === 'defaults') return <MessageDefaults back={back} close={close} />;
  if (extra === 'activity' || extra === 'archive')
    return <Activity back={back} close={close} archive={extra === 'archive'} />;
  if (extra === 'alerts') return <Notifications close={back} back={back} initialSettings />;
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
        ['Export profile data', Download, 'export'],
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
      back={
        page && page !== initial
          ? () => {
              search('');
              openPage('');
            }
          : close
      }
      className="glass-page activity-settings"
    >
      {!page && <Search value={q} onChange={search} label="Search settings" />}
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
                    field === 'export'
                      ? void download()
                      : field === 'photos'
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
                  {field === 'export' && exporting ? 'Exporting…' : label}
                </Row>
              );
            })}
          </div>
        </section>
      ))}
      {!groups.length && <p className="empty-label">No settings found</p>}
    </Sheet>
  );
}

const collections = ['Moments', 'Highlights', 'Saved'] as const;
type ProfilePanel =
  | ProfileShortcut
  | 'privacy'
  | 'alerts'
  | 'settings'
  | 'edit'
  | 'share'
  | 'friends'
  | 'register'
  | 'create'
  | 'highlight'
  | '';

export default function Profile() {
  const { setPairWith } = useApp();
  const { user, posts, desk, now, showPost, showPhoto, postChange, friendships, friendRequests, find } = useApp();
  const [section, setSection] = useState<(typeof collections)[number]>('Highlights');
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
  const shortcut = modal === 'picture' ? modal : undefined;
  function highlightsTab() {
    setSection('Highlights');
    document.querySelector('.profile .collection-nav')?.scrollIntoView({ block: 'nearest' });
  }
  const add = () => set(section === 'Highlights' ? 'highlight' : 'create');
  const close = () => set('');
  return (
    <div className="profile full">
      <div className="padded-page scroll full">
        <header className="you-tools">
          <button aria-label="Search settings" onClick={() => set('settings')}>
            <Magnifier size={22} />
          </button>
          <div>
            <button aria-label="Share profile" onClick={() => set('share')}>
              <QrCode size={21} />
            </button>
            <button aria-label="Edit profile" onClick={() => set('edit')}>
              <Pencil size={20} />
            </button>
          </div>
        </header>
        <ProfileHero
          person={user}
          own
          photo={() => (hasPhoto(user.pic) ? showPhoto({ url: user.pic, temporary: true }) : set('picture'))}
          stats={
            <div className="profile-counts">
              <button className="friends-link" onClick={() => set('friends')}>
                <b>
                  {count}
                  {friendRequests > 0 && (
                    <span aria-label={friendRequests + ' pending requests'}>{friendRequests}</span>
                  )}
                </b>
                {count === 1 ? 'Friend' : 'Friends'}
              </button>
              <button onClick={highlightsTab}>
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

        <div className="lilac-list">
          <button onClick={() => find({ title: 'Find People', mode: 'both' })}>
            <UserRoundPlus />
            Find friends
            <ChevronRight />
          </button>
          <button onClick={() => setPairWith('choose')}>
            <Heart />
            Partner
            <ChevronRight />
          </button>
        </div>
        <div className="lilac-list">
          <button onClick={() => set('privacy')}>
            <LockKeyhole />
            Privacy
            <ChevronRight />
          </button>
          <button onClick={() => set('alerts')}>
            <Bell />
            Notifications
            <ChevronRight />
          </button>
          <button onClick={() => set('settings')}>
            <Settings2 />
            Settings
            <ChevronRight />
          </button>
        </div>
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
              <span className="empty-mark">
                {section === 'Saved' ? <Bookmark /> : section === 'Highlights' ? <Star /> : <Camera />}
              </span>
              {section === 'Saved' && <h3>No saved moments</h3>}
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
      {(modal === 'settings' || modal === 'privacy' || modal === 'alerts') && (
        <Settings close={close} initial={modal === 'privacy' ? 'privacy' : ''} alerts={modal === 'alerts'} />
      )}
      {(modal === 'edit' || shortcut) && <ProfileEditor close={close} initial={shortcut} />}
      {modal === 'register' && <Identity close={close} />}
      {modal === 'create' && <CreateMoment close={close} />}
    </div>
  );
}
