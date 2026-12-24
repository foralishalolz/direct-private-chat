import { Heart, Search, Smile, X } from './symbols';
import {
  animatedGlyphs,
  charms,
  pairsInMotion,
  coupleMoments,
  couples,
  newFaces,
  expressions,
  expressionMap,
  funFaces,
} from '@/lib/expressions';
import { useEffect, useRef, useState, useMemo } from 'react';
import {
  Apple,
  LayoutGrid,
  Clock3,
  Delete,
  PawPrint,
  Laugh,
  Sparkles,
  Hand,
  Plane,
  Lightbulb,
  Hash,
  Flag,
  Users,
  Sticker,
} from 'lucide-react';
import { useApp } from './store';
import { useEscape } from './UI';
import './emoji.css';
const categories = [
  ['Faces', LayoutGrid],
  ['Basics', Smile],
  ['Couples', Heart],
  ['Animated', Sparkles],
  ['Love', Heart],
  ['Fun faces', Laugh],
  ['People', Hand],
  ['Nature', PawPrint],
  ['Food', Apple],
  ['Travel', Plane],
  ['Fun', Sparkles],
  ['Objects', Lightbulb],
  ['Symbols', Hash],
  ['Flags', Flag],
  ['Tones', Users],
] as const;
type EmojiWord = [string, string, string[]?];
type Catalog = Record<string, EmojiWord[]>;
let cached: Catalog | undefined;
const tones = ['👋', '👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿'];
const favorite =
  '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 🥹 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😚 😋 😛 😝 😜 👅 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😢 🥺 😭 😡'.split(
    ' ',
  );
