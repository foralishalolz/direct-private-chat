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
] as const;
type EmojiWord = [string, string, string[]?];
type Catalog = Record<string, EmojiWord[]>;
let cached: Catalog | undefined;
const tones = ['👋', '👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿'];
const favorite =
  '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 🥹 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😢 🥺 😭 😡'.split(
    ' ',
  );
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
  pizza: '🍕',
  'game play': '🎮 🎯 🎲 🧩',
  bunny: '🐰',
  red: '❤️ 🌹 🍓 🍎 💋',
  pink: '🩷 🌸 🎀 💗 💞',
  blue: '💙 🩵 🌊',
};
export function isLargeEmoji(text: string) {
  if (!text || text.length > 68) return false;
  const s = text.trim().replaceAll(' ', '');
  if (!s || !/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D\p{Regional_Indicator}]+$/u.test(s))
    return false;
  return typeof Intl.Segmenter !== 'undefined'
    ? [...new Intl.Segmenter().segment(s)].length <= 3
    : [...s.replaceAll('\uFE0F', '')].length <= 3;
}
export function EmojiBoard({ close, insert }: { close: () => void; insert: (key: string) => void }) {
  const { desk, update, buzz } = useApp();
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
    void fetch('/media/emoji-v16.json', { signal: abort.signal })
      .then((r) => r.json())
      .then((v: Catalog) => {
        cached = v;
        load(v);
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  const items = useMemo(() => {
    if (category === -1 && !query) return recent;
    if (!library) return favorite;
    const glyph = ([code, , tones]: EmojiWord) => (tone && tones?.[tone - 1]) || code;
    const cat = categories[category]?.[0] || 'Faces';
    if (!query) {
      const group = library[cat].map(glyph);
      return cat === 'Faces' ? [...new Set([...favorite, ...group])] : group;
    }
    return Array.from(
      new Set([
        ...Object.entries(keywords)
          .filter(([k]) => k.includes(query))
          .flatMap(([, v]) => v.split(' ')),
        ...Object.entries(library).flatMap(([name, entries]) =>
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
  }, [tone, category, library, query, recent]);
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
      <div className="emoji-row">
        <label>
          <Search size={15} />
          <input
            placeholder="Search emoji"
            aria-label="Search emoji"
            value={value}
            onChange={(e) => {
              search(e.target.value);
              grid.current?.scrollTo({ top: 0 });
            }}
          />
        </label>
        <button aria-label="Skin tone" className="tone-control" onClick={() => palette(!pal)}>
          {tones[tone]}
        </button>
        <button aria-label="Close emoji" onClick={close}>
          <X size={18} />
        </button>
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
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="emoji-scroll scroll" ref={grid}>
        <h4>{query ? 'Search results' : category === -1 ? 'Frequently used' : categories[category]?.[0]}</h4>
        <div className="emoji-keys" key={category + query}>
          {items.map((k) => (
            <button key={k} className={pop === k ? 'key-jump' : ''} onClick={() => add(k)}>
              {k}
            </button>
          ))}
        </div>
        {!items.length && <p>No emoji found</p>}
      </div>
      <div className="emoji-row emoji-groups">
        <div className="all-groups rail">
          {[['Recent', Clock3] as const, ...categories].map(([title, I], i) => (
            <button
              key={title}
              aria-label={title}
              disabled={i === 0 && !recent.length}
              aria-pressed={i === category + 1}
              title={title}
              onClick={(e) => {
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                palette(false);
                choose(i - 1);
                search('');
                grid.current?.scrollTo({ top: 0 });
              }}
            >
              <I size={20} />
            </button>
          ))}
        </div>
        <button aria-label="Backspace" onClick={() => insert('')}>
          <Delete size={19} />
        </button>
      </div>
    </div>
  );
}
