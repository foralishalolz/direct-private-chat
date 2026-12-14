import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const target = new URL(process.env.TEST_URL || 'http://localhost:3000');
if (!['localhost', '127.0.0.1'].includes(target.hostname)) throw Error('Use a disposable local deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }),
  members = [],
  password = randomUUID();
async function member(index) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  page.setDefaultTimeout(12000);
  const button = (name) => page.getByRole('button', { name, exact: true }).last();
  const start = page.waitForResponse((r) => r.url().endsWith('/api/session') && r.ok());
  await page.goto(target.href, { waitUntil: 'domcontentloaded' });
  await start;
  const post = async (data) => {
    const r = await page.request.post(new URL('/api/session', target).href, { data });
    assert(r.ok(), String(r.status()));
    return r.json();
  };
  const { user } = await post({
    op: 'register',
    profile: {
      name: `Player ${index}`,
      username: 'qa_' + randomUUID().slice(0, 8),
      bio: '',
      pic: index === 1 ? '/media/mia.webp' : '/media/noah.webp',
    },
    password,
  });
  members.push({ user, post });
  await page.reload({ waitUntil: 'domcontentloaded' });
  return {
    p: page,
    button,
    click: async (name) => button(name).click(),
    user,
    turn: () => page.locator('.arena-state').getByText('Your turn').waitFor(),
  };
}
try {
  const a = await member(1),
    b = await member(2);
  for (const game of ['Chess', 'Ludo']) {
    await a.click('Play Together');
    await a.click(game);
    await a.p.getByPlaceholder('Search name or @username').fill('@' + b.user.username);
    await a.click('Play with ' + b.user.name);
    await a.p.getByText('Invite sent', { exact: true }).waitFor();
    await b.click('Play Together');
    await b.p.locator('.match-list button').filter({ hasText: game }).click();
    await b.click('Accept & Play');
    await a.turn();
    if (game === 'Chess') {
      await a.click('e2');
      await a.click('e4');
      await b.turn();
      await b.click('d7');
      await b.click('d5');
      await a.turn();
      await a.click('e4');
      await a.click('d5');
      await b.turn();
      await b.p.reload({ waitUntil: 'domcontentloaded' });
      await b.click('Play Together');
      await b.p.locator('.match-list button').first().click();
      await b.p.locator('[data-square=d5] .snow').waitFor();
    } else {
      await a.click('Roll dice');
      await a.p.locator('.eligible').first().click();
      await b.p.waitForFunction(
        async (peer) => {
          const snapshot = await (await fetch('/api/sync')).json();
          return snapshot.live.rooms[peer].matches.ludo.cells[0] > 0;
        },
        a.user.id,
        { polling: 250 },
      );
    }
    for (const client of [a, b]) {
      await client.click('Close');
      await client.p.locator('.arcade-sheet').waitFor({ state: 'hidden' });
    }
  }
  console.log('Passed real game invitations, live turns, chess capture, game resume and Ludo dice.');
} finally {
  try {
    for (const m of members) {
      const current = await m.post({ op: 'start' });
      if (current.user.id === m.user.id)
        await m.post({ op: 'deleteAccount', confirmation: 'DELETE', password });
    }
  } finally {
    await browser.close();
  }
}
