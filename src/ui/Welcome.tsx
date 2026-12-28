'use client';

import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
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

type WelcomeProps = { mode?: AccountMode; issue?: string };

function entryError(issue?: string) {
  switch (issue) {
    case undefined:
      return '';
    case 'cookies':
      return 'Allow cookies for this site, then sign in again.';
    case '400':
      return 'Please check your entry.';
    case '401':
      return 'Check your username and password.';
    case '409':
      return 'This username is taken.';
    case '429':
      return 'Too many attempts. Try again in 15 minutes.';
    default:
      return 'Could not connect. Please try again shortly.';
  }
}

export function Landing({ mode: initial, issue }: WelcomeProps) {
  const [mode, show] = useState(initial);
  const [error, setError] = useState(entryError(issue));
  function choose(next?: AccountMode) {
    show(next);
    setError('');
    const url = new URL(location.href);
    if (url.searchParams.has('auth') || url.searchParams.has('entered')) {
      url.searchParams.delete('auth');
      url.searchParams.delete('issue');
      url.searchParams.delete('entered');
      history.replaceState(history.state, '', url);
    }
  }
  return (
    <>
      <div className="landing full scroll" inert={!!mode}>
        <div className="home-hero">
          <BrandMark />
          <h1>bitchat</h1>
        </div>
        {/* Only navigation belongs to this GET form. Credentials are always posted separately. */}
        <form
          id="account-actions"
          className="home-actions"
          method="get"
          action="/"
          onSubmit={(event) => {
            event.preventDefault();
            const button = (event.nativeEvent as SubmitEvent).submitter;
            choose(button?.getAttribute('value') === 'register' ? 'register' : 'login');
          }}
        >
          <button type="submit" name="auth" value="login" className="primary">
            Sign In <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button type="submit" name="auth" value="register" className="secondary">
            Create Account
          </button>
        </form>
      </div>
      {mode && (
        <AccountForm
          mode={mode}
          close={() => choose()}
          initialError={error}
          navigationForm="account-actions"
          authenticate={async (data) => {
            await request('enter', data);
            const url = new URL(location.href);
            url.searchParams.delete('auth');
            url.searchParams.delete('issue');
            url.searchParams.set('entered', '1');
            location.replace(url);
          }}
        />
      )}
    </>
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
