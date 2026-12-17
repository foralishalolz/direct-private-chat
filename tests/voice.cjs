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
      // Use synthetic screen content with real WebRTC transport in both directions.
      navigator.mediaDevices.getDisplayMedia = async () => {
        const screen = document.createElement('canvas');
        screen.width = 480;
        screen.height = 270;
        const g = screen.getContext('2d');
        let step = 0;
        const timer = setInterval(() => {
          g.fillStyle = '#282462';
          g.fillRect(0, 0, 480, 270);
          g.fillStyle = '#c6a6ff';
          g.fillRect(50 + (++step % 90), 40, 240, 175);
        }, 60);
        const stream = screen.captureStream(15);
        const sound = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.addTrack(sound.getAudioTracks()[0]);
        window.capture = stream;
        stream.oninactive = () => clearInterval(timer);
        return stream;
      };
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
        pic: '',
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
      await p.waitForFunction(() => /^\d+:\d+$/.test(document.querySelector('.caller p')?.textContent), null, {
        timeout: 15000,
      });
      assert.ok(
        await p.evaluate(() =>
          [...document.querySelectorAll('audio')].some((a) =>
            a.srcObject?.getAudioTracks()?.some((t) => t.readyState === 'live'),
          ),
        ),
      );
      console.log('WebRTC connected with live remote audio');
    }
    const click = (p, name) => p.getByRole('button', { name, exact: true }).click();
    const trigger = 'Share screen or watch together';
    for (const { p } of users) {
      await p.route('https://www.youtube-nocookie.com/**', (r) =>
        r.fulfill({ contentType: 'text/html', body: 'Local player fixture' }),
      );
      await p.route('https://www.instagram.com/**', (r) =>
        r.fulfill({ contentType: 'text/html', body: 'Local Reel fixture' }),
      );
    }
    await click(a.p, trigger);
    const field = a.p.getByLabel('Video link', { exact: true });
    await field.fill('https://www.youtube.com.example.org/watch?v=abcDEFGhi01');
    assert.ok(await a.p.getByRole('button', { name: 'Invite to watch' }).isDisabled());
    await field.fill('https://youtu.be/abcDEFGhi01?t=23&si=not-shared');
    if (process.env.SCREENSHOTS) await a.p.screenshot({ path: '../shareLink242.png' });
    await click(a.p, 'Invite to watch');
    await b.p.locator('.share-invite').waitFor();
    assert.equal(await b.p.locator('iframe').count(), 0);
    await click(b.p, 'Join');
    for (const { p } of users) {
      const frame = p.locator('.shared-stage iframe');
      await frame.waitFor();
      const url = await frame.getAttribute('src');
      assert.match(url, /youtube-nocookie.com\/embed\/abcDEFGhi01/);
      assert.match(url, /start=23/);
      assert.ok(!url.includes('not-shared'));
    }
    await click(b.p, 'Stop sharing');
    await click(b.p, trigger);
    await b.p.getByLabel('Video link', { exact: true }).fill('https://www.instagram.com/reel/clip_test/');
    await click(b.p, 'Invite to watch');
    await click(a.p, 'Decline');
    await b.p.locator('.share-layer').waitFor({ state: 'detached' });
    console.log('Watch invite, URL validation, canonical playback link, decline and stop passed');
    await a.p.setViewportSize({ width: 1280, height: 768 });
    for (const [sender, recipient] of [
      [a.p, b.p],
      [b.p, a.p],
    ]) {
      await click(sender, trigger);
      await click(sender, 'Share screen');
      await recipient.locator('.share-invite').waitFor();
      assert.ok(await sender.evaluate(() => window.pc.getSenders().every((s) => s.track?.kind !== 'video')));
      await click(recipient, 'Join');
      await recipient.waitForFunction(
        () => document.querySelector('video[aria-label="Shared screen"]')?.videoWidth > 0,
      );
      assert.ok(
        await sender.evaluate(() => window.pc.getSenders().filter((s) => s.track?.kind === 'audio').length === 2),
      );
      if (process.env.SCREENSHOTS)
        await recipient.screenshot({ path: sender === a.p ? '../sharePhone242.png' : '../sharePC242.png' });
      if (sender === a.p) await click(recipient, 'Stop sharing');
      else
        await sender.evaluate(() => {
          const track = window.capture.getVideoTracks()[0];
          track.stop();
          track.dispatchEvent(new Event('ended'));
        });
      await sender.waitForFunction(() => window.capture.getTracks().every((t) => t.readyState === 'ended'));
      await recipient.locator('.share-layer').waitFor({ state: 'detached' });
      assert.ok(await sender.evaluate(() => window.pc.connectionState === 'connected'));
    }
    console.log('Screen and tab audio tracks, remote video and browser stop passed in both directions');
    await click(a.p, trigger);
    await click(a.p, 'Share screen');
    await click(b.p, 'Join');
    await a.p.locator('.share-actions button').last().click();
    await a.p.waitForFunction(() => window.capture.getTracks().every((t) => t.readyState === 'ended'));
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
