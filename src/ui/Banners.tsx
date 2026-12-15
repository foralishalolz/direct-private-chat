import { track } from './range';
import { useState, useEffect, useRef } from 'react';
import {
  Check,
  ChevronRight,
  ChevronUp,
  CirclePlus,
  Globe,
  Image as ImageIcon,
  Heart,
  Music2,
  AtSign,
  TextCursorInput,
  Pencil,
  X,
  LockKeyhole,
  Users,
  EyeOff,
  Link2,
  Upload,
} from 'lucide-react';
import { bannerModes, uid, type Person, type ProfileBanner, type BannerMode } from '@/lib/model';
import { useApp } from './store';
import { Sheet } from './UI';
import { RichEmoji } from './GlassEmoji';
import { paintBanner, bannerUrl, saveBannerMedia, audioSample } from './banner-media';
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
      <p className="setting-caption">Choose who sees your photos, songs, social profiles and prompts in Banners.</p>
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
function CardContent({ card, owner }: { card: ProfileBanner; owner: string }) {
  const Icon = kinds[card.kind][1];
  if (card.kind === 'image' && card.asset)
    return <img className="profile-cover" loading="lazy" src={bannerUrl(owner, card.asset)} alt={card.title} />;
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
    <div className={'card-content ' + card.kind}>
      {card.url ? (
        <a href={card.url} target="_blank" rel="noreferrer noopener">
          {content}
        </a>
      ) : (
        <div>{content}</div>
      )}
      {card.kind === 'music' && card.asset && <audio controls preload="none" src={bannerUrl(owner, card.asset)} />}
    </div>
  );
}
export function BannerList({ person }: { person: Person }) {
  const cards = person.profileBanners;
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
    [start, seek] = useState(0);
  const [zoom, scale] = useState(1),
    [x, pan] = useState(50),
    [y, tilt] = useState(50);
  const file = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    player = useRef<HTMLAudioElement>(null);
  const [busy, wait] = useState(false),
    [issue, fail] = useState('');
  useEffect(() => () => image?.close(), [image]);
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
        show(await createImageBitmap(f));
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
      const card: ProfileBanner = { id: item.id, title: title.trim(), kind };
      if (kind === 'image') {
        if (!image && !item.asset) throw Error('Choose an image.');
        card.title = card.title || 'Profile banner';
        card.asset = image
          ? await saveBannerMedia(
              await new Promise<Blob>((res, rej) =>
                canvas.current!.toBlob(
                  (blob) => (blob ? res(blob) : rej(Error('Image unavailable.'))),
                  'image/jpeg',
                  0.93,
                ),
              ),
            )
          : item.asset;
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
          if (audio) card.asset = await saveBannerMedia(await audioSample(audio, start));
          else if (!value) card.asset = item.asset;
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
                  <canvas className="profile-cover" ref={canvas} />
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
            <small>Wide crop · 1200 × 400 pixels. Your original stays on this device.</small>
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
                    if (e.currentTarget.currentTime < start || e.currentTarget.currentTime >= start + 30)
                      e.currentTarget.currentTime = start;
                  }}
                  onTimeUpdate={(e) => {
                    if (e.currentTarget.currentTime >= start + 30) e.currentTarget.pause();
                  }}
                />
                {audio.duration > 30 && (
                  <label>
                    Start at {start}s
                    <input
                      type="range"
                      style={track(start, 0, Math.floor(audio.duration - 30))}
                      min={0}
                      max={Math.floor(audio.duration - 30)}
                      value={start}
                      onChange={(e) => {
                        seek(+e.target.value);
                        if (player.current) player.current.currentTime = +e.target.value;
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
                  }}
                >
                  Use a link instead
                </button>
              </>
            ) : (
              <>
                {item.asset && !url && <CardContent card={item} owner={user.id} />}
                {field('Music link', url, link, 512, 'https://…')}
              </>
            )}
            <small>Share a song link or a clip of up to 30 seconds from audio you can share.</small>
            {field('Song title', title, set)}
            {field('Artist', subtitle, sub, 140)}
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
        {issue && (
          <p className="danger" role="alert">
            {issue}
          </p>
        )}
        <button className="silk-primary" disabled={busy}>
          {busy ? 'Please wait…' : 'Save banner'}
        </button>
      </form>
    </Sheet>
  );
}
export function Banners({ back, close }: Page) {
  const { user, auth, toast } = useApp();
  const [legacy] = useState(() => uid());
  const cards =
    user.profileBanners ??
    (user.details?.banner
      ? [{ id: legacy, kind: 'prompt' as const, title: 'About me', subtitle: user.details.banner }]
      : []);
  const [edit, set] = useState<ProfileBanner>(),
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
      set(undefined);
      toast('Banners updated');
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
        back={() => set(undefined)}
        close={close}
      />
    );
  return (
    <Sheet title="Banners" large className="glass-page" back={back} close={close}>
      <button className="banner-setting" onClick={() => policy(true)}>
        <LockKeyhole size={18} />
        Who can see banners<span>{bannerLabels[user.bannerMode || 'account']}</span>
        <ChevronRight size={16} />
      </button>
      <h4>On your profile</h4>
      {!cards.length && <p className="setting-caption">Add a song, a cover photo or something you’re into.</p>}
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
      <p className="setting-caption">
        <Link2 size={14} /> Social banners can link to Instagram, TikTok, YouTube or another profile.
      </p>
    </Sheet>
  );
}
