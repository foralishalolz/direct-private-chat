// bitchat 2.61. No signed-in responses or chats are stored in Cache Storage.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      const stale = (await caches.keys()).filter((key) => key.startsWith('bitchat-shell-'));
      await Promise.all(stale.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  ),
);

const labels = {
  message: 'You have a new message.',
  ring: 'Incoming voice call. Tap to open.',
  missed: 'Missed voice call',
  together: 'You have an update in Couple Space.',
  invite: 'A friend invited you to play.',
  turn: 'Your turn in a live game.',
  test: 'Notifications are ready on this device.',
};

async function inView(packet) {
  if (!packet.account || !packet.from || !['message', 'together', 'ring'].includes(packet.kind)) return false;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const opened = await Promise.all(
    windows
      .filter((c) => c.visibilityState === 'visible')
      .map(
        (c) =>
          new Promise((resolve) => {
            const channel = new MessageChannel();
            const finish = (result) => {
              clearTimeout(deadline);
              channel.port1.close();
              resolve(result);
            };
            const deadline = setTimeout(() => finish(false), 280);
            channel.port1.onmessage = (e) => finish(e.data === true);
            const { from, account, group, kind, call } = packet;
            try {
              c.postMessage({ type: 'bc-view', from, account, group, kind, call }, [channel.port2]);
            } catch {
              finish(false);
            }
          }),
      ),
  );
  return opened.some(Boolean);
}

async function display(packet) {
  const { from, account, group, kind, call, game, messageId } = packet;
  const tag = ['bc', account, packet.category, call || group || from].join(':');
  const ring = kind === 'ring';
  const at = packet.at || Date.now();
  const stale = ring && Date.now() - at > 35000;
  const existing = await self.registration.getNotifications({ tag }).catch(() => []);
  if (
    existing.some(
      (n) => n.timestamp > at || (ring && n.data?.kind === 'missed') || (messageId && n.data?.messageId === messageId),
    )
  )
    return;
  if (await inView(packet)) return;
  const silent = packet.silent === true || stale;
  const options = {
    body: stale ? 'Voice call ended' : packet.body || labels[kind] || 'New activity in bitchat.',
    icon: '/app-192.png?v=255',
    badge: '/badge.png?v=255',
    timestamp: at,
    tag,
    silent,
    data: { from, account, group, game, call: ring && !stale ? call : undefined, kind, messageId },
    renotify: !silent,
    requireInteraction: ring && !stale,
  };
  if (!silent) options.vibrate = packet.vibration === false ? [] : ring ? [300, 150, 300, 150, 300] : [95, 50, 75];
  if (ring && !stale)
    options.actions = [
      { action: 'open', title: 'Open call' },
      { action: 'dismiss', title: 'Dismiss' },
    ];
  const title = packet.title || 'bitchat';
  try {
    await self.registration.showNotification(title, options);
  } catch {
    // Some implementations reject actions or vibration options.
    await self.registration.showNotification(title, {
      body: options.body,
      tag,
      data: options.data,
      silent,
      icon: options.icon,
    });
  }
}

// Preserve provider order across asynchronous foreground checks and notification writes.
const deliveries = new Map();
self.addEventListener('push', (event) => {
  let packet = {};
  try {
    packet = event.data?.json() || {};
  } catch {}
  const lane = [packet.account, packet.category, packet.call || packet.group || packet.from].join(':');
  const delivery = (deliveries.get(lane) || Promise.resolve()).catch(() => {}).then(() => display(packet));
  deliveries.set(lane, delivery);
  event.waitUntil(
    delivery.finally(() => {
      if (deliveries.get(lane) === delivery) deliveries.delete(lane);
    }),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      if (!event.oldSubscription || Notification.permission !== 'granted') return;
      const info = await fetch('/api/push', { cache: 'no-store' });
      if (!info.ok) return;
      const { owner, enabled } = await info.json();
      if (!enabled || !owner) return;
      const sub =
        event.newSubscription || (await self.registration.pushManager.subscribe(event.oldSubscription.options));
      await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: 'renew',
          owner,
          previous: event.oldSubscription.endpoint,
          subscription: sub.toJSON(),
        }),
      });
    })().catch(() => {}),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  event.waitUntil(
    (async () => {
      const packet = event.notification.data || {},
        target = new URL('/', self.location.origin);
      const valid = (s) => typeof s === 'string' && /^[0-9a-f-]{36}$/.test(s);
      if (valid(packet.from) && valid(packet.account) && packet.from !== packet.account) {
        target.searchParams.set('open', packet.from);
        target.searchParams.set('account', packet.account);
        if (packet.game) target.searchParams.set('game', packet.game);
        if (valid(packet.group)) target.searchParams.set('group', packet.group);
        if (valid(packet.call)) target.searchParams.set('call', packet.call);
      }
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const live = all.find((c) => {
        const u = new URL(c.url);
        return u.origin === target.origin && u.pathname === '/';
      });
      if (live) {
        try {
          await live.focus();
          live.postMessage({ type: 'bitchat-open', url: target.href });
          return;
        } catch {
          /* A tab may close during focus. */
        }
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});