const pairs = couples.map(({ glyph }) => glyph);
const extra = newFaces.map(({ glyph }) => glyph);
const special = [...pairs.slice(16), ...pairs.slice(0, 16)];
const fun = funFaces.map(({ glyph }) => glyph);
const showcase = [
  ...extra.slice(0, 4),
  ...pairs.slice(0, 8),
  ...pairs.slice(20),
  ...pairs.slice(8, 16),
  ...extra.slice(4, 12),
];
const illustrated = coupleMoments.map((v) => v.glyph);
const morePairs = pairsInMotion.map((v) => v.glyph);
const animated = [
  ...illustrated,
  ...charms.map((v) => v.glyph),
  ...morePairs,
  ...showcase,
  ...special,
  ...extra,
  ...fun,
];
const swatches = ['#ffcb38', '#ffdebd', '#ecca9b', '#d6a06f', '#ac7348', '#70462e'];
const keywords: Record<string, string> = {
  'wave waving hi hello hey bye goodbye hand': '👋',
  'ok okay yes nice approved like': '👍 👌 ✅',
  'high five thanks clap hands': '🙏 🙌 👏',
  'starry sky night': '🌃 🌌 ⭐ 🌙 🌠',
  'heart love romance miss crush valentine':
    '❤️ 🧡 💛 💚 🩵 💙 💜 🩷 🤍 🖤 🤎 🩶 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💌 💋 🫶 🥰 😍 😘 🫂',
  'kiss lips hug cute happy': '😘 😗 😚 💏 🤗 💋 🫂 🥹 😍 🥰 🥺 😊 😻',
  'laugh lol funny smile happy joy': '😆 😅 😂 🤣 😀 😃 😄 😁 😊 😹',
  'sad cry pain': '😢 😭 🥺 😞 😔 😿 💔',
  'fire hot': '🔥 ❤️ 🥵',
  'star sparkle magic shine': '✨ ⭐ 🌟 💫 🌌',
  'dog puppy pet paw cat kitten': '🐶 🐱 🐈 🐕 🐾',
  'party birthday celebration gift': '🥳 🎂 🎉 🎊 🎈 🎁 🥂',
  'sun flower rainbow': '🌈 ☀️ 🌼 🌷 🌹 💐 🌻 🌺',
  'coffee tea drink': '☕ 🧋 🍵 🍸 🥂 🍷',
  'music song': '🎤 🎧 🎵 🪩',
  'please thank hands up': '🙏 👍 🙌 👏 ✌️',
  'sleep night': '😴 💤 🌙 🌌',
  'tongue wink lick': '👅 😜 😛 😝 🤪 😋',
  'flirt flirty tease spicy hot horny hony naughty': '🫦 😏 👅 😈 🥵 😘 💋 ❤️‍🔥 😋 😉',
  'couple cuddle snuggle date boyfriend girlfriend': '💏 🫂 💑 🥰 💋 💍 🌹 💖 🫶',
  'meme silly goofy prank': '🤪 🤡 💀 🤓 🙄 😹 🤭 😈',
  pizza: '🍕',
  'game play': '🎮 🎯 🎲 🧩',
  bunny: '🐰',
  red: '❤️ 🌹 🍓 🍎 💋',
  pink: '🩷 🌸 🎀 💗 💞',
  blue: '💙 🩵 🌊',
};
export { onlyEmoji as isLargeEmoji } from './GlassEmoji';
import { Gem, Stamp } from './GlassEmoji';
import { pack } from '@/lib/stickers';
import { StickerShelf, type PickStamp } from './StickerShelf';
export function EmojiBoard({
  close,
  insert,
  select,
  sharePack,
  selectMany,
  initial = 'faces',
  picking = false,
  builtInOnly = false,
  current,
}: {
  close: () => void;
  insert: (key: string) => void;
  select?: PickStamp;
  sharePack?: (p: import('@/lib/model').StickerPack) => void;
  selectMany?: (tokens: string[]) => void;
  initial?: 'faces' | 'sticker';
  picking?: boolean;
  builtInOnly?: boolean;
  current?: string;
}) {
  const [tab, change] = useState(initial);
  const [limit, extend] = useState(144);
  const { desk, update, buzz, user } = useApp();
  const [category, choose] = useState(0),
    [value, search] = useState(''),
    [pop, show] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    grid = useRef<HTMLDivElement>(null);
  const query = value.trim().toLowerCase(),
    recent = useMemo(() => desk.recentEmoji || [], [desk.recentEmoji]);
  const [retry, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [library, load] = useState<Catalog | undefined>(() => cached),
    [pal, palette] = useState(false),
    [tone, skin] = useState(() => desk.skinTone || 0);
  useEffect(() => {
    if (cached) return;
    const abort = new AbortController();
    const again = () => refresh((n) => n + 1);
    window.addEventListener('online', again);
    void fetch('/emoji-art/keyboard.json', { signal: abort.signal, cache: retry ? 'reload' : 'default' })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v: Catalog) => {
        if (!Array.isArray(v?.Faces)) throw Error();
        cached = v;
        load(v);
        fail(false);
      })
      .catch(() => {
        if (!abort.signal.aborted) fail(true);
      });
    return () => {
      abort.abort();
      window.removeEventListener('online', again);
    };
  }, [retry]);
  const items = useMemo(() => {
    const hand = tones[tone] || tones[0];
    const glyph = ([code, , variants]: EmojiWord) => (tone && variants?.[tone - 1]) || code;
    const cat = categories[category]?.[0] || 'Faces';
    if (!query) {
      if (category === -1) return recent;
      if (cat === 'Basics') return [...new Set([...favorite, ...(library?.Faces || []).map(glyph)])];
      if (cat === 'Couples') return [...illustrated, ...special, ...morePairs];
      if (cat === 'Animated') return [...new Set([...animated, ...animatedGlyphs])];
      if (cat === 'Fun faces') return fun;
      const group = library?.[cat]?.map(glyph) || [];
      if (cat === 'Faces')
        return [
          ...new Set([
            ...showcase,
            ...favorite,
            ...'🤒 🤕 🤢 🤮 🤧 🥶 🥴 😵 😵‍💫 🤯 🤠 😕 🫤 🙁 ☹️ 😯 😲 😳 😦 😧 😨 😰 😥 😱 😖 😣 😓 😩 😫 🥱 😤'.split(
              ' ',
            ),
            hand,
            '🥵',
            ...illustrated,
            ...special,
            ...extra,
            ...group,
            ...animated,
          ]),
        ];
      if (cat === 'Love')
        return [
          ...new Set([
            ...illustrated,
            ...special,
            ...morePairs,
            ...group,
            ...newFaces.filter((v) => v.tags.includes('love')).map((v) => v.glyph),
          ]),
        ];
      if (cat === 'People') return [...new Set([hand, ...group])];
      return group;
    }
    const entries = Object.values(library || {}).flat();
    const toned = new Map(entries.map((entry) => [entry[0], glyph(entry)]));
    toned.set('👋', hand);
    const terms = query.split(/\s+/);
    return [
      ...new Set([
        ...(query === 'animated' ? [...animatedGlyphs.map((v) => toned.get(v) || v), ...animated] : []),
        ...Object.entries(keywords)
          .filter(([k]) => k.split(' ').includes(query))
          .flatMap(([, v]) => v.split(' '))
          .map((v) => toned.get(v) || v),
        ...entries.flatMap(([emoji, , variants]) => (emoji === query || variants?.includes(query) ? [query] : [])),
        ...expressions
          .filter(
            (v) =>
              v.glyph === query ||
              terms.every((part) =>
                (v.name + ' ' + v.tags + (v.kind === 'duet' ? ' couples' : '')).toLowerCase().includes(part),
              ),
          )
          .map((v) => v.glyph),
        ...Object.entries(keywords)
          .filter(([k]) => k.includes(query))
          .flatMap(([, v]) => v.split(' '))
          .map((v) => toned.get(v) || v),
        ...Object.entries(library || {}).flatMap(([name, entries]) =>
          entries
            .filter(([, title]) => name.toLowerCase().includes(query) || terms.every((part) => title.includes(part)))
            .map(glyph),
        ),
      ]),
    ];
  }, [tone, category, library, query, recent]);
  const loaded = items.slice(0, limit);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const marker = more.current;
    if (!marker) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) extend((n) => n + 96);
      },
      { root: grid.current, rootMargin: '160px' },
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, [limit, items, tab]);
  function startGrid() {
    palette(false);
    extend(144);
    grid.current?.scrollTo({ top: 0 });
  }
  useEscape(close);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function add(key: string) {
    insert(key);
    show(key);
    buzz(7);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => show(''), 300);
    update((d) => {
      d.recentEmoji = [key, ...(d.recentEmoji || []).filter((e) => e !== key)].slice(0, 24);
    });
  }
  return (
    <div className="emoji-board" data-layer aria-label="Emoji keyboard">
      {select && (
        <div className="gem-tabs">
          <div>
            {(
              [
                ['faces', 'Emoji', Smile],
                ['sticker', 'Stickers', Sticker],
              ] as const
            ).map(([value, title, I]) => (
              <button
                key={value}
                aria-pressed={tab === value}
                onClick={() => {
                  palette(false);
                  change(value);
                }}
              >
                <I size={15} />
                {title}
              </button>
            ))}
          </div>
          {!picking && (
            <button aria-label="Close emoji" onClick={close}>
              <X size={18} />
            </button>
          )}
        </div>
      )}
      {tab !== 'faces' && select ? (
        builtInOnly ? (
          <div className="emoji-scroll scroll">
            <div className="emoji-keys pack-choices">
              {Object.entries(pack).map(([key, [name]]) => (
                <button
                  key={key}
                  type="button"
                  aria-label={name}
                  aria-pressed={current === key}
                  onClick={() => select(key, false)}
                >
                  <Stamp value={key} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <StickerShelf key={user.id + tab} kind={tab} select={select} selectMany={selectMany} sharePack={sharePack} />
        )
      ) : (
        <>
          <div className="emoji-row">
            <label>
              <Search size={15} />
              <input
                placeholder="Search emoji"
                aria-label="Search emoji"
                value={value}
                onChange={(e) => {
                  search(e.target.value);
                  startGrid();
                }}
              />
            </label>
            <button
              type="button"
              title="Skin tone"
              aria-label="Skin tone"
              aria-expanded={pal}
              className="tone-control"
              onClick={() => palette(!pal)}
            >
              <span className="tone-dot" style={{ backgroundColor: swatches[tone] }} />
            </button>
            {!select && (
              <button aria-label="Close emoji" onClick={close}>
                <X size={18} />
              </button>
            )}
          </div>
          {pal && (
            <div className="tone-picks glass pop" role="group" aria-label="Choose skin tone">
              {tones.map((t, i) => (
                <button
                  key={t}
                  aria-label={'Tone ' + (i + 1)}
                  aria-pressed={tone === i}
                  onClick={() => {
                    skin(i);
                    if (category === -1) choose(0);
                    palette(false);
                    update((d) => {
                      d.skinTone = i;
                    });
                  }}
                >
                  <span className="tone-dot" style={{ backgroundColor: swatches[i] }} />
                </button>
              ))}
            </div>
          )}
          <div className="emoji-scroll scroll" ref={grid}>
            {select && !builtInOnly && (category === 0 || !!query) && (
              <StickerShelf key={user.id} kind="emoji" select={select} term={query} />
            )}
            {!query && category >= 0 && category <= 3 ? (
              <div className="face-shortcuts rail">
                {categories.slice(0, 4).map(([title], i) => (
                  <button
                    key={title}
                    aria-label={i === 0 ? 'Featured faces' : title}
                    aria-pressed={i === category}
                    onClick={() => {
                      choose(i);
                      startGrid();
                    }}
                  >
                    {title}
                  </button>
                ))}
              </div>
            ) : (
              <h4>{query ? 'Search results' : category === -1 ? 'Frequently used' : categories[category]?.[0]}</h4>
            )}
            <div className="emoji-keys" key={category + ':' + query}>
              {loaded.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={expressionMap.get(k)?.name || k}
                  title={expressionMap.get(k)?.name || k}
                  aria-pressed={picking ? current === k : undefined}
                  className={pop === k ? 'key-jump' : ''}
                  onClick={() => add(k)}
                >
                  <Gem glyph={k} />
                </button>
              ))}
            </div>
            {items.length > limit && (
              <div ref={more} className="expression-more">
                <button type="button" onClick={() => extend((n) => n + 96)}>
                  More emoji
                </button>
              </div>
            )}
            {failed && !library ? (
              <button type="button" onClick={() => refresh((n) => n + 1)}>
                Retry loading full keyboard
              </button>
            ) : (
              !items.length && <p>{library ? 'No emoji found' : 'Loading emoji…'}</p>
            )}
          </div>
          <div className="emoji-row emoji-groups">
            <div className="all-groups rail">
              {[['Recent', Clock3] as const, ...categories].map(([title, I], i) =>
                i >= 2 && i <= 4 ? null : (
                  <button
                    key={title}
                    aria-label={title}
                    disabled={i === 0 && !recent.length}
                    aria-pressed={!query && i === category + 1}
                    title={title}
                    onClick={(e) => {
                      e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                      choose(i - 1);
                      search('');
                      startGrid();
                    }}
                  >
                    <I size={20} />
                  </button>
                ),
              )}
            </div>
            {!picking && (
              <button type="button" aria-label="Backspace" onClick={() => insert('')}>
                <Delete size={19} />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
