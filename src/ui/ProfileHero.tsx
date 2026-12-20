import { Camera, Plus } from './symbols';
import { useApp } from './store';
import { Avatar } from './UI';
import { RichEmoji } from './GlassEmoji';
import { ProfileExtras } from './ProfileEditor';
import { bannerUrl } from './banner-media';
import { hasPhoto, type Person } from '@/lib/model';
import { LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';
import './profile-studio.css';

export function ProfileHero({
  person,
  own = false,
  story = false,
  photo,
  create,
  stats,
  children,
}: {
  person: Person;
  own?: boolean;
  story?: boolean;
  photo: () => void;
  create?: () => void;
  stats?: ReactNode;
  children?: ReactNode;
}) {
  const cover = person.profileBanners?.find((v) => v.kind === 'image' && v.asset);
  const music = person.profileBanners?.find((v) => v.kind === 'music');
  const track = music && (
    <>
      <span aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <b>{music.title}</b>
      {music.subtitle && <small>{music.subtitle}</small>}
    </>
  );
  const tint = person.profileBanners?.find((v) => v.tint)?.tint || 'violet';
  return (
    <section className={'identity-glass' + (cover ? '' : ' no-cover')} data-tint={tint}>
      {cover && (
        <div className="identity-cover">
          <img src={bannerUrl(person.id, cover.asset!)} alt={cover.title} />
          <div className="identity-cover-sheen" />
          {cover.subtitle && <span className="identity-cover-caption">{cover.subtitle}</span>}
        </div>
      )}
      <div className="identity-body">
        <div className="identity-line">
          <div className={'portrait-stack' + (music ? ' has-track' : '')}>
            {music?.asset ? (
              <button
                type="button"
                className="track-note"
                aria-label={'Play or pause ' + music.title}
                onClick={(e) =>
                  e.currentTarget.closest('.identity-glass')?.querySelector<HTMLButtonElement>('.song-play')?.click()
                }
              >
                {track}
              </button>
            ) : music?.url ? (
              <a
                className="track-note"
                href={music.url}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={'Open ' + music.title}
              >
                {track}
              </a>
            ) : music ? (
              <span className="track-note">{track}</span>
            ) : null}
            <button
              className="identity-avatar"
              disabled={!own && !story && !hasPhoto(person.pic)}
              aria-label={own && !hasPhoto(person.pic) ? 'Add profile photo' : 'View profile photo'}
              onClick={photo}
            >
              <Avatar person={person} size={86} ring={story ? 'story' : ''} />
              {own && !create && (
                <span className="identity-camera">
                  <Camera size={14} />
                </span>
              )}
            </button>
            {create && (
              <button className="portrait-create" onClick={create} aria-label="Post a Moment">
                <Plus size={18} strokeWidth={2.6} />
              </button>
            )}
          </div>
          <div className="identity-name">
            <h2>{person.name}</h2>
            {!own && (
              <p>
                {person.username ? '@' + person.username : 'Guest'}{' '}
                {person.details?.pronouns && <span> · {person.details.pronouns}</span>}
              </p>
            )}
            {own && person.details?.pronouns && <p>{person.details.pronouns}</p>}
            {!own && person.privateAccount && (
              <small className="identity-private">
                <LockKeyhole size={12} /> Private account
              </small>
            )}
            {stats}
          </div>
        </div>
        {person.bio && (
          <div className="identity-bio">
            <RichEmoji text={person.bio} />
          </div>
        )}
        {children}
        <ProfileExtras person={person} hideCover={cover?.id} hidePronouns />
      </div>
    </section>
  );
}

// The feed already enforces the viewer's access. Never infer private counts.
export function VisibleHighlights({ id }: { id: string }) {
  const { posts, showPost } = useApp();
  const highlights = posts.filter((v) => v.by === id && v.highlighted);
  if (!highlights.length) return null;
  return (
    <section className="visitor-highlights">
      <h4>Highlights</h4>
      <div className="profile-highlight-rail rail">
        {highlights.map((v) => (
          <button key={v.id} onClick={() => showPost(v.id)}>
            <img loading="lazy" src={v.pic} alt={v.text || 'Highlight'} />
          </button>
        ))}
      </div>
    </section>
  );
}
