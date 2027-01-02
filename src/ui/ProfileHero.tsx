import { Plus } from './symbols';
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
  stats,
  children,
}: {
  person: Person;
  own?: boolean;
  story?: boolean;
  photo: () => void;
  stats?: ReactNode;
  children?: ReactNode;
}) {
  const cover = person.profileBanners?.find((v) => v.kind === 'image' && v.asset);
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
          <div className="portrait-stack">
            <button
              className="identity-avatar"
              disabled={!own && !story && !hasPhoto(person.pic)}
              aria-label={own && !hasPhoto(person.pic) ? 'Add profile photo' : 'View profile photo'}
              onClick={photo}
            >
              <Avatar person={person} size={own ? 108 : 92} ring={story ? 'story' : ''} />
              {own && !hasPhoto(person.pic) && (
                <span className="identity-camera">
                  <Plus size={18} strokeWidth={2.6} />
                </span>
              )}
            </button>
          </div>
          <div className="identity-name">
            <h2>{person.name}</h2>
            {(person.username || person.details?.pronouns) && (
              <p>
                {person.username && '@' + person.username}
                {person.details?.pronouns && (
                  <span>
                    {person.username && ' · '}
                    {person.details.pronouns}
                  </span>
                )}
              </p>
            )}
            {!own && person.privateAccount && (
              <small className="identity-private">
                <LockKeyhole size={12} /> Private account
              </small>
            )}
            {stats ?? (!person.members && <VisitorStats person={person} />)}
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

function VisitorStats({ person }: { person: Person }) {
  const { posts } = useApp();
  const count = posts.filter((post) => post.by === person.id && post.highlighted).length;
  return (
    <div className="profile-counts">
      {person.friendCount !== undefined && (
        <span>
          <b>{person.friendCount}</b>Friends
        </span>
      )}
      <span>
        <b>{count}</b>Highlights
      </span>
    </div>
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
