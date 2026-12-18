import { Avatar } from './UI';
import { RichEmoji } from './GlassEmoji';
import { ProfileExtras } from './ProfileEditor';
import { bannerUrl } from './banner-media';
import { hasPhoto, type Person } from '@/lib/model';
import { Camera, LockKeyhole, ImagePlus } from 'lucide-react';
import type { ReactNode } from 'react';
import './profile-studio.css';

export function ProfileHero({
  person,
  own = false,
  story = false,
  photo,
  editBanners,
  children,
}: {
  person: Person;
  own?: boolean;
  story?: boolean;
  photo: () => void;
  editBanners?: () => void;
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
          {own && editBanners && (
            <button className="identity-edit-cover" aria-label="Edit banners" onClick={editBanners}>
              <ImagePlus size={16} /> Banners
            </button>
          )}
          {cover.subtitle && <span className="identity-cover-caption">{cover.subtitle}</span>}
        </div>
      )}
      <div className="identity-body">
        <div className="identity-line">
          <button
            className="identity-avatar"
            aria-label={own && !hasPhoto(person.pic) ? 'Add profile photo' : 'View profile photo'}
            onClick={photo}
          >
            <Avatar person={person} size={84} ring={story ? 'story' : ''} />
            {own && (
              <span className="identity-camera">
                <Camera size={14} />
              </span>
            )}
          </button>
          <div className="identity-name">
            <h2>{person.name}</h2>
            <p>
              {person.username ? '@' + person.username : 'Guest'}{' '}
              {person.details?.pronouns && <span> · {person.details.pronouns}</span>}
            </p>
            {!own && person.privateAccount && (
              <small className="identity-private">
                <LockKeyhole size={12} /> Private account
              </small>
            )}
            {!cover && own && editBanners && (
              <button className="identity-add-banner" aria-label="Edit banners" onClick={editBanners}>
                <ImagePlus size={14} /> Banners
              </button>
            )}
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
