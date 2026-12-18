import { request, chromium } from 'playwright';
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
const btn = (p, name) => p.getByRole('button', { name, exact: true }).last();
const open = async (p) => {
  await p.locator('.convo-inner').first().click();
  await p.locator('.composer textarea').waitFor();
};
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
    action: { op: 'send', message: { id: randomUUID(), by: b.id, at: Date.now(), text: 'Hello back' } },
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
  const uploads = [];
  r.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/api/stickers')) uploads.push(req.url());
  });
  r.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 180));
  });
  const picture = await r.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = 540;
    cv.height = 420;
    const g = cv.getContext('2d');
    g.fillStyle = '#eae0f9';
    g.fillRect(0, 0, 540, 420);
    const grad = g.createRadialGradient(205, 159, 5, 265, 212, 165);
    grad.addColorStop(0, '#ffee90');
    grad.addColorStop(1, '#ff9a08');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(270, 210, 150, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = g.strokeStyle = '#502006';
    g.lineCap = 'round';
    g.lineWidth = 14;
    for (const x of [220, 320]) {
      g.beginPath();
      g.ellipse(x, 180, 12, 22, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(270, 210, 78, 0.45, 2.68);
    g.stroke();
    return cv.toDataURL('image/jpeg', 0.94).split(',')[1];
  });
  const file = { name: 'Glow.jpg', buffer: Buffer.from(picture, 'base64'), mimeType: 'image/jpeg' };
  const sample = () =>
    r.locator('.cut-art canvas').evaluate((c) => {
      const g = c.getContext('2d');
      return [g.getImageData(3, 3, 1, 1).data[3], g.getImageData(c.width / 2, c.height / 2, 1, 1).data[3]];
    });
  const alpha = async () => {
    const a = await sample();
    assert(a[0] < 8 && a[1] > 240, JSON.stringify(a));
  };
  await btn(r, 'Emoji').click();
  await btn(r, 'Love').click();
  await shot(r, 'Together');
  await btn(r, 'Forehead kiss').click();
  await btn(r, 'Send').click();
  const first = p.locator('.solo-glyph .together-face');
  await first.waitFor();
  assert.equal(await first.getAttribute('data-motion'), 'snuggle');
  assert.match(await first.evaluate((n) => getComputedStyle(n).animationName), /ec-snuggle/);
  await first.click({ button: 'right' });
  await btn(p, 'More emoji').click();
  await p.getByLabel('Search emoji').fill('boba');
  await btn(p, 'Boba side eye').click();
  await r.locator('.reactions .extra-face').waitFor();
  await shot(r, 'PairReaction');
  await btn(r, 'Emoji').click();
  await btn(r, 'Fun faces').click();
  assert.equal(await r.getByText('Credits').count(), 0);
  await btn(r, 'Faces').click();
  await r.getByLabel('Upload emoji', { exact: true }).setInputFiles(file);
  await shot(r, 'FirstUpload');
  await btn(r, 'Remove background').click();
  await r.locator('.cut-editor [role=status]').waitFor({ state: 'detached', timeout: 30000 });
  await shot(r, 'Auto');
  await alpha();
  await btn(r, 'Show original').click();
  assert.deepEqual(await sample(), [255, 255]);
  await btn(r, 'Show original').click();
  const canvas = r.locator('.cut-art canvas');
  await canvas.tap();
  assert.equal((await sample())[1], 0);
  await btn(r, 'Restore').click();
  await canvas.tap();
  await alpha();
  await btn(r, 'Undo edit').click();
  assert.equal((await sample())[1], 0);
  await btn(r, 'Undo edit').click();
  await alpha();
  assert.equal(uploads.length, 0);
  await btn(r, 'Use cutout').click();
  await shot(r, 'CutPreview');
  await btn(r, 'Use original').click();
  await btn(r, 'Remove background').click();
  await btn(r, 'Use cutout').click();
  await btn(r, 'Save emoji').click();
  await btn(r, 'Glow').waitFor();
  assert.equal(uploads.length, 1);
  async function saved() {
    return await (await b.c.get('/api/stickers')).json();
  }
  const [item] = await saved();
  assert.equal(item.kind, 'emoji');
  const data = await r.evaluate(async (id) => {
    const blob = await (await fetch('/api/stickers?asset=' + id)).blob();
    const art = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = art.width;
    c.height = art.height;
    const g = c.getContext('2d');
    g.drawImage(art, 0, 0);
    return [
      blob.type,
      art.width,
      g.getImageData(0, 0, 1, 1).data[3],
      g.getImageData(art.width / 2, art.height / 2, 1, 1).data[3],
    ];
  }, item.id);
  assert(data[0] === 'image/png' && data[1] < 540 && data[2] === 0 && data[3] > 240, JSON.stringify(data));
  console.log('New animated emoji, cross-account reaction, local editing and transparent PNG verified', data);
  await r.locator('.gem-tabs').getByText('Stickers').click();
  const upload = r.getByLabel('Upload sticker', { exact: true });
  await upload.setInputFiles({ ...file, name: 'Sun.jpg' });
  await btn(r, 'Remove background').click();
  await btn(r, 'Use cutout').click();
  await btn(r, 'Save sticker').click();
  await btn(r, 'Sun').waitFor();
  await upload.setInputFiles(['Buddy', 'Sunny'].map((n) => ({ ...file, name: n + '.jpg' })));
  await r.getByLabel('Remove backgrounds').check();
  await btn(r, 'Import stickers').click();
  await btn(r, 'Sunny').waitFor({ timeout: 24000 });
  const items = await saved();
  assert.equal(items.filter((i) => i.kind === 'sticker' && i.mime === 'image/png').length, 3);
  await upload.setInputFiles(file);
  await btn(r, 'Remove background').click();
  await btn(r, 'Cancel cutout').click();
  await btn(r, 'Cancel').click();
  assert.equal(uploads.length, 4);
  await r.setViewportSize({ width: 320, height: 618 });
  await r.context().route('**/cutout-worker-v1.mjs', (route) => route.abort());
  await upload.setInputFiles(file);
  await btn(r, 'Remove background').click();
  await r.locator('.cut-editor [role=alert]').waitFor();
  assert.equal(await btn(r, 'Use cutout').isDisabled(), true);
  await canvas.tap();
  assert.equal((await sample())[1], 0);
  await shot(r, 'HandEdit');
  await btn(r, 'Use cutout').click();
  await btn(r, 'Use original').waitFor();
  await btn(r, 'Cancel').click();
  assert.equal(uploads.length, 4);
  assert.deepEqual(errors, []);
  console.log('Single and batch sticker cutouts, cancel and saved library passed');
} catch (e) {
  if (r) await r.screenshot({ path: '../cutout-error.png' }).catch(() => {});
  if (p) await p.screenshot({ path: '../cutout-desktop-error.png' }).catch(() => {});
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password, confirmation: 'DELETE' });
    await c.dispose();
  }
}
