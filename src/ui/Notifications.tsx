import { useEffect, useRef, useState } from 'react';
import { CookieHelp } from './Session';
import {
  CheckCheck,
  ChevronRight,
  Settings2,
  Smartphone,
  Volume2,
  Check,
  Vibrate,
  Phone,
  BellRing,
} from 'lucide-react';
import { alertKinds, ago, type AlertKind } from '@/lib/model';
import { titles } from '@/lib/match';
import { devicePush, supportsPush, type PushState } from './device-push';
import { playAlert, wakeAlerts } from './notification-audio';
import { request } from './api';
import { useApp } from './store';
import { Avatar, Empty, Row, Sheet, Switch, Segments } from './UI';
import { AlertIcon, Bin, Icon } from './icons';
import './notices.css';

const glyph = (v: AlertKind) =>
  v === 'Calls' ? 'Phone' : v === 'Games' ? 'playpad' : v === 'Together' ? 'heart' : 'Messages';
function Preferences() {
  const { desk, update, user, toast, setRegister, noCookie } = useApp();
  const [available, set] = useState<PushState | null>(null),
    [busy, wait] = useState(false),
    [detail, hint] = useState('');
  const stop = useRef<(() => void) | undefined>(undefined);
  const supported = supportsPush();
  const ready = supported && user.registered && !noCookie;
  const enabled = !!available?.enabled;
  const choice =
    available?.preview ??
    desk.pushPreview ??
    (enabled || available?.repair || desk.previews === false ? 'private' : 'full');
  const blocked = available?.permission === 'denied';
  useEffect(() => () => stop.current?.(), []);
  useEffect(() => {
    if (!ready || busy) return;
    let active = true;
    const refresh = () => {
      if (!document.hidden)
        void devicePush(user.id)
          .then((cfg) => {
            if (active) set(cfg);
          })
          .catch(() => {
            if (active) hint('Could not check this device. Check your connection and retry.');
          });
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [ready, user.id, busy]);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    hint('');
    wait(true);
    try {
      await action();
    } catch (e) {
      const err = e as Error;
      hint(
        err.name === 'NotAllowedError'
          ? 'Allow notifications in site settings, then try again.'
          : err.name === 'AbortError'
            ? 'Push service unavailable. Check your connection and try again.'
            : err.message,
      );
    } finally {
      wait(false);
    }
  }
  async function preview(value: NonNullable<PushState['preview']>) {
    await request('push', { op: 'preview', owner: user.id, preview: value });
    set((prev) => prev && { ...prev, preview: value });
    update((d) => {
      d.pushPreview = value;
    });
  }
  async function toggle() {
    if (!ready || !available?.key || blocked) return;
    if (!enabled) {
      // Keep the browser prompt in the original click handler.
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') {
        hint(permission === 'default' ? 'Permission dismissed. Tap the switch to try again.' : 'Permission denied.');
        return;
      }
      if (!available.preview && !available.repair) await preview(choice);
    }
    const cfg = await devicePush(user.id, enabled ? 'disable' : 'enable');
    set(cfg);
    if (!enabled && !cfg.enabled) throw Error('Device not connected. Check your notification permission.');
    toast(enabled ? 'Push notifications off' : 'Notifications enabled on this device');
  }
  async function test() {
    const cfg = await devicePush(user.id, 'repair');
    if (!cfg.enabled) throw Error('Reconnect this device first.');
    await request('push', { op: 'test', owner: user.id });
    toast('Test sent. Check your notification shade.');
  }
  const status = !user.registered
    ? 'Sign in required'
    : noCookie
      ? 'Site data blocked'
      : !supported
        ? 'Unavailable'
        : !available
          ? 'Checking…'
          : blocked
            ? 'Blocked'
            : !available.key
              ? 'Unavailable'
              : enabled
                ? 'Connected'
                : available.repair
                  ? 'Reconnect'
                  : 'Off';
  const explanation = noCookie
    ? 'Allow site data to connect this device.'
    : !supported
      ? 'Use a browser that supports Web Push. On iPhone, use Safari → Share → Add to Home Screen, then open the app from its icon.'
      : !user.registered
        ? 'Sign in to receive messages and calls on this device.'
        : blocked
          ? 'Open browser site settings → Notifications → Allow. Also check that your phone allows notifications from this browser.'
          : available && !available.key
            ? 'Push delivery is unavailable. In-app alerts still work.'
            : enabled
              ? 'Messages and calls can reach this device when the app is closed.'
              : 'Turn on alerts for messages and calls, then choose Allow when prompted.';
  return (
    <div className="notice-prefs">
      <div className="grouped device-notices">
        <Row
          icon={
            <span className="pref-square pref-0">
              <BellRing size={20} />
            </span>
          }
          end={
            <span aria-busy={busy} className={!ready || !available?.key || blocked || busy ? 'disabled-switch' : ''}>
              <Switch on={enabled} label="Push notifications" toggle={() => void run(toggle)} />
            </span>
          }
        >
          <strong>Push notifications</strong>
          <small className={enabled ? 'connected' : ''}>
            <Smartphone size={13} />
            {status} · This device
          </small>
        </Row>
        {enabled && (
          <Row icon={<Smartphone size={19} />} onClick={() => void run(test)}>
            Send Test Notification
          </Row>
        )}
        {ready && !available && detail && (
          <Row onClick={() => void run(async () => set(await devicePush(user.id)))}>Retry</Row>
        )}
        {available?.repair && (
          <Row onClick={() => void run(async () => set(await devicePush(user.id, 'disable')))}>
            Disconnect this device
          </Row>
        )}
      </div>
      <p className="helper">{explanation}</p>
      {detail && (
        <p role="status" className="helper danger">
          {detail}
        </p>
      )}
      {noCookie && <CookieHelp />}
      {!user.registered && (
        <button className="notice-connect" onClick={() => setRegister(true)}>
          Sign in or create an account <ChevronRight size={15} />
        </button>
      )}
      {user.registered && !noCookie && (
        <>
          <h4>Lock screen</h4>
          <div className="grouped notice-privacy" role="radiogroup" aria-label="Notification previews">
            {(
              [
                ['full', 'Name and message'],
                ['sender', 'Name only'],
                ['private', 'Hide details'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                role="radio"
                aria-checked={choice === value}
                disabled={busy}
                onClick={() => void run(() => preview(value))}
              >
                {label}
                {choice === value && <Check size={19} strokeWidth={2.6} />}
              </button>
            ))}
          </div>
          <p className="helper">
            {choice === 'full'
              ? 'All devices can show names and message text. View-once and disappearing content stay hidden.'
              : choice === 'sender'
                ? 'Show who contacted you and hide message text on all devices.'
                : 'Show only the type of alert on all devices.'}
          </p>
        </>
      )}
      <h4>Sounds & vibration</h4>
      <div className="grouped">
        {(
          [
            ['sounds', 'Message sounds', 'drop'],
            ['ringtone', 'Call ringtone', 'ring'],
            ['vibration', 'Vibration', null],
          ] as const
        ).map(([key, label, clip]) => (
          <Row
            key={key}
            icon={
              clip ? (
                <button
                  className="notice-play"
                  aria-label={'Preview ' + label.toLowerCase()}
                  onClick={() => {
                    stop.current?.();
                    wakeAlerts();
                    stop.current = playAlert(clip);
                  }}
                >
                  {clip === 'ring' ? <Phone size={17} /> : <Volume2 size={19} />}
                </button>
              ) : (
                <span className="notice-play">
                  <Vibrate size={19} />
                </span>
              )
            }
            end={
              <Switch
                label={label}
                on={desk[key] !== false}
                toggle={() => {
                  stop.current?.();
                  update((d) => {
                    d[key] = d[key] === false;
                  });
                }}
              />
            }
          >
            {label}
          </Row>
        ))}
      </div>
      <p className="helper">
        Tap a sound icon to listen. When the app is closed, your phone controls the notification tone and vibration.
      </p>
      <h4>In the app</h4>
      <div className="grouped">
        {(
          [
            ['banners', 'In-app banners'],
            ['previews', 'Banner previews'],
          ] as const
        ).map(([key, label]) => (
          <Row
            key={key}
            end={
              <Switch
                label={label}
                on={desk[key] !== false}
                toggle={() =>
                  update((d) => {
                    d[key] = d[key] === false;
                  })
                }
              />
            }
          >
            {label}
          </Row>
        ))}
      </div>
      <h4>Notify me about</h4>
      <div className="grouped">
        {alertKinds.map((v, i) => (
          <Row
            key={v}
            icon={
              <span className={'pref-square pref-' + i}>
                <Icon name={glyph(v)} size={18} />
              </span>
            }
            end={
              <Switch
                label={v + ' notifications'}
                on={desk.notices?.[v] !== false}
                toggle={() =>
                  update((d) => {
                    d.notices ??= {};
                    d.notices[v] = d.notices[v] === false;
                  })
                }
              />
            }
          >
            {v === 'Together' ? 'Love Space' : v}
          </Row>
        ))}
      </div>
      <p className="helper">
        Muted and archived chats stay quiet. These preferences apply to your in-app alerts and push notifications.
      </p>
    </div>
  );
}
export default function Notifications({
  close,
  back,
  initialSettings = false,
}: {
  close: () => void;
  back?: () => void;
  initialSettings?: boolean;
}) {
  const {
    desk,
    notices,
    open,
    update,
    now,
    people,
    displayName,
    showGames,
    find,
    friendRequests,
    newNotice,
    groupAlerts,
  } = useApp();
  const [prefs, settings] = useState(initialSettings);
  const [filter, select] = useState<'All' | 'Unread' | 'Calls'>('All');
  const visible = notices.filter(
    (n) => filter === 'All' || (filter === 'Unread' ? newNotice(n) : n.category === 'Calls'),
  );
  const pending = filter !== 'Calls' && (friendRequests > 0 || groupAlerts.length > 0);
  const [clearing, clear] = useState(false);
  function seen() {
    const t = Date.now();

    update((d) => {
      d.alertReadAt = t;
    });
  }
  if (prefs)
    return (
      <Sheet title="Notification Settings" close={close} back={back || (() => settings(false))}>
        <Preferences />
      </Sheet>
    );
  return (
    <Sheet
      large
      title="Notifications"
      className="notice-sheet"
      close={close}
      tools={
        <button className="sheet-back" aria-label="Notification settings" onClick={() => settings(true)}>
          <Settings2 size={18} strokeWidth={2.4} />
        </button>
      }
    >
      <button className="grouped setup-push" onClick={() => settings(true)}>
        <span className="pref-square">
          <AlertIcon size={21} />
        </span>
        <span>
          <strong>Push notifications</strong>
          <small>Messages, calls, previews & sounds</small>
        </span>
        <Icon name="right" size={14} />
      </button>
      <Segments options={['All', 'Unread', 'Calls'] as const} value={filter} onChange={select} />
      {filter !== 'Calls' &&
        groupAlerts.map((g) => (
          <button
            key={g.id}
            className="grouped setup-push group-notice"
            onClick={() => {
              close();
              window.dispatchEvent(new CustomEvent('bc:open-group', { detail: g.role === 'invited' ? '' : g.id }));
            }}
          >
            <span className="club-icon">{g.icon}</span>
            <span>
              <strong>{g.title}</strong>
              <small>
                {g.role === 'invited'
                  ? 'Group invitation'
                  : g.unread + ' unread · ' + (desk.previews === false ? 'New messages' : g.last || 'Messages')}
              </small>
            </span>
            <Icon name="right" size={14} />
          </button>
        ))}
      {filter !== 'Calls' && friendRequests > 0 && (
        <button
          className="grouped setup-push"
          onClick={() => {
            close();
            find({ title: 'Find People', mode: 'both', section: 'Requests' });
          }}
        >
          <span className="pref-square">
            <Icon name="addPerson" size={21} />
          </span>
          <span>
            <strong>Friend requests</strong>
            <small>{friendRequests} pending</small>
          </span>
          <Icon name="right" size={14} />
        </button>
      )}
      {!!notices.length && (
        <div className="notify-actions">
          <b>Recent</b>
          <button onClick={seen} disabled={!notices.some(newNotice)}>
            <CheckCheck size={17} />
            Mark all read
          </button>
          <button aria-label="Clear notifications" onClick={() => clear(!clearing)}>
            <Bin size={18} />
          </button>
        </div>
      )}
      {clearing && (
        <div className="notice-clear pop">
          <button onClick={() => clear(false)}>Cancel</button>
          <button
            className="danger"
            onClick={() => {
              update((d) => {
                d.dismissed = [...new Set([...(d.dismissed || []), ...notices.map((v) => v.key)])].slice(-300);
                d.alertReadAt = Date.now();
              });
              clear(false);
            }}
          >
            Clear all alerts
          </button>
        </div>
      )}
      <div className="person-list">
        {visible.map((n) => {
          const sender = people[n.peer];
          if (!sender) return null;
          return (
            <div key={n.key} className={'notice-item' + (newNotice(n) ? ' fresh' : '')}>
              <button
                className="notice-entry"
                onClick={() => {
                  update((d) => {
                    d.seenAlerts = [...(d.seenAlerts || []), n.key].slice(-300);
                  });
                  close();
                  if (n.game) showGames({ game: n.game, peer: n.peer });
                  else open(n.peer);
                }}
              >
                <span className="notice-pic">
                  <Avatar person={sender} size={48} />
                  <i className={'pref-' + alertKinds.indexOf(n.category)}>
                    <Icon name={glyph(n.category)} size={13} />
                  </i>
                </span>
                <span className="flex1">
                  <b>{displayName(n.peer)}</b>
                  <small>
                    {n.game ? titles[n.game] + ' · ' : ''}
                    {desk.previews === false && n.category === 'Messages' ? 'New message' : n.label}
                  </small>
                </span>
                <time>
                  {ago(n.at, now)}
                  {newNotice(n) && <i />}
                </time>
              </button>
              <button
                aria-label={'Dismiss alert from ' + displayName(n.peer)}
                onClick={() =>
                  update((d) => {
                    d.dismissed = [...(d.dismissed || []), n.key].slice(-300);
                  })
                }
              >
                <Bin size={15} />
              </button>
            </div>
          );
        })}
      </div>
      {!visible.length && !pending && (
        <Empty text={filter === 'Calls' ? 'No missed calls' : 'You’re all caught up'} icon={<AlertIcon size={44} />} />
      )}
    </Sheet>
  );
}
