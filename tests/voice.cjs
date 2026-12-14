const { chromium } = require('playwright'),
  { randomUUID } = require('crypto'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: [
      '--allow-loopback-in-peer-connection',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const address = 'http://localhost:3000',
    pass = randomUUID(),
    users = [];
  async function add(i) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
    p.setDefaultTimeout(14000);
    p.on('pageerror', (e) => console.log('Browser error', e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) console.log('Response', r.status(), r.url());
    });
    await p.addInitScript(() => {
      const PC = RTCPeerConnection;
      window.RTCPeerConnection = class extends PC {
        constructor(c) {
          super(c);
          window.pc = this;
        }
      };
    });
    const post = async (data) => {
      const r = await p.request.post(address + '/api/session', { data });
      assert.ok(r.ok());
      return r.json();
    };
    await post({ op: 'start' });
    const { user } = await post({
      op: 'register',
      password: pass,
      profile: {
        pic: '/media/mia.webp',
        name: 'Talk Test ' + i,
        bio: '',
        username: 'qa_' + randomUUID().slice(0, 8),
      },
    });
    users.push({ p, user, post });
    return users.at(-1);
  }
  try {
    const a = await add(1),
      b = await add(2);
    let s = await a.p.request.post(address + '/api/sync', {
      data: {
        op: 'room',
        peer: b.user.id,
        action: { op: 'send', message: { id: randomUUID(), by: a.user.id, at: Date.now(), text: 'Call me' } },
      },
    });
    assert.ok(s.ok());
    await Promise.all(users.map((x) => x.p.goto(address)));
    await a.p.locator('.convo-inner').first().click();
    await a.p.getByRole('button', { name: 'Voice Call', exact: true }).click();
    await b.p.locator('.pick-up .accept').waitFor();
    await a.p.waitForTimeout(680);
    if (process.env.SCREENSHOTS) {
      await a.p.screenshot({ path: '../outgoing.png' });
      await b.p.screenshot({ path: '../incoming.png' });
    }
    await b.p.locator('.pick-up .accept').click();
    for (let { p } of users) {
      await p.waitForFunction(
        () => /^\d+:\d+$/.test(document.querySelector('.caller p')?.textContent),
        null,
        { timeout: 15000 },
      );
      assert.ok(
        await p.evaluate(() =>
          [...document.querySelectorAll('audio')].some((a) =>
            a.srcObject?.getAudioTracks()?.some((t) => t.readyState === 'live'),
          ),
        ),
      );
      console.log('WebRTC connected with live remote audio');
    }
    await a.p.getByRole('button', { name: 'End Call', exact: true }).click();
    console.log('Audio call ended');
  } catch (e) {
    console.log(e.message);
    for (let { p } of users)
      console.log(
        'Call status',
        await p.locator('.caller p').allTextContents(),
        await p.evaluate(() => ({
          local: !!window.pc?.localDescription,
          remote: !!window.pc?.remoteDescription,
          gathering: window.pc?.iceGatheringState,
          localICE: window.pc?.localDescription?.sdp.split('a=candidate').length - 1,
          remoteICE: window.pc?.remoteDescription?.sdp.split('a=candidate').length - 1,
          status: window.pc?.iceConnectionState,
        })),
      );
    process.exitCode = 1;
  } finally {
    for (let { post } of users) await post({ op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await browser.close();
  }
})();
