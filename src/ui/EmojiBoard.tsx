import { animatedGlyphs, couples, newFaces, expressions, expressionMap, funFaces, glossFaces } from '@/lib/expressions';
import { useEffect, useRef, useState, useMemo } from 'react';
import {
  Apple,
  Clock3,
  Delete,
  Heart,
  PawPrint,
  Search,
  Smile,
  Laugh,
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
  current,
}: {
  close: () => void;
  insert: (key: string) => void;
  select?: PickStamp;
  sharePack?: (p: import('@/lib/model').StickerPack) => void;
  selectMany?: (tokens: string[]) => void;
  initial?: 'faces' | 'sticker';
  picking?: boolean;
  current?: string;
}) {
  const [tab, change] = useState(initial);
  const [limit, extend] = useState(96);
  const { desk, update, buzz, user } = useApp();
  const [category, choose] = useState(0),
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
    const hand = tones[tone] || tones[0];
    const glyph = ([code, , variants]: EmojiWord) => (tone && variants?.[tone - 1]) || code;
    const cat = categories[category]?.[0] || 'Faces';
    if (!query) {
      if (category === -1) return recent;
      if (cat === 'Fun faces') return fun;
      const group = library?.[cat]?.map(glyph) || [];
      if (cat === 'Faces')
        return [
          ...new Set([
            ...glossFaces.slice(0, 6),
            hand,
            '🥹',
            '😍',
            '🥰',
            '😘',
            '😋',
            '😜',
            '👅',
            '😏',
            '🥵',
            ...special.slice(0, 4),
            ...extra.slice(0, 4),
            ...special.slice(16, 24),
            ...favorite,
            ...special,
            ...extra,
            ...group,
            ...fun,
          ]),
        ];
      if (cat === 'Love')
        return [
          ...new Set([...special, ...group, ...newFaces.filter((v) => v.tags.includes('love')).map((v) => v.glyph)]),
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
        ...(query === 'animated'
          ? [...animatedGlyphs.map((v) => toned.get(v) || v), ...special, ...extra, ...fun]
          : []),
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
            {select && (category === 0 || !!query) && (
              <StickerShelf key={user.id} kind="emoji" select={select} term={query} />
            )}
            <h4>{query ? 'Search results' : category === -1 ? 'Frequently used' : categories[category]?.[0]}</h4>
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
            {!items.length && <p>No emoji found</p>}
          </div>
          <div className="emoji-row emoji-groups">
            <div className="all-groups rail">
              {[['Recent', Clock3] as const, ...categories].map(([title, I], i) => (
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
              ))}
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
