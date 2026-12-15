import { Gem } from './GlassEmoji';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Coins, History, Pencil, Shirt, Sun } from 'lucide-react';
import { ago, dayMs, firstName, type Care, type Pet, type PetSpecies } from '@/lib/model';
import { creatures, companions, wearables } from '@/lib/play';
import { useApp } from './store';
import { FetchToy, PetQuests } from './PetQuests';
import { petStage, milestones } from '@/lib/pet-care';
import { Avatar, Sheet } from './UI';

const names: Record<Care, string> = {
  Feed: 'Yum! Thank you!',
  Play: 'Again, again!',
  Cuddle: 'I love you!',
  Rest: 'Dreaming…',
};
const food: Record<PetSpecies, string> = { puppy: '🦴', kitten: '🍖', bunny: '🥕' };
const icons: Record<Care, string> = { Feed: '🍎', Cuddle: '💗', Play: '🎾', Rest: '🌙' };
export function PetSprite({
  species,
  hat = 0,
  action,
  growth = 0,
}: {
  species: PetSpecies;
  hat?: number;
  action?: Care;
  growth?: number;
}) {
  return (
    <span className={'plush ' + species + ' ' + (action || '')}>
      <img draggable={false} src={'/media/' + species + (growth >= 112 ? '-grown' : '') + '.webp'} alt={species} />
      {hat > 0 && (
        <span className={'accessory item-' + hat}>
          <Gem glyph={wearables[hat]?.icon || ''} />
        </span>
      )}
    </span>
  );
}
const scenes = ['Meadow', 'Moonlight', 'Sunset'] as const;
const stageName = (xp: number) => milestones[petStage(xp)].title;
export function PetPreview({ enter }: { enter: () => void }) {
  const { room, chatId } = useApp(),
    p = room(chatId).bond.pet;
  return (
    <button aria-label="Our Pet" className={'pet-preview habitat habitat-' + (p?.scene || 0)} onClick={enter}>
      <span className="habitat-title">
        <small>OUR PET</small>
        <strong>{p ? p.name : 'Meet your pet'}</strong>
        <span>{p ? `${stageName(p.growth)} · Lv. ${1 + Math.floor(p.growth / 40)}` : 'Adopt together'}</span>
        <i>
          {p ? 'Visit' : 'Choose'} <ChevronRight size={14} strokeWidth={3} />
        </i>
      </span>
      <PetSprite species={p?.species || 'puppy'} hat={p?.hat} growth={p?.growth} />
    </button>
  );
}
function ChoosePet() {
  const { chatId: id, people, act, buzz, toast } = useApp();
  const [selected, set] = useState(0),
    [name, type] = useState<string>(creatures[0].name);
  return (
    <div className="adoption">
      <div className="pet-room habitat habitat-0">
        <PetSprite key={selected} species={creatures[selected].species} />
      </div>
      <h2>Choose a little companion</h2>
      <div className="select-pet">
        {creatures.map((c, i) => (
          <button
            onClick={() => {
              set(i);
              type(c.name);
              buzz();
            }}
            key={c.species}
            aria-pressed={selected === i}
          >
            <img src={'/media/' + c.species + '.webp'} alt="" />
            {c.species}
          </button>
        ))}
      </div>
      <form
        className="form-block"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          buzz(25);
          act(id, { op: 'adopt', species: creatures[selected].species, name: name.trim() });
          toast('Welcome home, ' + name.trim() + '!');
        }}
      >
        <label>
          Pet name
          <input
            value={name}
            onFocus={(e) => e.currentTarget.select()}
            required
            maxLength={24}
            onChange={(e) => type(e.target.value)}
            aria-label="Pet name"
          />
        </label>
        <button disabled={!name.trim()} className="primary">
          Adopt Together
        </button>
      </form>
      <p className="helper">
        You and {firstName(people[id])} share one pet. Little visits help it grow. Taking a day off never costs
        progress.
      </p>
    </div>
  );
}
function Home({ pet }: { pet: Pet }) {
  const { chatId: id, people, act, user, now, buzz, toast } = useApp();
  const [panel, show] = useState(''),
    [name, type] = useState(pet.name),
    [bubble, say] = useState<{ text: string; action: Care; at: number } | null>(null),
    [recent, setRecent] = useState('');
  const [last, update] = useState(now);
  const [rub, petting] = useState(0),
    gestures = useRef({ last: 0, start: 0 });
  const tier = petStage(pet.growth);
  const today = Math.floor(now / dayMs),
    p = people[id],
    ref = useRef<HTMLDivElement>(null);
  const scene = scenes[pet.scene] || scenes[0];
  const icon = (c: Care) => (c === 'Feed' ? food[pet.species] : icons[c]);
  const done = (c: Care, who: string) => Math.floor((pet.visits[c]?.[who] || 0) / dayMs) === today;
  const log = pet.log[0];
  useEffect(() => {
    if (
      !log ||
      Date.now() - log.at > 3500 ||
      !/shared a snack|gave a cuddle|tucked in|played together/.test(log.detail)
    )
      return;
    const t = setTimeout(() => {
      say({
        text: log.by === user.id ? names[pet.mood] : firstName(p) + ' ' + log.detail,
        action: pet.mood,
        at: log.at,
      });
      update(Date.now());
    }, 0);
    const clear = setTimeout(() => say(null), 2200);
    return () => {
      clearTimeout(t);
      clearTimeout(clear);
    };
  }, [log, pet.mood, p, user.id]);
  useEffect(() => {
    const t = setInterval(() => update(Date.now()), 550);
    return () => clearInterval(t);
  }, []);
  function care(c: Care) {
    const at = Date.now();
    if (pet.visits[c]?.[user.id] && at - pet.visits[c][user.id] < 3000) {
      say({ text: names[c], action: c, at });
      setTimeout(() => say(null), 1100);
      return;
    }
    act(id, { op: 'care', care: c });
    buzz(21);
    update(at);
    setRecent(!done(c, user.id) ? (done(c, id) ? 'Team bonus · +16 growth' : '+8 growth') : '');
    const n = ref.current;
    if (n)
      n.animate([{ transform: 'scale(.989)' }, { transform: 'scale(1)' }], {
        duration: 350,
        easing: 'cubic-bezier(.32,.72,0,1)',
      });
  }
  function equip(i: number) {
    if (!pet.owned.includes(i) && wearables[i].cost > pet.coins) {
      toast('Earn coins with care and daily tasks.');
      return;
    }
    act(id, { op: 'outfit', index: i });
    buzz();
    show('');
  }
  const close = () => show('');
  return (
    <div className="pet-life">
      <div
        className={
          'pet-room habitat tier-' + tier + ' habitat-' + pet.scene + (bubble?.action === 'Rest' ? ' sleepy' : '')
        }
        ref={ref}
      >
        <FetchToy pet={pet} win={() => care('Play')} />
        <span className="pet-money">
          <Coins size={16} strokeWidth={2.5} />
          {pet.coins}
        </span>
        <button className="pet-history" aria-label="Care history" onClick={() => show('history')}>
          <History size={20} />
        </button>
        {bubble && (
          <>
            <b key={bubble.at} className="pet-bubble">
              {bubble.text}
            </b>
            <div className="reward-cloud" key={'r' + bubble.at}>
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i}>
                  <Gem glyph={i % 2 ? '✨' : icon(bubble.action)} />
                </span>
              ))}
            </div>
          </>
        )}
        <button
          aria-label={'Pet ' + pet.name}
          className="pet-touch"
          onClick={() => care('Cuddle')}
          onPointerDown={(e) => {
            gestures.current.start = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (
              e.currentTarget.hasPointerCapture(e.pointerId) &&
              Math.abs(e.clientX - gestures.current.start) > 9 &&
              performance.now() - gestures.current.last > 185
            ) {
              gestures.current.last = performance.now();
              petting(performance.now());
              buzz(8);
              e.currentTarget.animate([{ rotate: '-5deg' }, { rotate: '5deg' }, { rotate: '0deg' }], {
                duration: 330,
              });
            }
          }}
        >
          {rub > 0 && (
            <i key={rub} className="snuggle">
              <Gem glyph="💗" />
            </i>
          )}
          {bubble?.action === 'Rest' && (
            <i className="zzz">
              <Gem glyph="💤" />
            </i>
          )}
          <PetSprite
            key={bubble?.at || pet.born}
            species={pet.species}
            growth={pet.growth}
            hat={pet.hat}
            action={bubble?.action}
          />
        </button>
        {bubble && recent && log?.by === user.id && (
          <b className="pet-reward" key={'gain' + bubble.at}>
            {recent}
          </b>
        )}
      </div>
      <span className="toy-caption">Tap the ground to toss a toy, or stroke {pet.name} for a cuddle.</span>
      <div className="pet-about">
        <button onClick={() => show('rename')}>
          {pet.name}
          <Pencil size={15} />
        </button>
        <span>
          {stageName(pet.growth)} · Level {1 + Math.floor(pet.growth / 40)}
        </span>
      </div>
      <div className="growth">
        <div className="xp-track">
          <i style={{ width: (pet.growth % 40) * 2.5 + '%' }} />
        </div>
        <small>{pet.growth % 40}/40</small>
      </div>
      <div className="pet-care">
        {companions.map((c) => (
          <button key={c} aria-label={c} onClick={() => care(c)}>
            <span>
              <Gem glyph={icon(c)} />
            </span>
            {c}
            {done(c, user.id) && (
              <i className={done(c, id) ? 'both' : ''}>
                <Check size={10} strokeWidth={3} />
              </i>
            )}
            {last - (pet.visits[c]?.[user.id] || 0) < 3000 && <b />}
          </button>
        ))}
      </div>
      <PetQuests pet={pet} />
      <div className="pet-settings">
        <button onClick={() => show('wardrobe')}>
          <Shirt size={17} />
          Wardrobe
        </button>
        <button onClick={() => show('scene')}>
          <Sun size={18} />
          {scene}
        </button>
      </div>
      <div className="team-care">
        <h3>Care together</h3>
        <p>When you both do the same activity today, your pet earns a team bonus.</p>
        {[user, p].map((who) => (
          <div key={who.id}>
            <Avatar person={who} size={32} />
            <b>{who.id === user.id ? 'You' : firstName(who)}</b>
            {companions.map((c) => (
              <span key={c} className={done(c, who.id) ? 'cared' : ''}>
                <Gem glyph={icon(c)} />
              </span>
            ))}
          </div>
        ))}
      </div>
      {panel === 'history' && (
        <Sheet title="Care History" close={close}>
          <div className="pet-log">
            {pet.log.map((event, i) => (
              <div key={event.at + ':' + i}>
                <Avatar person={people[event.by] || user} size={37} />
                <span>
                  <b>{event.by === user.id ? 'You' : firstName(p)}</b> {event.detail}
                </span>
                <small>{ago(event.at, now)}</small>
              </div>
            ))}
          </div>
        </Sheet>
      )}
      {panel === 'wardrobe' && (
        <Sheet title="Wardrobe" close={close}>
          <div className="wardrobe-balance">
            <Coins size={18} />
            {pet.coins} coins
          </div>
          <div className="wardrobe">
            {wearables.map((v, i) => (
              <button key={i} aria-pressed={i === pet.hat} onClick={() => equip(i)}>
                <PetSprite species={pet.species} hat={i} growth={pet.growth} />
                <b>{v.title}</b>
                <small>{pet.hat === i ? 'Wearing' : pet.owned.includes(i) ? 'Wear' : `${v.cost} coins`}</small>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {panel === 'scene' && (
        <Sheet title="Pet Home" close={close}>
          <div className="pet-scenes">
            {scenes.map((s, i) => (
              <button
                key={s}
                onClick={() => {
                  act(id, { op: 'scene', index: i });
                  close();
                }}
                className={'habitat habitat-' + i}
              >
                {s}
                {scene === s && <Check size={16} />}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {panel === 'rename' && (
        <Sheet title="Rename Pet" close={close}>
          <form
            className="form-block"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) {
                act(id, { op: 'petName', name: name.trim() });
                close();
              }
            }}
          >
            <input value={name} onChange={(e) => type(e.target.value)} maxLength={24} aria-label="New name" autoFocus />
            <button className="primary" disabled={!name.trim()}>
              Save Name
            </button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
export function SharedPet() {
  const { room, chatId } = useApp(),
    pet = room(chatId).bond.pet;
  return pet ? <Home pet={pet} /> : <ChoosePet />;
}
