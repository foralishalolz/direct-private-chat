// Preload the two short recorded effects on a user gesture. The OS handles background alerts.
type Clip = 'drop' | 'ring';
let context: AudioContext | undefined;
const clips = new Map<Clip, Promise<AudioBuffer>>();

function load(ctx: AudioContext, name: Clip) {
  let clip = clips.get(name);
  if (!clip) {
    clip = fetch('/media/' + name + '.mp3.b64?v=261', { cache: 'force-cache' }).then(async (response) => {
      if (!response.ok) throw Error('Sound unavailable');
      const bytes = Uint8Array.from(atob(await response.text()), (c) => c.charCodeAt(0));
      return ctx.decodeAudioData(bytes.buffer);
    });
    clips.set(name, clip);
    void clip.catch(() => clips.delete(name));
  }
  return clip;
}
export function wakeAlerts() {
  try {
    context ??= new AudioContext();
    if (context.state !== 'running') void context.resume().catch(() => {});
    load(context, 'drop');
    load(context, 'ring');
  } catch {
    /* Audio is optional. */
  }
}
export function playAlert(name: Clip, volume = 0.65) {
  let cancelled = false,
    source: AudioBufferSourceNode | undefined;
  const ctx = context;
  if (ctx && !document.hidden) {
    void load(ctx, name)
      .then((buffer) => {
        if (cancelled || document.hidden || ctx.state !== 'running') return;
        source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = volume;
        source.connect(gain).connect(ctx.destination);
        source.start();
      })
      .catch(() => {});
  }
  return () => {
    cancelled = true;
    source?.stop();
  };
}
