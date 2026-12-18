import { animatedGlyphs, couples, expressions, expressionMap, funFaces, glossFaces } from '@/lib/expressions';
import { useEffect, useRef, useState, useMemo } from 'react';
import {
  Apple,
  Clock3,
  Delete,
  Heart,
  PawPrint,
  Search,
  Smile,
  Sparkles,
  X,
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
  ['Faces', Smile],
  ['Love', Heart],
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
const sets = [
  ['Couples', couples[0].glyph],
  ['Fun faces', funFaces[0].glyph],
  ['Animated', '✨'],
] as const;
type Collection = (typeof sets)[number][0];
const librarySets: Record<Collection, string[]> = {
  Couples: [
    ...couples.map((item) => item.glyph),
    ...'🫦 👅 😜 🥵 😈 😍 🫣 🥰 😘 💋 😏 😋 🤭 🙈 🫂 ❤️‍🔥 💘 💗 💞 💌 🌹 🥺 💍 🫶'.split(' '),
  ],
  'Fun faces': funFaces.map((item) => item.glyph),
  Animated: [...new Set([...couples.map((item) => item.glyph), ...animatedGlyphs])],
};
const keywords: Record<string, string> = {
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
import { Gem } from './GlassEmoji';
import { StickerShelf, type PickStamp } from './StickerShelf';
export function EmojiBoard({
  close,
  insert,
  select,
  sharePack,
  selectMany,
  initial = 'faces',
  picking = false,
}: {
  close: () => void;
  insert: (key: string) => void;
  select?: PickStamp;
  sharePack?: (p: import('@/lib/model').StickerPack) => void;
  selectMany?: (tokens: string[]) => void;
  initial?: 'faces' | 'sticker';
  picking?: boolean;
}) {
  const [tab, change] = useState(initial);
  const [collection, browse] = useState<Collection>();
  const [limit, extend] = useState(96);
  const { desk, update, buzz, user } = useApp();
  const [category, choose] = useState(desk.recentEmoji?.length ? -1 : 0),
    [value, search] = useState(''),
    [pop, show] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    grid = useRef<HTMLDivElement>(null);
  const query = value.trim().toLowerCase(),
    recent = useMemo(() => desk.recentEmoji || [], [desk.recentEmoji]);
  const [library, load] = useState<Catalog | undefined>(() => cached),
    [pal, palette] = useState(false),
    [tone, skin] = useState(() => desk.skinTone || 0);
  useEffect(() => {
    if (cached) return;
    const abort = new AbortController();
    void fetch('/emoji-art/keyboard.json', { signal: abort.signal })
      .then((r) => r.json())
      .then((v: Catalog) => {
        cached = v;
        load(v);
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  const items = useMemo(() => {
    if (collection && !query) return librarySets[collection];
    if (category === -1 && !query) return recent;
    if (!library && !query) return favorite;
    const glyph = ([code, , tones]: EmojiWord) => (tone && tones?.[tone - 1]) || code;
    const cat = categories[category]?.[0] || 'Faces';
    if (!query) {
      const group = library?.[cat]?.map(glyph) || [];
      return cat === 'Faces' ? [...new Set([...glossFaces.slice(0, 6), ...favorite, ...group])] : group;
    }
    return Array.from(
      new Set([
        ...expressions
          .filter(
            (v) =>
              v.glyph === query ||
              query
                .split(/\s+/)
                .every((part) =>
                  (v.name + ' ' + v.tags + (v.kind === 'duet' ? ' couples' : '')).toLowerCase().includes(part),
                ),
          )
          .map((v) => v.glyph),
        ...(query === 'animated' ? librarySets.Animated : []),
        ...Object.entries(keywords)
          .filter(([k]) => k.includes(query))
          .flatMap(([, v]) => v.split(' ')),
        ...Object.entries(library || {}).flatMap(([name, entries]) =>
          entries
            .filter(
              ([emoji, title]) =>
                name.toLowerCase().includes(query) ||
                emoji === query ||
                query.split(' ').every((part) => title.includes(part)),
            )
            .map(glyph),
        ),
      ]),
    );
  }, [tone, category, library, query, recent, collection]);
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
    extend(96);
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
        <StickerShelf key={user.id + tab} kind={tab} select={select} selectMany={selectMany} sharePack={sharePack} />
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
                  browse(undefined);
                  startGrid();
                }}
              />
            </label>
            <button aria-label="Skin tone" className="tone-control" onClick={() => palette(!pal)}>
              <Gem glyph={tones[tone]} />
            </button>
            {!select && (
              <button aria-label="Close emoji" onClick={close}>
                <X size={18} />
              </button>
            )}
          </div>
          {pal && (
            <div className="tone-picks glass pop">
              {tones.map((t, i) => (
                <button
                  key={t}
                  aria-label={'Tone ' + (i + 1)}
                  aria-pressed={tone === i}
                  onClick={() => {
                    skin(i);
                    palette(false);
                    update((d) => {
                      d.skinTone = i;
                    });
                  }}
                >
                  <Gem glyph={t} />
                </button>
              ))}
            </div>
          )}
          <div className="expression-tabs" aria-label="Emoji collections">
            {sets.map(([label, icon]) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-pressed={collection === label}
                onClick={() => {
                  browse(collection === label ? undefined : label);
                  search('');
                  startGrid();
                }}
              >
                <Gem glyph={icon} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="emoji-scroll scroll" ref={grid}>
            {select && !collection && <StickerShelf key={user.id} kind="emoji" select={select} term={query} />}
            {!collection && (
              <h4>{query ? 'Search results' : category === -1 ? 'Frequently used' : categories[category]?.[0]}</h4>
            )}
            <div
              data-collection={collection}
              className={'emoji-keys' + (collection ? ' expression-keys' : '')}
              key={category + query + collection}
            >
              {loaded.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={expressionMap.get(k)?.name || k}
                  title={expressionMap.get(k)?.name || k}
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
            {collection === 'Fun faces' && (
              <small className="fun-credit">
                Fun Emoji by Davis Uche ·{' '}
                <a href="/expressions/credits.txt" target="_blank" rel="noreferrer">
                  Credits
                </a>
              </small>
            )}
            {!items.length && <p>No emoji found</p>}
          </div>
          <div className="emoji-row emoji-groups">
            <div className="all-groups rail">
              {[['Recent', Clock3] as const, ...categories].map(([title, I], i) => (
                <button
                  key={title}
                  aria-label={title}
                  disabled={i === 0 && !recent.length}
                  aria-pressed={!query && !collection && i === category + 1}
                  title={title}
                  onClick={(e) => {
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                    browse(undefined);
                    choose(i - 1);
                    search('');
                    startGrid();
                  }}
                >
                  <I size={20} />
                </button>
              ))}
            </div>
            {!picking && (
              <button aria-label="Backspace" onClick={() => insert('')}>
                <Delete size={19} />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
