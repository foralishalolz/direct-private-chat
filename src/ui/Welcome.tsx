'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Download, Moon, Sun, UsersRound } from 'lucide-react';
import { Showcase } from './Showcase';
import { AccountForm, type AccountMode } from './AccountForm';
import { request } from './api';

export function BrandMark() {
  return (
    <div className="brand-halo" aria-hidden="true">
      <img src="/app-192.png" width="112" height="112" alt="" />
    </div>
  );
}

export function useViewport() {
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

export type View = AccountMode | 'forgot';
type WelcomeProps = { mode?: View; issue?: string; mail?: boolean };
const paths = { login: '/login', register: '/signup', forgot: '/forgot-password' };

function entryError(issue?: string) {
  switch (issue) {
    case undefined:
      return '';
    case 'reset':
      return 'Check your code and new password.';
    case 'cookies':
      return 'Allow cookies to sign in.';
    case '400':
      return 'Please check your entry.';
    case '401':
      return 'Check your username and password.';
    case '409':
      return 'This username is taken.';
    case '429':
      return 'Too many attempts. Try again later.';
    default:
      return 'Could not connect. Try again shortly.';
  }
}

type InstallEvent = Event & { prompt: () => Promise<void> };
function stripAuth(url: URL) {
  url.pathname = '/';
  for (const name of ['auth', 'issue', 'entered']) url.searchParams.delete(name);
  return url;
}

export function Landing({ mode: initial, issue, mail }: WelcomeProps) {
  const [mode, show] = useState(initial);
  const [error, setError] = useState(entryError(issue));
  const [light, setLight] = useState(false);
  const [ready, setReady] = useState(false);
  const [install, setInstall] = useState<InstallEvent>();
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setReady(true);
      try {
        setLight(localStorage.getItem('bc:entry-theme') === 'light');
      } catch {}
    });
    const update = () => {
      const name = location.pathname;
      const auth = new URL(location.href).searchParams.get('auth');
      show(
        name === '/login' || auth === 'login'
          ? 'login'
          : name === '/signup' || auth === 'register'
            ? 'register'
            : name === '/forgot-password'
              ? 'forgot'
              : undefined,
      );
      setError('');
    };
    const save = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    window.addEventListener('popstate', update);
    window.addEventListener('beforeinstallprompt', save);
    if ('serviceWorker' in navigator && window.isSecureContext)
      void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('popstate', update);
      window.removeEventListener('beforeinstallprompt', save);
    };
  }, []);
  function choose(view?: View) {
    const target = stripAuth(new URL(location.href));
    if (view) target.pathname = paths[view];
    if (!mode && view) history.pushState({ entry: true }, '', target);
    else if (!view && history.state?.entry) history.back();
    else history.replaceState(null, '', target);
    show(view);
    setError('');
  }
  function enterApp() {
    const url = stripAuth(new URL(location.href));
    url.searchParams.set('entered', '1');
    location.replace(url);
  }
  return (
    <div className="entry-surface full" data-tone={light ? 'pearl' : 'night'} data-open={!!mode}>
      <div className="aurora" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="landing full scroll" inert={!!mode}>
        <header className="brand-row">
          <span className="wordmark">
            <img width="42" height="42" src="/app-192.png" alt="" />
            bitchat
          </span>
          <div className="top-tools">
            {install && (
              <button
                aria-label="Install bitchat"
                onClick={() => {
                  void install.prompt().catch(() => {});
                  setInstall(undefined);
                }}
              >
                <Download />
              </button>
            )}
            {ready && (
              <button
                aria-label={'Use ' + (light ? 'dark' : 'light') + ' theme'}
                onClick={() => {
                  setLight(!light);
                  try {
                    localStorage.setItem('bc:entry-theme', light ? 'dark' : 'light');
                  } catch {}
                }}
              >
                {light ? <Moon /> : <Sun />}
              </button>
            )}
          </div>
        </header>
        <div className="entry-hero">
          <div className="welcome-copy">
            <div className="kicker">
              <UsersRound aria-hidden size={18} /> For couples &amp; friends
            </div>
            <h1>
              Close, even
              <br />
              <em>miles apart.</em>
            </h1>
            <form
              className="home-actions"
              id="account-actions"
              action="/"
              method="get"
              onSubmit={(e) => {
                e.preventDefault();
                const button = (e.nativeEvent as SubmitEvent).submitter;
                choose(button?.getAttribute('value') === 'register' ? 'register' : 'login');
              }}
            >
              <button type="submit" value="login" formAction="/login" className="primary">
                Sign In <ArrowRight size={21} aria-hidden />
              </button>
              <button type="submit" value="register" formAction="/signup" className="secondary">
                Create Account
              </button>
            </form>
          </div>
          <Showcase ready={ready} />
        </div>
        <footer className="welcome-footer">
          <span>© 2026 bitchat</span>
          <a
            href="/forgot-password"
            onClick={(event) => {
              event.preventDefault();
              choose('forgot');
            }}
          >
            Account recovery
            <ArrowRight size={15} aria-hidden />
          </a>
        </footer>
      </div>
      {mode && (
        <AccountForm
          key={mode}
          mode={mode}
          close={() => choose()}
          navigate={choose}
          initialError={error}
          navigationForm="account-actions"
          mail={mail}
          enterApp={enterApp}
          authenticate={async (data) => {
            const response = await request<{ code?: string }>('enter', data);
            if (response.code) return response.code;
            enterApp();
          }}
        />
      )}
    </div>
  );
}

export default function Welcome(props: WelcomeProps) {
  useViewport();
  return (
    <main className="stage liquid dark welcome-page">
      <div className="app-canvas">
        <Landing {...props} />
      </div>
    </main>
  );
}
