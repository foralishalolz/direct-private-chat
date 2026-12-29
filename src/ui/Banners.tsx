import { Heart, X } from './symbols';
import { track } from './range';
import { useState, useEffect, useRef } from 'react';
import {
  Check,
  ChevronRight,
  ChevronUp,
  CirclePlus,
  Globe,
  Image as ImageIcon,
  Music2,
  AtSign,
  TextCursorInput,
  Pencil,
  LockKeyhole,
  Users,
  EyeOff,
  Upload,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { bannerModes, uid, type Person, type ProfileBanner, type BannerMode } from '@/lib/model';
import { useApp } from './store';
import { Sheet } from './UI';
import { RichEmoji } from './GlassEmoji';
import { paintBanner, bannerUrl, saveBannerMedia, audioSample, bannerSource } from './banner-media';
import './profile-cards.css';
type Page = { back: () => void; close: () => void };
const promptNames = [
  'Current obsession',
  'Currently playing',
  'Currently watching',
  'On repeat',
  'Currently reading',
  'Dream destination',
  'Ask me about',
  'Custom prompt',
];
const kinds = {
  music: ['Music', Music2],
  image: ['Image banner', ImageIcon],
  social: ['Social profile', AtSign],
  prompt: ['Fill in the blank', TextCursorInput],
} as const;
const socials: Record<string, string> = {
  Instagram: 'https://www.instagram.com/',
  TikTok: 'https://www.tiktok.com/@',
  YouTube: 'https://www.youtube.com/@',
  X: 'https://x.com/',
  Facebook: 'https://www.facebook.com/',
  Other: '',
};
export const bannerLabels = {
  account: 'Match account',
  everyone: 'Public',
  contacts: 'Contacts',
  partner: 'My partner',
  none: 'Only me',
};
export function BannerPrivacy({ back, close }: Page) {
  const { user, auth, desk, toast } = useApp();
  const [value, choose] = useState<BannerMode>(user.bannerMode || 'account'),
    [saving, wait] = useState(false),
    [issue, fail] = useState('');
  const descriptions = {
    account: desk.privateAccount ? 'Private account · Your friends.' : 'Public account · Everyone on BitChat.',
    everyone: 'Everyone signed in, even if your account is private.',
    contacts: 'Only your BitChat friends.',
    partner: 'Only your current Love Space partner.',
    none: 'Keep your banners hidden from others.',
  };
  return (
    <Sheet title="Profile banner privacy" className="glass-page" back={back} close={close} large>
      <div className="grouped card-policy">
        {bannerModes.map((mode, i) => {
          const I = [LockKeyhole, Globe, Users, Heart, EyeOff][i];
          return (
            <button key={mode} aria-pressed={value === mode} onClick={() => choose(mode)}>
              <I size={21} />
              <span>
                <b>{bannerLabels[mode]}</b>
                <small>{descriptions[mode]}</small>
              </span>
              {mode === value && <Check size={22} />}
            </button>
          );
        })}
      </div>
      <p className="setting-caption">
        Links added separately under Edit profile stay public. Blocked accounts can’t open your banners.
      </p>
      {!!issue && (
        <p role="alert" className="danger">
          {issue}
        </p>
      )}
      <button
        className="silk-primary"
        disabled={saving}
        onClick={async () => {
          wait(true);
          try {
            await auth({ op: 'bannerPrivacy', mode: value });
            toast('Banner privacy updated');
            back();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        Save privacy
      </button>
    </Sheet>
  );
}
const tints = ['violet', 'rose', 'ocean', 'amber', 'jade', 'neutral'] as const;
function Song({ card, owner }: { card: ProfileBanner; owner: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [duration, setDuration] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const stop = (e: Event) => {
      if ((e as CustomEvent).detail !== audio.current) audio.current?.pause();
    };
    window.addEventListener('bc:profile-song', stop);
    return () => window.removeEventListener('bc:profile-song', stop);
  }, []);
  return (
    <div className="song-banner" data-tint={card.tint || 'violet'}>
      <div className="song-banner-row">
        <button
          type="button"
          className="song-play"
          aria-label={playing ? 'Pause ' + card.title : 'Play ' + card.title}
          onClick={() => {
            const v = audio.current;
            if (!v) return;
            if (v.paused) {
              window.dispatchEvent(new CustomEvent('bc:profile-song', { detail: v }));
              if (failed) {
                fail(false);
                v.load();
              }
              void v.play().catch((e: Error) => {
                if (e.name !== 'AbortError') fail(true);
              });
            } else v.pause();
          }}
        >
          {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
        </button>
        <span>
          <b>
            <RichEmoji text={card.title} />
          </b>
          <small>{card.subtitle || 'Music'}</small>
        </span>
        <span className={'song-bars' + (playing ? ' playing' : '')} aria-hidden>
          {[1, 2, 3, 4, 5].map((v) => (
            <i key={v} style={{ animationDelay: v * -0.12 + 's' }} />
          ))}
        </span>
      </div>
      <audio
        ref={audio}
        src={bannerUrl(owner, card.asset!)}
        preload="metadata"
        onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlaying={() => {
          fail(false);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          fail(true);
        }}
      />
      <div className="song-progress">
        <input
          aria-label={'Seek ' + card.title}
          type="range"
          min={0}
          disabled={!duration || failed}
          max={duration || 1}
          step={0.1}
          value={Math.min(time, duration || 1)}
          style={track(time, 0, duration || 1)}
          onChange={(e) => {
            if (audio.current) audio.current.currentTime = +e.target.value;
            setTime(+e.target.value);
          }}
        />
        <small>
          {failed ? 'Unavailable' : duration ? Math.floor(time) + 's / ' + Math.ceil(duration) + 's' : 'Loading…'}
        </small>
      </div>
      {failed && <small className="danger">Playback failed. Tap play to retry.</small>}
      {card.url && (
        <a href={card.url} target="_blank" rel="noopener noreferrer">
          Open full song <ChevronRight size={14} />
        </a>
      )}
    </div>
  );
}
function CardContent({ card, owner }: { card: ProfileBanner; owner: string }) {
  const Icon = kinds[card.kind][1];
  if (card.kind === 'image' && card.asset)
    return (
      <figure className="image-banner">
        <img className="profile-cover" loading="lazy" src={bannerUrl(owner, card.asset)} alt={card.title} />
        {card.subtitle && (
          <figcaption>
            <RichEmoji text={card.subtitle} />
          </figcaption>
        )}
      </figure>
    );
  if (card.kind === 'music' && card.asset) return <Song card={card} owner={owner} />;
  const content = (
    <>
      <Icon size={20} />
      <span>
        <b>
          <RichEmoji text={card.title} />
        </b>
        {card.subtitle && (
          <small>
            <RichEmoji text={card.subtitle} />
          </small>
        )}
      </span>
      {card.url && <ChevronRight size={17} />}
    </>
  );
  return (
    <div className={'card-content ' + card.kind} data-tint={card.tint || 'violet'}>
      {card.url ? (
        <a href={card.url} target="_blank" rel="noreferrer noopener">
          {content}
        </a>
      ) : (
        <div>{content}</div>
      )}
    </div>
  );
}
export function BannerList({ person, omit }: { person: Person; omit?: string }) {
  const cards = person.profileBanners?.filter((v) => v.id !== omit);
  if (!cards?.length) return !cards && person.details?.banner ? <strong>{person.details.banner}</strong> : null;
  return (
    <div className="profile-cards">
      {cards.map((card) => (
        <CardContent key={card.id} card={card} owner={person.id} />
      ))}
    </div>
  );
}
function BannerForm({
  item,
  save,
  back,
  close,
}: Page & { item: ProfileBanner; save: (v: ProfileBanner) => Promise<void> }) {
  const { user } = useApp();
  const { kind } = item;
  const [title, set] = useState(item.title),
    [subtitle, sub] = useState(item.subtitle || ''),
    [url, link] = useState(item.url || '');
  const [platform, network] = useState(item.title in socials ? item.title : item.title ? 'Other' : 'Instagram');
  const [prompt, ask] = useState(promptNames.includes(title) ? title : title ? 'Custom prompt' : promptNames[0]);
  const [image, show] = useState<ImageBitmap>(),
    [audio, sound] = useState<AudioBuffer>(),
    [preview, play] = useState(''),
    [start, seek] = useState(0),
    [length, clipLength] = useState(30),
    [keepAsset, keepClip] = useState(!!item.asset);
  const [zoom, scale] = useState(item.crop?.zoom || 1),
    [x, pan] = useState(item.crop?.x ?? 50),
    [y, tilt] = useState(item.crop?.y ?? 50);
  const [tint, setTint] = useState<NonNullable<ProfileBanner['tint']>>(item.tint || 'violet');
  const replaced = useRef(false);
  const drag = useRef({ x: 0, y: 0 });
  const originalId = item.asset;
  const file = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    player = useRef<HTMLAudioElement>(null);
  const [busy, wait] = useState(false),
    [issue, fail] = useState('');
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    if (kind !== 'image' || !originalId) return;
    let active = true;
    void fetch(bannerUrl(user.id, originalId) + '&edit=1', {
      cache: 'no-store',
    })
      .then((r) => {
        if (!r.ok) throw Error('Original unavailable');
        return r.blob();
      })
      .then(createImageBitmap)
      .then((bitmap) => {
        if (active && !replaced.current) show(bitmap);
        else bitmap.close();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [kind, originalId, user.id]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    if (canvas.current && image) paintBanner(canvas.current, image, zoom, x, y);
  }, [image, zoom, x, y]);
  async function pick(f?: File) {
    if (!f) return;
    wait(true);
    fail('');
    try {
      if (f.size > 40 * 1024 * 1024) throw Error('Choose a file smaller than 40 MB.');
      if (kind === 'image') {
        const bitmap = await createImageBitmap(f);
        replaced.current = true;
        show(bitmap);
        scale(1);
        pan(50);
        tilt(50);
      } else {
        const ctx = new AudioContext();
        try {
          const buffer = await ctx.decodeAudioData(await f.arrayBuffer());
          sound(buffer);
          play(URL.createObjectURL(f));
          seek(0);
          clipLength(Math.min(30, buffer.duration));
          if (!title) set(f.name.replace(/\.[^.]+$/, '').slice(0, 90));
          link('');
        } finally {
          void ctx.close();
        }
      }
    } catch {
      fail('Could not open that file. Choose a supported file under 40 MB.');
    } finally {
      wait(false);
    }
  }
  async function submit() {
    if (busy) return;
    wait(true);
    fail('');
    try {
      const card: ProfileBanner = {
        id: item.id,
        title: title.trim(),
        kind,
        tint,
      };
      if (kind === 'image') {
        if (!image && !item.asset) throw Error('Choose an image.');
        card.title = card.title || 'Profile banner';
        card.asset = image && replaced.current ? await saveBannerMedia(await bannerSource(image), true) : item.asset;
        if (image || item.crop) card.crop = { zoom, x, y };
        if (subtitle.trim()) card.subtitle = subtitle.trim();
      } else if (kind === 'prompt') {
        card.title = prompt === 'Custom prompt' ? card.title : prompt;
        card.subtitle = subtitle.trim();
        if (!card.subtitle) throw Error('Fill in your answer.');
      } else {
        let value = url.trim();
        if (kind === 'social') {
          if (platform !== 'Other') card.title = platform;
          if (value && !/^https?:\/\//i.test(value) && socials[platform]) {
            value = socials[platform] + encodeURIComponent(value.replace(/^@/, ''));
          }
          if (!value) throw Error('Enter your username or profile link.');
        } else {
          if (!card.title) throw Error('Enter the name of the song.');
          if (audio) card.asset = await saveBannerMedia(await audioSample(audio, start, length));
          else if (keepAsset) card.asset = item.asset;
          if (!value && !card.asset) throw Error('Upload a track or paste a music link.');
        }
        if (value) {
          let target: URL;
          try {
            target = new URL(value);
          } catch {
            throw Error('Enter a full link starting with https://.');
          }
          if (!['http:', 'https:'].includes(target.protocol) || target.password || target.username)
            throw Error('Enter a web link without login details.');
          card.url = target.href;
        }
        card.subtitle = subtitle.trim() || (kind === 'social' ? new URL(card.url!).hostname : undefined);
      }
      if (!card.title) throw Error('Enter a title.');
      await save(card);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const field = (label: string, v: string, change: (s: string) => void, max = 90, ph = '') => (
    <label className="glass-field">
      {label}
      <input placeholder={ph} value={v} autoComplete="off" maxLength={max} onChange={(e) => change(e.target.value)} />
    </label>
  );
  return (
    <Sheet large title={kinds[kind][0]} className="glass-page" back={back} close={close}>
      <form
        className="card-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {(kind === 'music' || kind === 'image') && (
          <>
            <input
              hidden
              aria-label={kind === 'music' ? 'Upload music' : 'Upload banner image'}
              ref={file}
              type="file"
              accept={kind === 'music' ? 'audio/*' : 'image/*'}
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {kind === 'image' && (
              <>
                {image ? (
                  <canvas
                    className="profile-cover"
                    ref={canvas}
                    onPointerDown={(e) => {
                      drag.current = { x: e.clientX, y: e.clientY };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                      const dx = e.clientX - drag.current.x,
                        dy = e.clientY - drag.current.y;
                      const bounds = e.currentTarget.getBoundingClientRect();
                      pan((v) => Math.max(0, Math.min(100, v - (dx * 100) / Math.max(1, bounds.width))));
                      tilt((v) => Math.max(0, Math.min(100, v - (dy * 100) / Math.max(1, bounds.height))));
                      drag.current = { x: e.clientX, y: e.clientY };
                    }}
                    onPointerUp={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId))
                        e.currentTarget.releasePointerCapture(e.pointerId);
                    }}
                  />
                ) : item.asset ? (
                  <CardContent card={item} owner={user.id} />
                ) : (
                  <div className="cover-empty">
                    <ImageIcon />
                    1200 × 400
                  </div>
                )}
                {image && (
                  <div className="cover-adjust">
                    <button
                      className="crop-reset"
                      type="button"
                      onClick={() => {
                        scale(1);
                        pan(50);
                        tilt(50);
                      }}
                    >
                      <RotateCcw size={15} /> Reset framing
                    </button>
                    {(
                      [
                        ['Zoom', zoom, scale, 1, 3, 0.01],
                        ['Horizontal position', x, pan, 0, 100, 1],
                        ['Vertical position', y, tilt, 0, 100, 1],
                      ] as const
                    ).map(([label, value, update, min, max, step]) => (
                      <label key={label}>
                        {label}
                        <input
                          type="range"
                          style={track(value, min, max)}
                          value={value}
                          min={min}
                          max={max}
                          step={step}
                          onChange={(e) => update(+e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
            <button type="button" className="card-pick" disabled={busy} onClick={() => file.current?.click()}>
              <Upload size={18} />
              {kind === 'music' ? 'Choose audio' : 'Choose image'}
            </button>
          </>
        )}
        {kind === 'image' && (
          <>
            {field('Image description', title, set)}
            {field('Caption', subtitle, sub, 140, 'Optional')}
            <small>
              Drag to reposition, or adjust using the sliders. Only you can open the stored original. Older banners can
              be reframed within their saved crop.
            </small>
          </>
        )}
        {kind === 'music' && (
          <>
            {audio ? (
              <>
                <audio
                  ref={player}
                  src={preview}
                  controls
                  onPlay={(e) => {
                    if (e.currentTarget.currentTime < start || e.currentTarget.currentTime >= start + length)
                      e.currentTarget.currentTime = start;
                  }}
                  onTimeUpdate={(e) => {
                    if (e.currentTarget.currentTime >= start + length) e.currentTarget.pause();
                  }}
                />
                {audio.duration > length && (
                  <label>
                    Start at {start}s
                    <input
                      type="range"
                      style={track(start, 0, Math.max(0, Math.floor(audio.duration - length)))}
                      min={0}
                      max={Math.max(0, Math.floor(audio.duration - length))}
                      value={start}
                      onChange={(e) => {
                        seek(+e.target.value);
                        if (player.current) player.current.currentTime = +e.target.value;
                      }}
                    />
                  </label>
                )}
                {audio.duration > 1 && (
                  <label>
                    Clip length: {Math.round(length)}s
                    <input
                      aria-label="Clip length"
                      type="range"
                      min={1}
                      max={Math.min(30, audio.duration)}
                      step={0.1}
                      value={length}
                      style={track(length, 1, Math.min(30, audio.duration))}
                      onChange={(e) => {
                        const next = +e.target.value;
                        clipLength(next);
                        seek((v) => Math.min(v, Math.max(0, audio.duration - next)));
                      }}
                    />
                  </label>
                )}
                <button
                  className="blue"
                  type="button"
                  onClick={() => {
                    sound(undefined);
                    play('');
                    keepClip(false);
                  }}
                >
                  Use a link instead
                </button>
              </>
            ) : (
              <>
                {item.asset && keepAsset && (
                  <>
                    <CardContent card={item} owner={user.id} />
                    <button
                      type="button"
                      className="card-pick"
                      onClick={async () => {
                        wait(true);
                        fail('');
                        try {
                          const res = await fetch(bannerUrl(user.id, item.asset!), { cache: 'no-store' });
                          if (!res.ok) throw Error('Clip unavailable');
                          const blob = await res.blob(),
                            ctx = new AudioContext();
                          try {
                            const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
                            sound(buffer);
                            play(URL.createObjectURL(blob));
                            seek(0);
                            clipLength(Math.min(30, buffer.duration));
                          } finally {
                            void ctx.close();
                          }
                        } catch {
                          fail('Could not open the saved clip.');
                        } finally {
                          wait(false);
                        }
                      }}
                    >
                      Trim saved clip
                    </button>
                    <button type="button" className="blue" onClick={() => keepClip(false)}>
                      Remove audio clip
                    </button>
                  </>
                )}
                {field('Music link', url, link, 512, 'https://…')}
              </>
            )}
            <small>Audio clips · Up to 30 seconds</small>
            {field('Song title', title, set)}
            {field('Artist', subtitle, sub, 140)}
            {!!audio && field('Full song link (optional)', url, link, 512, 'https://…')}
          </>
        )}
        {kind === 'social' && (
          <>
            <label className="glass-field">
              Platform
              <select
                value={platform}
                onChange={(e) => {
                  network(e.target.value);
                  link('');
                  set('');
                  sub('');
                }}
              >
                {Object.keys(socials).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {platform === 'Other' && field('Platform name', title, set)}
            {field(
              platform === 'Other' ? 'Profile link' : 'Username or link',
              url,
              link,
              512,
              platform === 'Other' ? 'https://…' : '@username',
            )}
            {field('Display text', subtitle, sub, 140, 'Optional')}
          </>
        )}
        {kind === 'prompt' && (
          <>
            <div className="prompt-picks">
              {promptNames.map((name) => (
                <button key={name} type="button" aria-pressed={prompt === name} onClick={() => ask(name)}>
                  {name}
                </button>
              ))}
            </div>
            {prompt === 'Custom prompt' && field('Prompt', title, set)}
            {field('Your answer', subtitle, sub, 140)}
          </>
        )}
        <div className="banner-tint-palette">
          <b>{kind === 'music' ? 'Player color' : 'Banner color'}</b>
          <div>
            {tints.map((v) => (
              <button
                type="button"
                key={v}
                aria-label={(kind === 'music' ? 'Player color ' : 'Banner color ') + v}
                aria-pressed={tint === v}
                data-tint={v}
                onClick={() => setTint(v)}
              >
                {tint === v && <Check size={18} />}
              </button>
            ))}
          </div>
        </div>
        {issue && (
          <p className="danger" role="alert">
            {issue}
          </p>
        )}
        <button className="silk-primary" disabled={busy}>
          {busy ? 'Please wait…' : kind === 'music' ? 'Save music' : 'Save banner'}
        </button>
      </form>
    </Sheet>
  );
}
export function Banners({ back, close, music = false }: Page & { music?: boolean }) {
  const { user, auth, toast } = useApp();
  const [legacy] = useState(() => uid());
  const cards =
    user.profileBanners ??
    (user.details?.banner
      ? [
          {
            id: legacy,
            kind: 'prompt' as const,
            title: 'About me',
            subtitle: user.details.banner,
          },
        ]
      : []);
  const [edit, set] = useState<ProfileBanner | undefined>(() =>
      music
        ? cards.find((c) => c.kind === 'music') || {
            kind: 'music',
            title: '',
            id: uid(),
          }
        : undefined,
    ),
    [privacy, policy] = useState(false),
    [busy, wait] = useState(false),
    [issue, fail] = useState(''),
    [remove, confirm] = useState('');
  async function update(next: ProfileBanner[]) {
    if (busy) return;
    wait(true);
    fail('');
    try {
      await auth({ op: 'profileBanners', cards: next });
      confirm('');
      if (music) back();
      else set(undefined);
      toast(music ? 'Music updated' : 'Banners updated');
    } catch (e) {
      if (edit) throw e;
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (privacy) return <BannerPrivacy back={() => policy(false)} close={close} />;
  if (edit)
    return (
      <BannerForm
        item={edit}
        save={(card) =>
          update(
            cards.some((c) => c.id === card.id) ? cards.map((c) => (c.id === card.id ? card : c)) : [...cards, card],
          )
        }
        back={() => (music ? back() : set(undefined))}
        close={close}
      />
    );
  return (
    <Sheet title="Banners" large className="glass-page" back={back} close={close}>
      <button className="banner-setting" onClick={() => policy(true)}>
        <LockKeyhole size={18} />
        Who can see banners
        <span>{bannerLabels[user.bannerMode || 'account']}</span>
        <ChevronRight size={16} />
      </button>
      <h4>On your profile</h4>
      {cards.map((card, i) => (
        <div key={card.id} className="card-edit">
          <CardContent card={card} owner={user.id} />
          <div>
            {remove === card.id ? (
              <>
                <button disabled={busy} onClick={() => confirm('')}>
                  Cancel
                </button>
                <button
                  disabled={busy}
                  className="danger"
                  onClick={() => void update(cards.filter((c) => c.id !== card.id))}
                >
                  Remove
                </button>
              </>
            ) : (
              <>
                {i > 0 && (
                  <button
                    disabled={busy}
                    aria-label={'Move up ' + card.title}
                    onClick={() => {
                      const next = cards.slice();
                      next.splice(i, 1);
                      next.splice(i - 1, 0, card);
                      void update(next);
                    }}
                  >
                    <ChevronUp size={17} />
                  </button>
                )}
                <button aria-label={'Edit ' + card.title} disabled={busy} onClick={() => set(card)}>
                  <Pencil size={16} />
                </button>
                <button aria-label={'Remove ' + card.title} disabled={busy} onClick={() => confirm(card.id)}>
                  <X size={17} />
                </button>
              </>
            )}
          </div>
        </div>
      ))}
      {issue && (
        <p role="alert" className="danger">
          {issue}
        </p>
      )}
      <h4>{cards.length >= 8 ? 'Eight banners added' : 'Add banners'}</h4>
      {cards.length < 8 && (
        <div className="grouped card-add">
          {(Object.keys(kinds) as ProfileBanner['kind'][]).map((kind) => {
            const [label, Icon] = kinds[kind];
            return (
              <button key={kind} disabled={busy} onClick={() => set({ kind, title: '', id: uid() })}>
                <CirclePlus size={20} />
                <Icon size={21} />
                {label}
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
