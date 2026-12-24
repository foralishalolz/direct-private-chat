import { Heart } from './symbols';
import { track } from './range';
import { useState, type CSSProperties } from 'react';
import { Check, ImagePlus, SlidersHorizontal, UsersRound } from 'lucide-react';
import { themes, hasPhoto, type Appearance, type Bond, type Preference } from '@/lib/model';
import { PhotoGrid } from './Photos';
import { useApp } from './store';
import { Sheet, Switch } from './UI';

export function effectiveLook(pref: Preference | undefined, bond: Bond): Appearance {
  const shared = bond.active && bond.appearance && !pref?.localLook ? bond.appearance : undefined;
  const v = shared || pref;
  const theme = v?.theme === 'Blurred Photo' ? themes[6] : v?.theme === 'iOS Classic' ? 'Plain' : v?.theme;
  if (
    !theme ||
    !themes.some((t) => t === theme) ||
    theme === 'Vanish' ||
    (theme === themes[6] && !hasPhoto(v?.wallpaper))
  )
    return { theme: 'Plain' };
  return {
    theme,
    wallpaper: theme === themes[6] ? v?.wallpaper : undefined,
    blurred: v?.blurred ?? v?.theme === 'Blurred Photo',
    strength: v?.strength,
  };
}

export function Wallpaper({ look }: { look: Appearance }) {
  const index = themes.findIndex((t) => t === look.theme);
  const [failed, hide] = useState('');
  const photo = hasPhoto(look.wallpaper) && failed !== look.wallpaper;
  return (
    <div
      aria-hidden
      className={'wallpaper full scene-' + (index === 6 && !photo ? 0 : index) + (look.blurred ? ' softened' : '')}
      key={look.theme + look.wallpaper}
      style={{ '--density': look.strength === undefined ? undefined : look.strength / 260 } as CSSProperties}
    >
      {photo && <img alt="" src={look.wallpaper} onError={() => hide(look.wallpaper!)} />}
      <i />
    </div>
  );
}

const families = [
  ['Classic & patterns', [16, 0, 8, 9, 15]],
  ['Love', [10, 11, 12, 14, 1]],
  ['Skies', [13, 2, 3, 4, 5]],
] as const;

export function ThemePicker({ back, close }: { back: () => void; close: () => void }) {
  const { chatId: id, desk, room, pref, act, buzz, people, toast, allowed } = useApp(),
    bond = room(id).bond;
  const [look, choose] = useState<Appearance>(() => effectiveLook(desk.prefs[id], bond));
  const [photo, upload] = useState(false),
    [sharing, setSharing] = useState(!!(bond.active && bond.appearance && !desk.prefs[id]?.localLook));
  const index = themes.findIndex((t) => t === look.theme);
  function apply() {
    if (sharing && bond.active) {
      if (!allowed('Messages')) return;
      act(id, { op: 'appearance', look });
      pref(id, { localLook: false });
      toast('Shared theme applied');
    } else {
      pref(id, {
        ...look,
        wallpaper: look.wallpaper,
        blurred: look.blurred,
        strength: look.strength,
        localLook: bond.active,
      });
      toast('Chat theme applied');
    }
    buzz();
    close();
  }
  if (photo)
    return (
      <Sheet title="Wallpaper photo" back={() => upload(false)} close={close}>
        <PhotoGrid
          peer={id}
          choose={(src) => {
            choose({ theme: themes[6], wallpaper: src, blurred: false });
            upload(false);
          }}
        />
      </Sheet>
    );
  return (
    <Sheet title="Chat theme & wallpaper" className="theme-panel" large close={close} back={back}>
      <div className="look-editor">
        <div className={'look-preview scene-' + index}>
          <Wallpaper look={look} />
          <b>{look.theme}</b>
          <div className="preview-in">See you at eight?</div>
          <div className="preview-out">I’ll be there!</div>
        </div>
        <div className="look-options">
          {families.map(([label, ids]) => (
            <section key={label}>
              <h4>
                {label === 'Love' && <Heart size={15} />} {label}
              </h4>
              <div className="look-grid">
                {ids.map((i) => (
                  <button
                    key={i}
                    aria-pressed={i === index}
                    onClick={() => {
                      choose({ theme: themes[i] });
                      buzz(5);
                    }}
                  >
                    <span className={'look-tile scene-' + i}>
                      <Wallpaper look={{ theme: themes[i] }} />
                      <i />
                      {i === index && <Check size={18} />}
                    </span>
                    {themes[i]}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <button className="secondary" onClick={() => upload(true)}>
            <ImagePlus size={20} />
            Choose my photo
          </button>
          {index === 16 ? null : index !== 6 ? (
            <label>
              <SlidersHorizontal size={19} />
              Pattern
              <input
                aria-label="Pattern intensity"
                type="range"
                style={track(look.strength ?? 44, 0, 100)}
                min={0}
                max={100}
                value={look.strength ?? 44}
                onChange={(e) => choose({ ...look, strength: +e.target.value })}
              />
            </label>
          ) : (
            <div className="look-opt">
              Blur photo
              <Switch
                label="Blur photo"
                on={!!look.blurred}
                toggle={() => choose({ ...look, blurred: !look.blurred })}
              />
            </div>
          )}
        </div>
        <div className="apply-look">
          {bond.active && (
            <>
              <div className="look-opt">
                <UsersRound size={18} />
                <span>Share with {people[id].name}</span>
                <Switch label="Share theme" on={sharing} toggle={() => setSharing(!sharing)} />
              </div>
              <p className="helper">
                {sharing
                  ? 'Either partner can change the shared look. A personal theme takes priority.'
                  : 'Only your view changes.'}
              </p>
              {!sharing && bond.appearance && (
                <button
                  className="blue"
                  onClick={() => {
                    choose(bond.appearance!);
                    setSharing(true);
                  }}
                >
                  Follow shared theme
                </button>
              )}
            </>
          )}
          <button className="primary" onClick={apply}>
            {sharing && bond.active ? 'Apply for both' : 'Set background'}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
