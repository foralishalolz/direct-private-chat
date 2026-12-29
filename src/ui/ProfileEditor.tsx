import { Camera, Plus, Smile, X } from './symbols';
import { Banners, BannerList } from './Banners';
import { useState } from 'react';
import { Check, Music2, ChevronRight, Link2, AtSign, Flag, Trash2 } from 'lucide-react';
import { hasPhoto, type Person } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Sheet } from './UI';
import { PhotoGrid } from './Photos';
import { upload } from './api';

const fields = {
  name: ['Name', 40, 'This is how people see you in chats and search.'],
  username: ['Username', 24, ''],
  pronouns: ['Pronouns', 35, ''],
  bio: ['Bio', 140, ''],
  music: ['Music', 0, ''],
  banner: ['Banner', 70, ''],
  links: ['Links', 280, ''],
  picture: ['Profile photo', 0, ''],
  avatar: ['Create avatar', 0, ''],
} as const;
type Field = keyof typeof fields;
const colors = [
  ['#eb97fb', '#66119c'],
  ['#fd8aa8', '#ac1861'],
  ['#ecb494', '#944728'],
  ['#85ddcb', '#14605b'],
  ['#89869e', '#2a253d'],
  ['#cb98ff', '#321459'],
];
export function ProfileExtras({
  person,
  hideCover,
  hidePronouns = false,
}: {
  person: Person;
  hideCover?: string;
  hidePronouns?: boolean;
}) {
  const d = person.details;
  if (!d) return <BannerList person={person} omit={hideCover} />;
  return (
    <div className="profile-extras">
      {!hidePronouns && d.pronouns && <small>{d.pronouns}</small>}
      <BannerList person={person} omit={hideCover} />
      {d.links.map((link) => (
        <a key={link} href={link} target="_blank" rel="noreferrer noopener">
          <Link2 size={16} />
          <span>{link.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
        </a>
      ))}
    </div>
  );
}
export type ProfileShortcut = 'name' | 'username' | 'bio' | 'picture';
export function ProfileEditor({ close, initial }: { close: () => void; initial?: ProfileShortcut }) {
  const { user, auth, toast } = useApp();
  const [field, set] = useState<Field | undefined>(initial),
    [content, change] = useState(initial && initial !== 'picture' ? user[initial] || '' : ''),
    [links, update] = useState<string[]>([]),
    [issue, fail] = useState(''),
    [busy, wait] = useState(false),
    [color, tint] = useState(0);
  const d = user.details || { pronouns: '', links: [], banner: '' };
  const values = {
    name: user.name,
    username: user.username,
    pronouns: d.pronouns,
    bio: user.bio,
    music: '',
    banner: d.banner,
    links: d.links.length ? String(d.links.length) : 'Add link',
    picture: '',
    avatar: '',
  };
  function edit(k?: Field) {
    if (busy) return;
    fail('');
    set(k);
    change(k ? values[k] : '');
    update(d.links.length ? d.links : ['']);
  }
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((v) => Array.from(v)[0])
    .join('')
    .toUpperCase();
  async function monogram() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d')!,
      gradient = ctx.createLinearGradient(64, 0, 448, 512);
    colors[color].forEach((c, i) => gradient.addColorStop(i, c));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);
    ctx.font = 'bold 199px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'white';
    ctx.fillText(initials, 256, 270, 410);
    const file = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Try another avatar.'))), 'image/png'),
    );
    return upload(file, undefined, false, true);
  }
  async function save(photoUrl?: string) {
    if (busy || !field) return;
    const profile = {
        name: user.name,
        username: user.username,
        bio: user.bio,
        pic: hasPhoto(user.pic) ? user.pic : '',
      },
      details = { ...d };
    const input = content.trim();
    if (field === 'name' && !input) return fail('Enter your name.');
    if (field === 'username' && !/^[a-z0-9_][a-z0-9_.]{2,23}$/i.test(input))
      return fail('Use 3 to 24 characters. Start with a letter, number or underscore.');
    if (field === 'name' || field === 'username' || field === 'bio')
      profile[field] = field === 'username' ? input.toLowerCase() : input;
    if (field === 'banner' || field === 'pronouns') details[field] = input;
    if (field === 'links') {
      const clean = links.map((v) => v.trim()).filter(Boolean);
      if (
        clean.some((v) => {
          try {
            const url = new URL(v);
            return !/^https?:$/.test(url.protocol) || !!url.username || !!url.password;
          } catch {
            return true;
          }
        })
      )
        return fail('Enter a complete link starting with https:// or http://.');
      details.links = [...new Set(clean)];
    }
    wait(true);
    fail('');
    try {
      if (field === 'picture') profile.pic = photoUrl ?? '';
      if (field === 'avatar') profile.pic = await monogram();
      await auth({ op: 'edit', profile, details });
      if (initial) close();
      else set(undefined);
      toast('Profile updated');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const back = () => {
    if (field === 'avatar') edit('picture');
    else if (initial) close();
    else edit();
  };
  if (field === 'music') return <Banners music back={back} close={close} />;
  if (field === 'banner') return <Banners back={back} close={close} />;
  if (field === 'picture')
    return (
      <Sheet title="Profile photo" back={back} close={back} className="glass-page picture-change">
        <button className="secondary" disabled={busy} onClick={() => edit('avatar')}>
          <Smile size={19} /> Create avatar
        </button>
        <PhotoGrid share choose={(url) => void save(url)} />
        {hasPhoto(user.pic) && (
          <button className="secondary danger" disabled={busy} onClick={() => void save('')}>
            <Trash2 size={19} /> Remove photo
          </button>
        )}
        {issue && (
          <p role="alert" className="helper danger">
            {issue}
          </p>
        )}
      </Sheet>
    );
  if (field) {
    const [title, max, hint] = fields[field];
    return (
      <Sheet
        key={field}
        title={title}
        large
        close={back}
        back={back}
        className="glass-page detail-page"
        tools={
          <button className="glass-check" aria-label={'Save ' + title} disabled={busy} onClick={() => void save()}>
            <Check size={23} />
          </button>
        }
      >
        <form
          className="detail-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {field === 'avatar' ? (
            <div className="create-avatar">
              <div
                style={{
                  background: `linear-gradient(140deg,${colors[color].join(',')})`,
                }}
              >
                {initials}
              </div>
              <div>
                {colors.map(([a, b], i) => (
                  <button
                    type="button"
                    key={a}
                    aria-label={'Color ' + (i + 1)}
                    aria-pressed={i === color}
                    style={{ background: `linear-gradient(140deg,${a},${b})` }}
                    onClick={() => tint(i)}
                  >
                    {color === i && <Check />}
                  </button>
                ))}
              </div>
            </div>
          ) : field === 'links' ? (
            <>
              {links.map((link, i) => (
                <div className="link-field" key={i}>
                  <label className="glass-field">
                    Link {i + 1}
                    <input
                      autoFocus={!i}
                      autoCapitalize="none"
                      placeholder="https://"
                      maxLength={max}
                      inputMode="url"
                      value={link}
                      onChange={(e) => update(links.map((l, k) => (k === i ? e.target.value : l)))}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={'Remove link ' + (i + 1)}
                    onClick={() => update(links.filter((_, k) => k !== i))}
                  >
                    <X size={18} />
                  </button>
                </div>
              ))}
              {links.length < 3 && (
                <button className="add-link" type="button" onClick={() => update([...links, ''])}>
                  <Plus size={19} /> Add link
                </button>
              )}
            </>
          ) : (
            <label className="glass-field">
              {title}
              {field === 'bio' ? (
                <textarea
                  rows={4}
                  autoFocus
                  maxLength={max}
                  value={content}
                  onChange={(e) => change(e.currentTarget.value)}
                />
              ) : (
                <input
                  autoFocus
                  maxLength={max}
                  autoComplete="off"
                  autoCapitalize={field === 'username' ? 'none' : 'sentences'}
                  spellCheck={field !== 'username'}
                  value={content}
                  onChange={(e) =>
                    change(field === 'username' ? e.currentTarget.value.replace(/^@/, '') : e.currentTarget.value)
                  }
                />
              )}
              <span className="character-count">
                {content.length}/{max}
              </span>
            </label>
          )}
          {hint && <p>{hint}</p>}
          {issue && (
            <p role="alert" className="danger">
              {issue}
            </p>
          )}
          {busy && <p role="status">Saving…</p>}
          {field === 'username' && (
            <div className="handle-preview">
              <AtSign size={16} />
              {content || 'username'}
            </div>
          )}
          {field === 'avatar' && (
            <button className="primary" disabled={busy}>
              Use avatar
            </button>
          )}
        </form>
      </Sheet>
    );
  }
  return (
    <Sheet title="Edit profile" large back={close} close={close} className="glass-page profile-editor">
      <div className="edit-images">
        <button aria-label="Change profile photo" onClick={() => edit('picture')}>
          <Avatar person={user} size={88} />
          <Camera size={21} />
        </button>
      </div>
      <div className="profile-fields">
        {(['name', 'username', 'pronouns', 'bio'] as const).map((k) => (
          <button key={k} className={'glass-field ' + (!values[k] ? 'blank' : '')} onClick={() => edit(k)}>
            <span>{fields[k][0]}</span>
            {values[k] && <b>{values[k]}</b>}
            <ChevronRight size={17} />
          </button>
        ))}
      </div>
      <div className="profile-extensions">
        <button onClick={() => edit('links')}>
          <Link2 />
          <b>Links</b>
          <span>{values.links}</span>
          <ChevronRight />
        </button>
        <button
          onClick={() => edit('music')}
          disabled={(user.profileBanners?.length ?? 0) >= 8 && !user.profileBanners?.some((c) => c.kind === 'music')}
        >
          <Music2 size={21} />
          <b>Music</b>
          <ChevronRight size={18} />
        </button>
        <button onClick={() => edit('banner')}>
          <Flag />
          <b>Banners</b>
          <span>{user.profileBanners?.length || (d.banner ? 1 : '')}</span>
          <ChevronRight />
        </button>
      </div>
    </Sheet>
  );
}
