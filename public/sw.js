// bitchat 2.32. No signed-in responses or chats are stored in Cache Storage.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const stale = (await caches.keys()).filter(key => key.startsWith('bitchat-shell-'));
  await Promise.all(stale.map(key => caches.delete(key)));
  await self.clients.claim();
})()));
const labels = {
  message: 'You have a new message.',
  ring: 'Incoming voice call. Tap to answer.',
  together: 'You have an update in Couple Space.',
  invite: 'A friend invited you to play.',
  turn: 'Your turn in a live game.',
  test: 'Notifications are ready on this device.',
};
self.addEventListener('push', (event) => {
  let packet = {};
  try {
    packet = event.data?.json() || {};
  } catch {}
  const body = labels[packet.kind] || 'New activity in bitchat.';
  event.waitUntil((async()=>{
    if(packet.account&&packet.from&&['message','together'].includes(packet.kind)){
      const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      const opened=await Promise.all(clients.filter(c=>c.visibilityState==='visible').map(c=>new Promise(resolve=>{
        const channel=new MessageChannel();
        const finish=result=>{clearTimeout(deadline);channel.port1.close();resolve(result)};
        const deadline=setTimeout(()=>finish(false),240);
        channel.port1.onmessage=e=>finish(e.data===true);
        try{c.postMessage({type:'bc-view',from:packet.from,account:packet.account},[channel.port2])}catch{finish(false)}
      })));
      if(opened.some(Boolean))return;
    }
    await self.registration.showNotification('bitchat', {
      body,
      icon: '/app-192.png?v=248',
      badge: '/badge.png?v=248',
      timestamp: packet.at || Date.now(),
      tag: `bc-${packet.category}-${packet.from}`,
      data: {
        from: packet.from,
        account: packet.account,
        game: packet.game,
        call: packet.call,
        kind: packet.kind,
      },
      renotify: true,
      requireInteraction: packet.kind === 'ring',
    });
  })());
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const packet = event.notification.data || {},
        target = new URL('/', self.location.origin);
      const valid = (s) => typeof s === 'string' && /^[0-9a-f-]{36}$/.test(s);
      if (valid(packet.from) && valid(packet.account) && packet.from !== packet.account) {
        target.searchParams.set('open', packet.from);
        target.searchParams.set('account', packet.account);
        if (packet.game) target.searchParams.set('game', packet.game);
        if (valid(packet.call)) target.searchParams.set('call', packet.call);
      }
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const live = all.find((c) => {
        const u = new URL(c.url);
        return u.origin === target.origin && u.pathname === '/';
      });
      if (live) {
        await live.focus();
        live.postMessage({ type: 'bitchat-open', url: target.href });
        return;
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});
