import { useEffect, useRef, useEffectEvent } from 'react';
import { LockKeyhole, ExternalLink } from 'lucide-react';
import { isGame } from '@/lib/match';
import { real } from '@/lib/model';
import { useApp } from './store';

export function SessionScreen() {
  const { auth, setRegister, error } = useApp();
  return (
    <div className="session-guard full">
      <div className="session-symbol">
        <LockKeyhole size={35} />
      </div>
      <h2>Welcome back</h2>
      <p>Sign in to reopen your private conversations.</p>
      <button className="primary" onClick={() => setRegister(true)}>
        Sign In
      </button>
      <button className="secondary" onClick={() => auth({ op: 'logout' }).catch(error)}>
        Continue as Guest
      </button>
    </div>
  );
}
export function CookieHelp() {
  return (
    <p className="helper storage-help">
      Open bitchat in a separate tab and allow site data to save your account.{' '}
      <a className="blue" href="/" target="_blank" rel="noopener">
        Open app <ExternalLink size={13} />
      </a>
    </p>
  );
}
export function DeviceBridge() {
  const { user, people, open, showGames, unreadTotal, room, poll, find, showPost, showStory, blockedIds } =
    useApp();
  const pending = useRef<{ url: string; at: number } | null>(null);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
  }, []);
  useEffect(() => {
    if ('setAppBadge' in navigator) {
      if (unreadTotal) void navigator.setAppBadge(unreadTotal).catch(() => {});
      else void navigator.clearAppBadge().catch(() => {});
    }
  }, [unreadTotal]);
  const navigate = useEffectEvent(() => {
    const link = pending.current;
    if (!link) return;
    const url = new URL(link.url, location.origin),
      peer = url.searchParams.get('open') || '',
      game = url.searchParams.get('game');
    if (
      url.origin !== location.origin ||
      url.searchParams.get('account') !== user.id ||
      !real(peer) ||
      blockedIds.includes(peer) ||
      Date.now() - link.at > 12000
    ) {
      pending.current = null;
      return;
    }
    if (!people[peer]) return;
    if (game && isGame(game) && !room(peer).matches?.[game]) return;
    pending.current = null;
    // The call engine verifies an active incoming ring. A link never grants microphone access.
    if (url.searchParams.get('call')) return;
    find(null);
    showPost('');
    showStory('');
    if (game && isGame(game)) showGames({ peer, game });
    else {
      showGames(null);
      open(peer);
    }
  });
  const receive = useEffectEvent((url: string) => {
    pending.current = { url, at: Date.now() };
    navigate();
    void poll();
  });
  useEffect(() => {
    if (!user.registered) return;
    const worker = (e: MessageEvent) => {
      if (e.data?.type === 'bitchat-open' && typeof e.data.url === 'string') receive(e.data.url);
    };
    navigator.serviceWorker?.addEventListener('message', worker);
    if (location.search.includes('open=')) {
      const link = location.href;
      history.replaceState(null, '', location.pathname);
      queueMicrotask(() => receive(link));
    }
    return () => navigator.serviceWorker?.removeEventListener('message', worker);
  }, [user.id, user.registered]);
  useEffect(() => {
    if (pending.current) queueMicrotask(() => navigate());
  }, [people, room]);
  return null;
}
