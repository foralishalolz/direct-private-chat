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
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, permissions: ['microphone', 'camera'] });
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
      window.SpeechRecognition = class {
        start() {
          window.speech = this;
        }
        abort() {
          window.speech = null;
        }
        say(transcript, isFinal) {
          this.onresult({ resultIndex: 0, results: [{ isFinal, 0: { transcript } }] });
        }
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
    let lostRing = 0;
    await a.p.route('**/api/sync', (route) => {
      if (
        route.request().method() === 'POST' &&
        route.request().postDataJSON()?.signal?.type === 'ring' &&
        !lostRing++
      ) {
        return route.abort('failed');
      }
      return route.continue();
    });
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
    const shot = async (name) => {
      if (process.env.SCREENSHOTS) await a.p.screenshot({ path: '../orchid' + name + '.png' });
    };
    await a.p.locator('.caption-pill').waitFor();
    assert.equal(lostRing, 2);
    await shot('Call');
    const before = await a.p.evaluate(() => {
      const sdp = window.pc.localDescription.sdp;
      Object.defineProperty(window.pc, 'connectionState', { configurable: true, value: 'disconnected' });
      window.pc.dispatchEvent(new Event('connectionstatechange'));
      return sdp;
    });
    await a.p.waitForFunction(
      (old) => window.pc.localDescription?.sdp !== old && window.pc.signalingState === 'stable',
      before,
    );
    await a.p.evaluate(() => {
      delete window.pc.connectionState;
      window.pc.dispatchEvent(new Event('connectionstatechange'));
    });
    await a.p.locator('.caption-pill').waitFor();
    console.log('Dropped ring and simulated disconnect with ICE restart recovered');
    await a.p.evaluate(() => {
      navigator.mediaDevices.selectAudioOutput = async () => ({
        deviceId: 'test-speaker',
        label: 'Test loudspeaker',
        kind: 'audiooutput',
      });
      HTMLMediaElement.prototype.setSinkId = async function (id) {
        window.routeId = id;
      };
    });
    await click(a.p, 'Speaker');
    await click(a.p, 'Choose speaker');
    await a.p.waitForFunction(() => window.routeId === 'test-speaker');
    await click(a.p, 'Speaker');
    await click(a.p, 'Device audio');
    await a.p.waitForFunction(() => window.routeId === '');
    await click(a.p, 'Speaker');
    await a.p.getByLabel('Call volume').fill('0.6');
    await a.p.waitForFunction(() => document.querySelector('audio[data-call]').volume === 0.6);
    await a.p.locator('.voice-sheet .sheet-x').click();
    await click(a.p, 'Friends');
    await a.p.locator('.people-sheet .sheet-x').click();
    await click(a.p, 'More');
    await click(a.p, 'Hold');
    await a.p.waitForFunction(
      () => !window.pc.getSenders()[0].track.enabled && document.querySelector('audio[data-call]').muted,
    );
    await click(a.p, 'Resume call');
    await click(a.p, 'Live captions');
    await click(a.p, 'Invite to captions');
    await b.p.getByText('Join captions', { exact: true }).waitFor();
    assert(!(await a.p.evaluate(() => window.speech)));
    await click(b.p, 'Join captions');
    await a.p.waitForFunction(() => window.speech != null);
    await a.p.evaluate(() => window.speech.say('On my', false));
    await b.p.locator('.transcript-lines .partial').waitFor();
    await a.p.evaluate(() => window.speech.say('On my way home', true));
    await b.p.locator('.transcript-lines p').filter({ hasText: 'On my way home' }).waitFor();
    assert.equal(await b.p.locator('.transcript-lines p').count(), 1);
    await b.p.getByLabel('Type a caption').fill('See you soon!');
    await click(b.p, 'Send caption');
    await a.p.locator('.transcript-lines p').filter({ hasText: 'See you soon!' }).waitFor();
    await shot('Captions');
    for (const [width, height] of [
      [320, 568],
      [768, 1024],
      [844, 390],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height });
      await a.p.waitForTimeout(200);
      assert(
        await a.p.evaluate(() =>
          ['.voice-controls', '.call-transcript'].every((selector) => {
            const box = document.querySelector(selector).getBoundingClientRect();
            return box.x >= 0 && box.y >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
          }),
        ),
      );
      await shot('Transcript' + width);
    }
    await a.p.setViewportSize({ width: 390, height: 844 });
    await click(a.p, 'Mute');
    await a.p.waitForFunction(() => !window.speech);
    await click(a.p, 'Mute');
    await a.p.waitForFunction(() => !!window.speech);
    await click(b.p, 'Close captions');
    await a.p.locator('.call-transcript').waitFor({ state: 'detached' });
    await a.p.waitForFunction(() => !window.speech);
    console.log('Passed volume, hold, friends, caption consent, live updates, manual captions and mute');
    await click(a.p, 'Video');
    await click(b.p, 'Join with camera');
    for (const { p } of users)
      await p.waitForFunction(() => document.querySelector('[aria-label="Call video"]')?.readyState >= 2);
    await shot('Video');
    await click(b.p, 'Stop video');
    for (const { p } of users)
      await p.waitForFunction(() => !window.pc.getSenders().some((s) => s.track?.kind === 'video'));
    console.log('Passed two-way webcam and stop video');
    await a.p.setViewportSize({ width: 780, height: 360 });
    await shot('Landscape');
    await a.p.setViewportSize({ width: 1250, height: 800 });
    await shot('Desktop');
    await a.p.setViewportSize({ width: 390, height: 844 });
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
    const clip = Buffer.from(
      'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAaaEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggaE7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAp3AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WI9JnasgyPJFqcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QD+UCq4JCwgaC6gXiagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WI9JnasgyPJFpnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAzLjAwMDAwMDAwMAAfQ7Z1RNvngQCj3oEAAIAwBwCdASqgAHgAAEcIhYWIhYSIAgICdaoD+AP6AgbD7wUQnFLSoTilpUJxS0qE4paVCcUtKhOKWlQnFLSoTilpUJsA/v7A6//xID6sdf/Ehf/pb3WTof/0pACjmIEAQwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQCFABECAAEQEAAYABhYL/QACICBDLAAo5iBAMgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEBCwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQFNABECAAEQEAAYABhYL/QACICBDLAAo5iBAZAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEB0wARAgABEBAUYABhYL/QACICBDLAAKOYgQIVABECAAEQEAAYABhYL/QACICBDLAAo5iBAlgAEQIAARAQABgAGFgv9AAIgIEMsACjmIECmwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQLdABECAAEQEAAYABhYL/QACICBDLAAo5iBAyAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEDYwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQOlABECAAEQEAAYABhYL/QACICBDLAAo5iBA+gAEQIAARAQABgAGFgv9AAIgIEMsACjmIEEKwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQRtABECAAEQEAAYABhYL/QACICBDLAAo5iBBLAAEQIAARAQFGAAYWC/0AAiAgQywACjmIEE8wARAgABEBAAGAAYWC/0AAiAgQywAKOYgQU1ABECAAEQEAAYABhYL/QACICBDLAAo5iBBXgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEFuwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQX9ABECAAEQEAAYABhYL/QACICBDLAAo5iBBkAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEGgwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQbFABECAAEQEAAYABhYL/QACICBDLAAo5iBBwgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEHSwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQeNABECAAEQEBRgAGFgv9AAIgIEMsAAo5iBB9AAEQIAARAQABgAGFgv9AAIgIEMsACjmIEIEwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQhVABECAAEQEAAYABhYL/QACICBDLAAo5iBCJgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEI2wARAgABEBAAGAAYWC/0AAiAgQywAKOYgQkdABECAAEQEAAYABhYL/QACICBDLAAo5iBCWAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEJowARAgABEBAAGAAYWC/0AAiAgQywAKOYgQnlABECAAEQEAAYABhYL/QACICBDLAAo5iBCigAEQIAARAQABgAGFgv9AAIgIEMsACjmIEKawARAgABEBAUYABhYL/QACICBDLAAKOYgQqtABECAAEQEAAYABhYL/QACICBDLAAo5iBCvAAEQIAARAQABgAGFgv9AAIgIEMsACjmIELMwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQt1ABECAAEQEAAYABhYL/QACICBDLAAHFO7a5G7j7OBALeK94EB8YIBo/CBAw==',
      'base64',
    );
    for (const { p } of users)
      await p.route('https://media.example.com/watch.webm', (route) => {
        const range = route
          .request()
          .headers()
          .range?.match(/^bytes=(\d+)-(\d*)$/);
        if (!range)
          return route.fulfill({ body: clip, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes' } });
        const start = Number(range[1]),
          end = Math.min(range[2] ? Number(range[2]) : clip.length - 1, clip.length - 1);
        return route.fulfill({
          status: 206,
          body: clip.subarray(start, end + 1),
          contentType: 'video/webm',
          headers: { 'accept-ranges': 'bytes', 'content-range': 'bytes ' + start + '-' + end + '/' + clip.length },
        });
      });
    await click(a.p, trigger);
    await a.p.getByLabel('Video link', { exact: true }).fill('https://media.example.com/watch.webm');
    await click(a.p, 'Invite to watch');
    await click(b.p, 'Join');
    await a.p.locator('.shared-stage video').waitFor();
    await b.p.locator('.shared-stage video').waitFor();
    await a.p.waitForFunction(() => document.querySelector('.shared-stage video')?.readyState >= 2);
    console.log('Host direct video metadata loaded');
    await b.p.waitForFunction(() => document.querySelector('.shared-stage video')?.readyState >= 2);
    console.log('Guest direct video metadata loaded');
    await a.p.evaluate(async () => {
      const v = document.querySelector('.shared-stage video');
      v.pause();
      v.currentTime = 1.2;
    });
    await a.p.waitForFunction(() => Math.abs(document.querySelector('.shared-stage video').currentTime - 1.2) < 0.25);
    console.log('Host sought to 1.2s');
    await b.p.waitForFunction(() => {
      const v = document.querySelector('.shared-stage video');
      return v.paused && Math.abs(v.currentTime - 1.2) < 0.25;
    });
    console.log('Guest seek synchronized');
    await a.p.evaluate(() => document.querySelector('.shared-stage video').play());
    await b.p.waitForFunction(
      () =>
        !document.querySelector('.shared-stage video').paused ||
        Array.from(document.querySelectorAll('.shared-stage button')).some((b) => b.textContent === 'Enable playback'),
    );
    if (await b.p.getByRole('button', { name: 'Enable playback', exact: true }).isVisible())
      await click(b.p, 'Enable playback');
    await b.p.waitForFunction(() => !document.querySelector('.shared-stage video').paused);
    await a.p.evaluate(() => document.querySelector('.shared-stage video').pause());
    await b.p.waitForFunction(() => document.querySelector('.shared-stage video').paused);
    await click(a.p, 'Stop sharing');
    await b.p.locator('.share-layer').waitFor({ state: 'detached' });
    console.log('Direct video link play, pause and seek synchronized');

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
          video: (() => {
            const v = document.querySelector('.shared-stage video');
            return (
              v && {
                src: v.currentSrc,
                ready: v.readyState,
                duration: v.duration,
                ranges: Array.from({ length: v.seekable.length }, (_, i) => [v.seekable.start(i), v.seekable.end(i)]),
                error: v.error?.message,
                t: v.currentTime,
                paused: v.paused,
              }
            );
          })(),
        })),
      );
    process.exitCode = 1;
  } finally {
    for (let { post } of users) await post({ op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await browser.close();
  }
})();
