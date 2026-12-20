'use client';
import { X } from './symbols';
import { appleEmoji } from './GlassEmoji';
import { useEffectEvent, useEffect, useRef, useState, type ReactNode } from 'react';
import { hasPhoto, type Boot } from '@/lib/model';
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
import { PenLine, ArrowRight, Sparkle } from 'lucide-react';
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
import './violet.css';
import './orchid.css';
import './liquid.css';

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
  const { tab, tabTo, user, unreadTotal: direct, groupUnread, buzz } = useApp();
  const unreadTotal = direct + groupUnread;
  const gesture = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null);
  const ignoreClick = useRef(false);
  const [hoverTab, previewTab] = useState<number>();
  // Measure the buttons, so dragging works on the bottom dock and the desktop rail.
  function tabAt(x: number, y: number, nav: HTMLElement) {
    return Array.from(nav.querySelectorAll('button')).findIndex((button) => {
      const box = button.getBoundingClientRect();
      return x >= box.left - 2 && x <= box.right + 2 && y >= box.top - 3 && y <= box.bottom + 3;
    });
  }
  function cancelSlide() {
    gesture.current = null;
    previewTab(undefined);
  }
  return (
    <div className="dock-wrap">
      <nav
        className="dock glass"
        aria-label="Main"
        data-sliding={hoverTab !== undefined || undefined}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          ignoreClick.current = false;
          gesture.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || g.pointer !== e.pointerId || !e.buttons) return;
          if (!g.moved) {
            if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
            g.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          const index = tabAt(e.clientX, e.clientY, e.currentTarget);
          previewTab(index < 0 ? undefined : index);
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g || g.pointer !== e.pointerId) return;
          cancelSlide();
          if (!g.moved) return;
          ignoreClick.current = true;
          const name = tabs[tabAt(e.clientX, e.clientY, e.currentTarget)];
          if (name && name !== tab) {
            buzz(6);
            tabTo(name);
          }
        }}
        onClickCapture={(e) => {
          if (ignoreClick.current && e.detail) {
            e.preventDefault();
            e.stopPropagation();
            ignoreClick.current = false;
          }
        }}
        onPointerCancel={cancelSlide}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) cancelSlide();
        }}
      >
        <i className="dock-puck" style={{ transform: `translateX(${(hoverTab ?? tabs.indexOf(tab)) * 100}%)` }} />
        {tabs.map((name) => (
          <button
            key={name}
            data-hovered={hoverTab === tabs.indexOf(name) || undefined}
            aria-label={name}
            aria-description={name === 'Messages' && unreadTotal > 0 ? unreadTotal + ' unread' : undefined}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => {
              buzz(6);
              if (tab === name)
                document
                  .querySelector('.page-tab .scroll')
                  ?.scrollTo({
                    top: 0,
                    behavior:
                      !document.querySelector('.stage.reduced') &&
                      !matchMedia('(prefers-reduced-motion: reduce)').matches
                        ? 'smooth'
                        : 'instant',
                  });
              tabTo(name);
            }}
          >
            <span>
              {name === 'Profile' && hasPhoto(user.pic) ? (
                <Avatar person={user} size={24} />
              ) : (
                <Icon name={name} size={name === 'Phone' ? 24 : name === 'Messages' ? 28 : 27} />
              )}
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
function BrandMark() {
  return (
    <div className="brand-halo" aria-hidden="true">
      <i />
      <i />
      <Sparkle className="glint glint-one" size={16} />
      <Sparkle className="glint glint-two" size={10} />
      <img src="/app-192.png" width="112" height="112" alt="" />
    </div>
  );
}

function DesktopStart() {
  const { find, rooms, people, open, displayName, unread, folder } = useApp();
  const recent = Object.keys(rooms)
    .filter((id) => people[id] && rooms[id].letters.length && folder(id) === 'Messages')
    .sort((a, b) => (rooms[b].letters.at(-1)?.at || 0) - (rooms[a].letters.at(-1)?.at || 0))
    .slice(0, 4);
  return (
    <div className="desktop-start full">
      <div className="desktop-welcome">
        <BrandMark />
        <h2>bitchat</h2>
        <div className="welcome-controls">
          <button className="primary" onClick={() => find({ title: 'New Message', mode: 'message' })}>
            <Icon name="compose" size={18} /> New message
          </button>
          <button className="secondary" onClick={() => find({ title: 'Find People', mode: 'both' })}>
            <Icon name="addPerson" size={18} /> Find people
          </button>
        </div>
        {!!recent.length && (
          <section className="recent-faces" aria-label="Recent conversations">
            {recent.map((id) => (
              <button key={id} onClick={() => open(id)} title={displayName(id)}>
                <span>
                  <Avatar person={people[id]} size={48} />
                  {unread(id) > 0 && <i>{Math.min(99, unread(id))}</i>}
                </span>
                <b>{displayName(id)}</b>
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
        <BrandMark />
        <h1>bitchat</h1>
      </div>
      <div className="home-actions">
        <button className="primary" onClick={() => show('login')}>
          Sign In <ArrowRight size={18} aria-hidden="true" />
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
      <main className={'stage liquid' + (c.desk.dark ? ' dark' : '') + (c.desk.motion ? '' : ' reduced')}>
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
