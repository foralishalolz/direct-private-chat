import { request, chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only disposable local data');
const baseURL = 'http://localhost:3000',
  password = randomUUID(),
  users = [],
  errors = [];
const post = async (c, path, data) => {
  const r = await c.post('/api/' + path, { data });
  assert(r.ok(), path + ' ' + r.status());
  return r.json();
};
async function account(name) {
  const c = await request.newContext({ baseURL });
  const { user, desk } = await post(c, 'session', {
    op: 'register',
    password,
    profile: {
      name,
      username: 'qa_' + randomUUID().slice(0, 8),
      bio: '',
      pic: '',
    },
  });
  const result = { c, id: user.id, desk };
  users.push(result);
  return result;
}
const room = async (a, b) => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id];
const btn = (p, name) => p.getByRole('button', { name, exact: true }).last();
const open = async (p) => {
  await p.locator('.convo-inner').first().click();
  await p.locator('.composer textarea').waitFor();
};
const draft = (p) => p.locator('.composer textarea');
let browser, p, r;
try {
  const a = await account('River'),
    b = await account('June');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  await post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: {
      op: 'send',
      message: { id: randomUUID(), by: a.id, at: Date.now(), text: 'Hello' },
    },
  });
  await post(b.c, 'sync', {
    op: 'room',
    peer: a.id,
    action: {
      op: 'send',
      message: {
        id: randomUUID(),
        by: b.id,
        at: Date.now(),
        text: 'Hello back',
      },
    },
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  async function page(user, width) {
    const p = await browser.newPage({
      baseURL,
      viewport: { width, height: 840 },
      hasTouch: width < 800,
      storageState: await user.c.storageState(),
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('UI error', e.message);
    });
    await p.goto('/');
    await open(p);
    return p;
  }
  p = await page(a, 1360);
  r = await page(b, 390);
  const shot = async (page, title) => {
    if (!process.env.SCREENSHOTS) return;
    await page.waitForTimeout(480);
    await page.screenshot({ path: '../expressions-' + title + '.png' });
  };
  let attemptsAtSheet = 0;
  await r.route('**/expressions/extras-v1.webp', (route) =>
    ++attemptsAtSheet === 1 ? route.abort() : route.continue(),
  );
  await r.route('**/emoji-art/keyboard.json', (route) => route.abort(), {
    times: 1,
  });
  await btn(r, 'Emoji').click();
  await r.locator('.emoji-keys .extra-face').first().waitFor();
  assert(attemptsAtSheet >= 2);
  await btn(r, 'Retry loading full keyboard').click();
  await btn(r, 'Retry loading full keyboard').waitFor({ state: 'detached' });
  await r.locator('.emoji-scroll').evaluate((el) => (el.scrollTop = 0));
  const face = r.locator('.emoji-keys button[aria-label="😀"] .polished');
  await face.waitFor();
  assert.match(await face.evaluate((n) => getComputedStyle(n).backgroundImage), /faces-v2/);
  await r.locator('.emoji-keys button[aria-label="🤒"] .fun-face').waitFor();
  await shot(r, 'Keyboard');
  assert.equal(await r.locator('.face-shortcuts').count(), 0);
  for (const label of ['Basics', 'Couples', 'Animated']) assert.equal(await btn(r, label).count(), 0);
  const firstGem = r.locator('.emoji-keys .liquid-gem').first();
  await firstGem.hover();
  assert.equal(await firstGem.evaluate((el) => getComputedStyle(el).animationName), 'none');
  await r.waitForTimeout(300);
  assert.equal(await firstGem.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
  await btn(r, 'Love').click();
  await r.locator('.emoji-keys .pair').first().waitFor();
  await r.locator('.emoji-keys .couple-moment').first().waitFor();
  await r.locator('.emoji-keys .couple-moment').nth(31).waitFor({ state: 'attached' });
  await shot(r, 'NewCoupleMoments');
  await r.getByLabel('Search emoji').fill('Heart embrace');
  const embrace = r.locator('.emoji-keys .couple-moment');
  await embrace.waitFor();
  assert.match(await embrace.evaluate((el) => getComputedStyle(el).backgroundImage), /couple-moments-v1/);
  await btn(r, 'Heart embrace').click();
  assert.equal(await draft(r).inputValue(), '🤗\u200d❤️');
  await btn(r, 'Backspace').click();
  await r.getByLabel('Search emoji').fill('Winter warmers');
  const winter = r.locator('.emoji-keys .couple-moment');
  await winter.waitFor();
  assert.match(await winter.evaluate((el) => getComputedStyle(el).backgroundImage), /couple-moments-v2/);
  await btn(r, 'Winter warmers').click();
  assert.equal(await draft(r).inputValue(), '🧣\u200d😘');
  await btn(r, 'Backspace').click();
  await r.getByLabel('Search emoji').fill('');
  await shot(r, 'AnimatedPairs');
  await btn(r, 'Faces').click();
  assert.equal(await r.locator('.expression-tabs').count(), 0);
  await shot(r, 'Couples');
  for (const [width, height] of [
    [320, 640],
    [768, 980],
    [390, 840],
  ]) {
    await r.setViewportSize({ width, height });
    await shot(r, 'Couples-' + width);
    const tabs = r.locator('.emoji-keys');
    assert(await tabs.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
    const backspace = await btn(r, 'Backspace').boundingBox();
    assert(backspace && backspace.y + backspace.height <= height + 1);
  }
  await btn(r, 'Cheek to cheek').click();
  assert.equal(await draft(r).inputValue(), '🥰\u200d🫂');
  await r.locator('.draft-expressions .affection').waitFor();
  await btn(r, 'Backspace').click();
  assert.equal(await draft(r).inputValue(), '');
  await btn(r, 'Tease').click();
  await btn(r, 'Send').click();
  const tease = p.locator('.solo-glyph .affection[aria-label="Tease"]');
  await tease.waitFor();
  assert.equal(await tease.textContent(), '😋\u200d👅');
  assert.equal((await room(a, b)).letters.at(-1).text, '😋\u200d👅');
  assert.equal(await tease.evaluate((n) => getComputedStyle(n).animationName), 'none');
  await tease.click();
  assert.equal(await p.locator('.gem-burst').count(), 0);
  assert.equal(await tease.evaluate((n) => n.getAnimations({ subtree: true }).length), 0);
  console.log('Category row removed, static picker, couple artwork, backspace, delivery and no tap bursts passed');
  // A solo emoji used to grow reaction artwork to the message font size.
  // Keep the other browser's sync polling offline to exercise the event itself.
  const bubble = r
    .locator('.letter .msg-bubble')
    .filter({ has: r.locator('.solo-glyph .affection') })
    .first();
  await p.route('**/api/sync', (route) => (route.request().method() === 'GET' ? route.abort() : route.continue()));
  const touch = await r.context().newCDPSession(r);
  const box = await bubble.boundingBox();
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
  });
  await btn(r, 'React').waitFor({ timeout: 2500 });
  await r.waitForTimeout(140);
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await btn(r, 'React').waitFor();
  assert.equal(await r.getByText('Decorate', { exact: true }).count(), 0);
  await shot(r, 'Menu');
  await r.locator('.tap-bar button').first().click();
  const receivedHeart = p.locator('.reactions .liquid-gem.polished');
  await receivedHeart.waitFor({ timeout: 5500 });
  const heart = bubble.locator('.reactions .liquid-gem');
  const [w, h] = await heart.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
  assert(w >= 18 && w <= 24 && h === w);
  await shot(r, 'Heart');
  await bubble.locator('.reactions').click();
  await btn(r, 'React').click();
  const picker = r.locator('.reaction-sheet');
  await picker.getByLabel('Search emoji').fill('wave');
  assert.equal(await picker.locator('.emoji-keys button').first().getAttribute('aria-label'), '👋');
  await btn(r, 'Skin tone').click();
  await btn(r, 'Tone 4').click();
  await shot(r, 'Wave');
  let attempts = 0;
  await r.route('**/api/sync', async (route) => {
    const request = route.request();
    if (request.method() === 'POST' && request.postDataJSON()?.action?.op === 'react') {
      attempts++;
      if (attempts === 1) {
        const res = await route.fetch();
        assert(res.ok());
        await route.abort();
        return;
      }
    }
    await route.continue();
  });
  await btn(r, '👋🏽').click();
  await p.locator('.reactions [data-motion=wave]').waitFor({ timeout: 5500 });
  await r.waitForTimeout(1250);
  assert.equal(attempts, 2);
  const sentId = (await room(a, b)).letters.at(-1).id;
  assert.equal((await room(a, b)).letters.at(-1).reactions[b.id], '👋🏽');
  await r.unroute('**/api/sync');
  await p.unroute('**/api/sync');
  await p.locator('#letter-' + sentId + ' .msg-bubble').click({ button: 'right' });
  await p.locator('.tap-bar button').first().click();
  await bubble.locator('.reactions .liquid-gem').nth(1).waitFor();
  await shot(r, 'TwoReactions');
  await bubble.locator('.reactions').click();
  await btn(r, 'Remove reaction').click();
  await p.locator('.reactions [data-motion=wave]').waitFor({ state: 'detached' });
  assert.equal(await bubble.locator('.reactions .liquid-gem').count(), 1);
  await btn(r, 'Emoji').click();
  await btn(r, '👋🏽').click();
  assert.equal(await draft(r).inputValue(), '👋🏽');
  await btn(r, 'Send').click();
  const waving = p.locator('.solo-glyph [data-motion=wave]');
  await waving.waitFor();
  assert.equal(await waving.textContent(), '👋🏽');
  assert.equal(await waving.evaluate((n) => getComputedStyle(n).animationName), 'none');
  await shot(r, 'WaveMessage');
  console.log(
    'Live reaction without polling, retry after lost response, dual reactions, removal and waving hand passed',
  );
  await btn(p, 'Emoji').click();
  await btn(p, 'Fun faces').click();
  await p.locator('.emoji-keys .fun-face').first().waitFor();
  await shot(p, 'Fun');
  for (const count of [192, 225]) {
    await p.locator('.emoji-scroll').evaluate((n) => (n.scrollTop = n.scrollHeight));
    await p
      .locator('.emoji-keys .fun-face')
      .nth(count - 1)
      .waitFor({ state: 'attached' });
  }
  await btn(p, 'Lovestruck kiss').click();
  await btn(p, 'Send').click();
  const fun = r.locator('.solo-glyph .fun-face');
  await fun.waitFor();
  assert.equal(await fun.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
  assert.equal(await fun.getAttribute('aria-label'), 'Lovestruck kiss');
  await shot(r, 'Sent');
  await btn(r, 'Emoji').click();
  await r.getByLabel('Search emoji').fill('tongue');
  await r.locator('.emoji-keys .tongue').waitFor();
  await btn(r, 'Little trouble').waitFor();
  await r.getByLabel('Search emoji').fill('animated');
  await shot(r, 'Animated');
  await btn(r, 'Close emoji').click();
  console.log('Fun faces, pagination and search passed');
  const original = (await room(a, b)).letters[0];
  await p.locator('#letter-' + original.id + ' .msg-bubble').click({ delay: 540 });
  await btn(p, 'More emoji').click();
  await btn(p, 'Love').click();
  await btn(p, 'Double kiss').click();
  await r.locator('.reactions .affection[aria-label="Double kiss"]').waitFor();
  await r.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await fun.evaluate((n) => getComputedStyle(n).animationName), 'none');
  await p.reload();
  await open(p);
  await tease.waitFor();
  await draft(p).fill('Hi ' + (await tease.textContent()) + ' 👩🏾‍❤️‍💋‍👨🏼 🇮🇳');
  await btn(p, 'Send').click();
  const mixed = r.locator('.typed-text').filter({ hasText: 'Hi ' }).last();
  await mixed.waitFor();
  assert.equal(await mixed.locator('.liquid-gem').count(), 3);
  assert.equal(await mixed.locator('.affection').count(), 1);
  console.log('Reaction, reduced motion, reload, mixed emoji sequences passed');
  const sendMoment = '😴\u200d😊';
  await draft(p).fill(sendMoment);
  await btn(p, 'Send').click();
  const newMoment = r.locator('.solo-glyph .couple-moment[aria-label="Sleeping on you"]');
  await newMoment.waitFor();
  assert.equal(await newMoment.textContent(), sendMoment);
  assert.match(await newMoment.evaluate((el) => getComputedStyle(el).backgroundImage), /couple-moments-v2/);
  console.log('New illustrated expression sent across browsers');
  const upload = await a.c.post('/api/media?peer=' + b.id, {
    headers: { 'Content-Type': 'image/png' },
    data: await readFile('public/app-192.png'),
  });
  assert(upload.ok());
  const photoId = randomUUID();
  await post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: {
      op: 'send',
      message: {
        id: photoId,
        by: a.id,
        at: Date.now(),
        kind: 'photo',
        url: (await upload.json()).url,
        text: 'Photo',
      },
    },
  });
  const photo = r.locator('#letter-' + photoId + ' .msg-bubble');
  await photo.locator('img').waitFor();
  // Ordinary React taps still work, but holding the same key lifts it
  // straight into the conversation without opening a second control panel.
  await photo.click({ delay: 510 });
  await btn(r, 'React').click();
  assert.equal(await btn(r, 'Place sticker').count(), 0);
  await btn(r, 'Love').click();
  const token = btn(r, 'Kiss and blush');
  await token.scrollIntoViewIfNeeded();
  const start = await token.boundingBox();
  await r.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await r.mouse.down();
  await r.locator('.sticker-drag-art').waitFor();
  const target = await photo.boundingBox();
  await r.mouse.move(target.x + target.width * 0.4, target.y + target.height * 0.5, { steps: 12 });
  await r.mouse.wheel(0, -100);
  await shot(r, 'PlaceSticker');
  await r.mouse.up();
  const placed = p.locator('#letter-' + photoId + ' .sticker-on .pair');
  await placed.waitFor();
  assert.equal(await placed.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
  const placement = Object.values((await room(a, b)).letters.at(-1).placements)[0];
  assert.equal(placement.scope, 'message');
  assert.equal(placement.target, photoId);
  assert(placement.size > 52);
  assert(placement.x > 30 && placement.x < 50 && placement.y > 40 && placement.y < 60);
  await shot(p, 'Placed');
  await r.reload();
  await open(r);
  const movable = photo.locator('.movable-sticker');
  await movable.waitFor();
  // Lift an existing sticker itself, not the original reaction menu.
  const initial = await movable.boundingBox();
  await r.mouse.move(initial.x + initial.width / 2, initial.y + initial.height / 2);
  await r.mouse.down();
  await r.locator('.sticker-drag-art').waitFor();
  const spot = await r.locator('.chat-scroll').evaluate((el) => {
    const b = el.getBoundingClientRect(),
      header = document.querySelector('.chat-header').getBoundingClientRect();
    const anchors = [...el.querySelectorAll('[data-sticker-anchor]')].map((e) => e.getBoundingClientRect());
    for (let y = 0.35; y < 0.9; y += 0.09)
      for (let x = 0.1; x < 0.95; x += 0.1) {
        const a = b.left + b.width * x,
          c = header.bottom + (b.bottom - header.bottom) * y;
        if (!anchors.some((r) => a >= r.left && a <= r.right && c >= r.top && c <= r.bottom)) return { x: a, y: c };
      }
    throw Error('No blank space');
  });
  await r.mouse.move(spot.x, spot.y, { steps: 10 });
  await r.mouse.up();
  await p.locator('.chat-sticker-layer .sticker-on .pair').waitFor();
  const floating = Object.values((await room(a, b)).letters.at(-1).placements)[0];
  assert.equal(floating.scope, 'chat');
  assert.equal(floating.size, placement.size);
  await p.reload();
  await open(p);
  await p.locator('.chat-sticker-layer .sticker-on .pair').waitFor();
  const free = await r.locator('.chat-sticker-layer .movable-sticker').boundingBox();
  await r.mouse.move(free.x + free.width / 2, free.y + free.height / 2);
  await r.mouse.down();
  const trash = r.locator('.sticker-drop-trash');
  await trash.waitFor();
  const bin = await trash.boundingBox();
  await r.mouse.move(bin.x + bin.width / 2, bin.y + bin.height / 2, { steps: 8 });
  await r.mouse.up();
  await p.locator('.chat-sticker-layer .sticker-on').waitFor({ state: 'detached' });
  console.log('Hold-to-drag, direct reposition, resize, reload and drag-to-trash passed');
  await p.reload();
  await r.reload();
  await p.locator('.inbox-views').getByRole('button', { name: 'Groups', exact: true }).click();
  await btn(p, 'New group').click();
  await p.getByPlaceholder('Group name').fill('Midnight Club');
  await p.locator('.club-pick').first().click();
  await btn(p, 'Create group').click();
  await p.getByPlaceholder('Group message').waitFor();
  await btn(r, 'Join group').click();
  await r.getByPlaceholder('Group message').waitFor();
  await btn(r, 'Group emoji').click();
  await btn(r, 'Love').click();
  await btn(r, 'Heart squeeze').click();
  await shot(r, 'Group');
  await btn(r, 'Send to group').click();
  await p.locator('.club-expression .affection[aria-label="Heart squeeze"]').waitFor();
  await p.locator('.club-expression').click({ button: 'right' });
  await btn(p, 'More group reactions').click();
  await btn(p, 'Fun faces').click();
  await btn(p, 'Lovestruck kiss').click();
  await r.locator('.club-reactions .fun-face').waitFor();
  await p.locator('.club-expression').click({ button: 'right' });
  await btn(p, 'More group reactions').click();
  await btn(p, 'Stickers').click();
  const smitten = btn(p, 'Smitten');
  await smitten.scrollIntoViewIfNeeded();
  const from = await smitten.boundingBox();
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await p.mouse.down();
  await p.locator('.sticker-drag-art').waitFor();
  const to = await p.locator('.club-expression').boundingBox();
  await p.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await p.mouse.up();
  await r.locator('.club-expression .sticker-on .love-pack').waitFor();
  await p.locator('.club-reactions').click();
  await btn(p, 'Remove reaction').click();
  await r.locator('.club-reactions').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  const { groups } = await (await a.c.get('/api/groups')).json();
  const gid = groups[0].id;
  assert.equal(groups[0].lastMine, false);
  const details = async (u, view) => (await u.c.get('/api/groups?id=' + gid + '&view=' + view)).json();
  const theirMessage = (await details(a, 'chat')).messages.at(-1);
  assert.equal(
    Object.entries(theirMessage.placements).find(([key]) => key.startsWith(a.id + ':'))[1].value,
    'p:smitten',
  );
  assert.deepEqual(theirMessage.reactions, {});
  await post(a.c, 'groups', { op: 'pin', gid, id: theirMessage.id });
  const authored = await details(b, 'chat');
  assert.equal(authored.group.lastMine, true);
  assert.equal(authored.messages.at(-1).placements[a.id], undefined);
  assert.equal(Object.values(authored.messages.at(-1).placements)[0].value, 'p:smitten');
  await post(a.c, 'groups', { op: 'read', gid, through: theirMessage.sent });
  assert.equal((await details(a, 'chat')).pins.length, 0);
  assert.equal(authored.messages.at(-1).pinned, true);
  assert.equal(authored.pins.length, 0);
  assert.equal((await details(b, 'pins')).messages.length, 0);
  assert.equal((await details(a, 'pins')).messages[0].id, theirMessage.id);
  console.log('Group delivery, incoming pins and author visibility passed');
} catch (e) {
  if (p) await p.screenshot({ path: '../expressions-fail-desktop.png' }).catch(() => {});
  if (r) await r.screenshot({ path: '../expressions-fail-phone.png' }).catch(() => {});
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', {
      op: 'deleteAccount',
      password,
      confirmation: 'DELETE',
    });
    await c.dispose();
  }
}
