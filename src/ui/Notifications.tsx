import { useEffect, useState } from 'react';
import { CookieHelp } from './Session';
import { CheckCheck, ChevronRight, Settings2, Smartphone } from 'lucide-react';
import { alertKinds, ago, type AlertKind } from '@/lib/model';
import { titles } from '@/lib/match';
import { request } from './api';
import { useApp } from './store';
import { Avatar, Empty, Row, Sheet, Switch } from './UI';
import { AlertIcon, Bin, Icon } from './icons';
import './notices.css';

type PushState = { key: string | null; enabled: boolean };
const glyph = (v: AlertKind) =>
  v === 'Calls' ? 'Phone' : v === 'Games' ? 'playpad' : v === 'Together' ? 'heart' : 'Messages';
async function bounded<T>(task: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(Error('timeout')), 14000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
function Preferences() {
  const { desk, update, toast, user, setRegister, noCookie } = useApp();
  const [available, set] = useState<PushState | null>(null),
    [busy, wait] = useState(false),
    [detail, hint] = useState('');
  const supported =
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;
  useEffect(() => {
    if (!supported || noCookie) return;
    let on = true;
    (async () => {
      try {
        const cfg = await request<PushState>('push');
        const existing = await navigator.serviceWorker.getRegistration();
        const subscription = await existing?.pushManager?.getSubscription();
        if (on) set({ ...cfg, enabled: !!subscription && Notification.permission === 'granted' && cfg.enabled });
      } catch {
        if (on) hint('Open bitchat in a separate tab to manage device alerts.');
      }
    })();
    return () => {
      on = false;
    };
  }, [supported, noCookie]);
  async function toggle() {
    if (!available?.key || busy) return;
    hint('');
    wait(true);
    try {
      const enable = !available.enabled;
      if (enable) {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          hint('Allow notifications in your browser’s site settings, then try again.');
          return;
        }
      }
      const reg = await bounded(navigator.serviceWorker.ready);
      let sub = await reg.pushManager.getSubscription();
      if (!enable) {
        await request('push', { op: 'off' });
        await sub?.unsubscribe();
      } else {
        const raw = available.key.replace(/-/g, '+').replace(/_/g, '/');
        const key = Uint8Array.from(atob(raw.padEnd(Math.ceil(raw.length / 4) * 4, '=')), (s) => s.charCodeAt(0));
        const prev = sub?.options.applicationServerKey;
        if (sub && prev && new Uint8Array(prev).some((n, i) => n !== key[i])) {
          await sub.unsubscribe();
          sub = null;
        }
        sub ??= await bounded(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
        await request('push', { op: 'on', subscription: sub.toJSON() });
      }
      set({ ...available, enabled: enable });
      toast(enable ? 'Push notifications enabled' : 'Push notifications off');
    } catch (e) {
      hint(
        (e as Error).name === 'NotAllowedError'
          ? 'Open the app in its own tab and allow notifications in site settings.'
          : 'Couldn’t connect to your push provider. Check device permissions and try again.',
      );
    } finally {
      wait(false);
    }
  }
  async function test() {
    wait(true);
    try {
      await request('push', { op: 'test' });
      toast('Test notification sent');
    } catch (e) {
      hint((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const explanation = noCookie
    ? 'Allow site data to connect this device.'
    : !supported
      ? 'For push alerts on iPhone, use Safari → Share → Add to Home Screen, then open bitchat from there.'
      : available && !available.key
        ? 'Push delivery isn’t configured on this server. In-app alerts still work.'
        : !user.registered
          ? 'Create an account for alerts from other members.'
          : 'Push alerts hide message text on your lock screen.';
  return (
    <div className="notice-prefs">
      <div className="grouped">
        <Row
          icon={
            <span className="pref-square">
              <AlertIcon size={20} />
            </span>
          }
          end={
            <span aria-busy={busy} className={!supported || !available?.key || busy ? 'disabled-switch' : ''}>
              <Switch on={!!available?.enabled} label="Push notifications" toggle={() => void toggle()} />
            </span>
          }
        >
          Push notifications
        </Row>
        {available?.enabled && (
          <Row icon={<Smartphone />} onClick={() => void test()}>
            Send Test Notification
          </Row>
        )}
      </div>
      <p className="helper">{explanation}</p>
      {detail && (
        <p role="status" className="helper danger">
          {detail}
        </p>
      )}
      {(noCookie || (!!detail && window.self !== window.top)) && <CookieHelp />}
      {!user.registered && (
        <button className="notice-connect" onClick={() => setRegister(true)}>
          Sign in or create an account <ChevronRight size={15} />
        </button>
      )}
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
  const { desk, notices, open, update, now, people, showGames, find, followRequests } = useApp();
  const [prefs, settings] = useState(initialSettings);
  const [lastSeen, mark] = useState(desk.alertReadAt || 0);
  const [clearing, clear] = useState(false);
  function seen() {
    const t = Date.now();
    mark(t);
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
          <small>This device & alert settings</small>
        </span>
        <Icon name="right" size={14} />
      </button>
      {followRequests > 0 && (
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
            <strong>Follow requests</strong>
            <small>{followRequests} pending</small>
          </span>
          <Icon name="right" size={14} />
        </button>
      )}
      {!!notices.length && (
        <div className="notify-actions">
          <b>Recent</b>
          <button onClick={seen} disabled={!notices.some((n) => n.at > lastSeen)}>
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
        {notices.map((n) => {
          const sender = people[n.peer];
          if (!sender) return null;
          return (
            <button
              className="notice-entry"
              key={n.key}
              onClick={() => {
                seen();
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
                <b>{sender.name}</b>
                <small>
                  {n.game ? titles[n.game] + ' · ' : ''}
                  {n.label}
                </small>
              </span>
              <time>
                {ago(n.at, now)}
                {n.at > lastSeen && <i />}
              </time>
            </button>
          );
        })}
      </div>
      {!notices.length && !followRequests && <Empty text="You’re all caught up" icon={<AlertIcon size={44} />} />}
    </Sheet>
  );
}
