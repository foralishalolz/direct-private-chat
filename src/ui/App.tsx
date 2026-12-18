'use client';
import { appleEmoji } from './GlassEmoji';
import { useEffectEvent, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Boot } from '@/lib/model';
import { tabs, useApp, useController, Workspace } from './store';
import { Icon } from './icons';
import dynamic from 'next/dynamic';
import Inbox from './Inbox';
import Moments, { PostViewer, StoryViewer } from './Moments';
import Profile, { Identity } from './Profile';
import Phone from './Phone';
import Call from './Call';
import BanGate from './BanGate';
import Chat from './Chat';
import Couple from './Couple';
import { Lightbox } from './Photos';
import { PeopleSheet } from './UI';
import './inbox.css';
import Discover from './Discover';
import { DeleteAccount } from './Safety';
import { Avatar } from './UI';
import { DeviceBridge, SessionScreen } from './Session';
import { PenLine, X } from 'lucide-react';
import './polish.css';
import './release.css';
import './home.css';
import './interactions.css';
import './crystal.css';
import './preferences.css';
import './refresh.css';
import './adaptive.css';
import './continuity.css';
import './workspace.css';

const Arcade = dynamic(() => import('./boards/Arcade'), { ssr: false });
function Reminder() {
  const { desk, people, now, update, startCall } = useApp();
  const due = desk.reminders?.find((v) => v.at <= now && people[v.id]);
  if (!due) return null;
  const dismiss = () =>
    update((d) => {
      d.reminders = d.reminders?.filter((v) => v.id !== due.id);
    });
  return (
    <div className="draw-invite glass">
      <Avatar person={people[due.id]} size={39} />
      <button
        onClick={() => {
          dismiss();
          startCall(due.id);
        }}
      >
        <span>
          <b>Call {people[due.id].name}</b>
          <small>Callback reminder</small>
        </span>
        <i>
          <Icon name="Phone" size={14} />
          Call
        </i>
      </button>
      <button aria-label="Dismiss" onClick={dismiss}>
        <X size={17} />
      </button>
    </div>
  );
}
function Dock() {
  const { tab, tabTo, unreadTotal: direct, groupUnread, buzz } = useApp();
  const unreadTotal = direct + groupUnread;
  return (
    <div className="dock-wrap">
      <nav className="dock glass" aria-label="Main">
        <i className="dock-puck" style={{ transform: `translateX(${tabs.indexOf(tab) * 100}%)` }} />
        {tabs.map((name) => (
          <button
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => {
              buzz(6);
              if (tab === name) document.querySelector('.page-tab .scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
              tabTo(name);
            }}
          >
            <span>
              <Icon name={name} size={name === 'Phone' ? 24 : name === 'Messages' ? 28 : 27} />
              {name === 'Messages' && unreadTotal > 0 && (
                <b className="badge">{unreadTotal > 99 ? '99+' : unreadTotal}</b>
              )}
            </span>
            {name}
          </button>
        ))}
      </nav>
    </div>
  );
}
function DesktopStart() {
  const { find, groups, rooms, people, open, displayName, unread } = useApp();
  const recent = Object.keys(rooms)
    .filter((id) => people[id] && rooms[id].letters.length)
    .sort((a, b) => (rooms[b].letters.at(-1)?.at || 0) - (rooms[a].letters.at(-1)?.at || 0))
    .slice(0, 4);
  return (
    <div className="desktop-start full">
      <div className="desktop-welcome">
        <span className="message-orbit glass">
          <img src="/app-192.png" alt="" />
        </span>
        <h2>Your messages</h2>
        <p>Choose a conversation or start a new one.</p>
        <button className="primary" onClick={() => find({ title: 'New Message', mode: 'message' })}>
          <Icon name="compose" size={19} />
          New message
        </button>
        <div className="desktop-shortcuts">
          <button onClick={() => window.dispatchEvent(new CustomEvent('bc:open-group', { detail: '' }))}>
            <Icon name="Messages" size={18} /> Groups <span>{groups.length}</span>
          </button>
          <button onClick={() => find({ title: 'Find People', mode: 'both' })}>
            <Icon name="search" size={18} /> Find people
          </button>
        </div>
        {!!recent.length && (
          <section className="desktop-recent">
            <h3>Recent conversations</h3>
            {recent.map((id) => (
              <button key={id} onClick={() => open(id)}>
                <Avatar person={people[id]} size={40} />
                <span>
                  <b>{displayName(id)}</b>
                  <small>{unread(id) ? unread(id) + ' unread' : 'Open conversation'}</small>
                </span>
                <Icon name="right" size={15} />
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
function Banner() {
  const { banner, setBanner, people, showGames, open } = useApp(),
    start = useRef(0);
  if (!banner || !people[banner.id]) return null;
  return (
    <div
      className="app-banner glass ios-alert"
      role="status"
      onTouchStart={(e) => (start.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        if (start.current - e.changedTouches[0].clientY > 28) setBanner(null);
      }}
    >
      <button
        className="alert-open"
        onClick={() => {
          showGames(null);
          open(banner.id);
          setBanner(null);
        }}
      >
        <span className="alert-face">
          <Avatar person={people[banner.id]} size={51} />
          <i aria-hidden="true" />
        </span>
        <span className="alert-copy">
          <span>
            <b>bitchat</b>
            <small>now</small>
          </span>
          <strong>{banner.name}</strong>
          <span>{banner.label}</span>
        </span>
      </button>
      <button className="alert-x" aria-label="Dismiss notification" onClick={() => setBanner(null)}>
        <X size={14} />
      </button>
    </div>
  );
}
function Navigation({ children }: { children?: ReactNode }) {
  const { tab, chatId, closing, back, split } = useApp();
  const [delta, setDelta] = useState(0),
    drag = useRef({ x: 0, at: 0 });
  const stack = useRef<HTMLDivElement>(null);
  const [wide, resize] = useState(false);
  useEffect(() => {
    const media = matchMedia('(min-width:900px)');
    const change = () => resize(media.matches);
    change();
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const covered = !!chatId && !closing && (!wide || !split);
  const pop = useEffectEvent(() => back());
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && chatId && !document.querySelector('[data-layer]')) pop();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [chatId]);
  return (
    <>
      <div
        className={
          'root-stack full ' + (covered ? 'covered' : '') + (!chatId && tab !== 'Messages' ? ' workspace-page' : '')
        }
        inert={covered}
        style={
          delta
            ? {
                transform: `translateX(calc(-26% + ${delta * 0.26}px))`,
                transition: 'none',
              }
            : undefined
        }
      >
        <div className="page-tab full" key={tab}>
          {tab === 'Messages' ? <Inbox /> : tab === 'Moments' ? <Moments /> : tab === 'Phone' ? <Phone /> : <Profile />}
        </div>
        <Dock />
      </div>
      {!chatId && tab === 'Messages' && <DesktopStart />}
      {chatId && (
        <div
          ref={stack}
          className={'thread-stack full ' + (!split ? 'expanded ' : '') + (closing ? 'popping' : '')}
          key={chatId}
          style={delta ? { transform: `translate3d(${delta}px,0,0)`, transition: 'none' } : undefined}
        >
          {children}
          <div
            className="back-edge"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, at: Date.now() };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) setDelta(Math.max(0, e.clientX - drag.current.x));
            }}
            onPointerCancel={() => setDelta(0)}
            onPointerUp={() => {
              if (
                delta > (stack.current?.clientWidth || 400) * 0.32 ||
                (delta > 50 && Date.now() - drag.current.at < 320)
              )
                back();
              setDelta(0);
            }}
          />
        </div>
      )}
    </>
  );
}
function useViewport() {
  useEffect(() => {
    const vp = window.visualViewport,
      canvas = document.querySelector<HTMLElement>('.stage');
    if (!vp || !canvas) return;
    const sync = () => {
      if (vp.scale !== 1) return;
      canvas.style.height = `${vp.height}px`;
      canvas.style.transform = `translateY(${vp.offsetTop}px)`;
      canvas.style.setProperty(
        '--safe',
        window.innerHeight - vp.height > 120 ? '0px' : 'env(safe-area-inset-bottom,0px)',
      );
    };
    sync();
    vp.addEventListener('resize', sync);
    vp.addEventListener('scroll', sync);
    return () => {
      vp.removeEventListener('resize', sync);
      vp.removeEventListener('scroll', sync);
    };
  }, []);
}
function Home() {
  const [mode, show] = useState<'login' | 'register'>();
  return (
    <div className="landing full scroll">
      <div className="home-hero">
        <div className="home-mark">
          <img src="/app-192.png" alt="" />
        </div>
        <h1>bitchat</h1>
        <p>
          Messages, voice calls, and moments
          <br />
          with your favorite people.
        </p>
      </div>
      <div className="home-actions">
        <button className="primary" onClick={() => show('login')}>
          Sign In
        </button>
        <button className="secondary" onClick={() => show('register')}>
          Create Account
        </button>
      </div>
      {mode && <Identity mode={mode} close={() => show(undefined)} />}
    </div>
  );
}
export default function App({ instant, initial }: { instant: number; initial?: Boot }) {
  const c = useController(instant, initial);
  useEffect(() => {
    document.documentElement.classList.toggle('native-apple', appleEmoji());
  }, []);
  const [deleting, setDeleting] = useState(false);
  useViewport();
  return (
    <Workspace.Provider value={c}>
      <main className={'stage' + (c.desk.dark ? ' dark' : '') + (c.desk.motion ? '' : ' reduced')}>
        <div className="app-canvas">
          {c.expired ? (
            <>
              <SessionScreen />
              {c.register && <Identity mode="login" close={() => c.setRegister(false)} />}
            </>
          ) : !c.user.registered ? (
            <Home />
          ) : c.lock ? (
            <>
              <BanGate remove={() => setDeleting(true)} lock={c.lock} logout={() => c.auth({ op: 'logout' })} />
              {deleting && <DeleteAccount close={() => setDeleting(false)} />}
            </>
          ) : (
            <>
              <DeviceBridge />
              <Navigation>
                {c.chatId && c.people[c.chatId] && (
                  <Chat key={c.chatId} couple={(initial, close) => <Couple initial={initial} close={close} />} />
                )}
              </Navigation>
              {c.games && <Arcade />}
              {c.photo && <Lightbox key={c.photo.url} />}
              {c.viewPost && <PostViewer />}
              {c.story && <StoryViewer />}
              {c.call && c.people[c.call.id] && <Call call={c.call} key={c.call.sid} />}
              {c.finder && (c.finder.title === 'Find People' ? <Discover /> : <PeopleSheet />)}
              {c.drawingInvite && !c.call && !c.finder && (
                <div className="draw-invite glass">
                  <Avatar person={c.drawingInvite} size={39} />
                  <button
                    onClick={() => {
                      if (!c.drawingInvite) return;
                      c.setBrushTarget(c.drawingInvite.id);
                      c.open(c.drawingInvite.id);
                    }}
                  >
                    <span>
                      <b>{c.drawingInvite.name}</b>
                      <small>Drawing in your chat</small>
                    </span>
                    <i>
                      <PenLine size={15} /> Join
                    </i>
                  </button>
                  <button aria-label="Dismiss" onClick={c.snoozeDraw}>
                    <X size={17} />
                  </button>
                </div>
              )}
              {!c.call && !c.finder && !c.drawingInvite && <Reminder />}
              {c.register && <Identity close={() => c.setRegister(false)} />}
            </>
          )}
          {c.banner && !c.call && c.user.registered && !c.expired && !c.lock && <Banner key={c.banner.key} />}
          {c.toastText && (
            <div className="toast" role="status">
              {c.toastText}
            </div>
          )}
        </div>
      </main>
    </Workspace.Provider>
  );
}
