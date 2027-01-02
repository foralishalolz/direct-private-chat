import type { Match, GameKey } from './match';
export type Details = { pronouns: string; links: string[]; banner: string };
export type PhotoPolicy = {
  mode: 'everyone' | 'contacts' | 'except' | 'partner' | 'chosen' | 'none';
  ids: string[];
};
export const bannerModes = ['account', 'everyone', 'contacts', 'partner', 'none'] as const;
export type BannerMode = (typeof bannerModes)[number];
export type ProfileBanner = {
  id: string;
  kind: 'image' | 'music' | 'social' | 'prompt';
  title: string;
  subtitle?: string;
  url?: string;
  asset?: string;
  tint?: 'violet' | 'rose' | 'ocean' | 'amber' | 'jade' | 'neutral';
  crop?: { zoom: number; x: number; y: number };
};
export type Person = {
  friendCount?: number;
  profileBanners?: ProfileBanner[];
  details?: Details;
  activeMs?: number;
  activity?: string;
  privateAccount?: boolean;
  friend?: boolean;
  id: string;
  name: string;
  username: string;
  pic: string;
  members?: string[];
  nick?: string;
  bio?: string;
};
export const scopes = ['Messages', 'Calls', 'Moments', 'Live Draw', 'Couple requests', 'Discovery'] as const;
export type Scope = (typeof scopes)[number];
export type Restriction = {
  scopes: Scope[];
  reason: string;
  until: number | null;
};
export type Self = Person & {
  bannerMode?: BannerMode;
  passwordChangedAt?: number;
  photoPolicy?: PhotoPolicy;
  closeFriends?: string[];
  registered: boolean;
  bio: string;
  restriction?: Restriction;
  blocked?: string[];
};
export type Lock = {
  banned?: boolean;
  reason: string;
  until: number | null;
  appeal?: string;
  reference: string;
};
export type Letter = {
  sending?: boolean;
  sticker?: string;
  bundle?: StickerPack;
  failed?: boolean;
  mini?: boolean;
  id: string;
  by: string;
  at: number;
  text: string;
  kind?:
    | 'photo'
    | 'video'
    | 'once'
    | 'audio'
    | 'poll'
    | 'post'
    | 'request'
    | 'pulse'
    | 'invite'
    | 'game'
    | 'sticker'
    | 'pack'
    | 'sketch'
    | 'match'
    | 'affection';
  url?: string;
  duration?: number;
  options?: string[];
  votes?: Record<string, number>;
  reply?: string;
  placements?: import('./stickers').Placements;
  reactions?: Record<string, string>;
  fx?: string;
  style?: string;
  font?: string;
  onceType?: 'voice' | 'text' | 'photo' | 'instantPhoto' | 'instantVideo';
  captionUrl?: string;
  ephemeral?: boolean;
  edited?: boolean;
  opened?: boolean;
  declined?: boolean;
  matched?: boolean;
};
export type Draft = Omit<Letter, 'id' | 'by' | 'at'>;
export const brushNames = [
  'Pen',
  'Glow',
  'Marker',
  'Rainbow',
  'Glitter',
  'Dashes',
  'Ribbon',
  'Pencil',
  'Line',
  'Arrow',
  'Heart',
  'Star',
  'Circle',
  'Box',
  'Emoji',
  'Eraser',
  'Watercolor',
  'Airbrush',
  'Calligraphy',
  'Spray',
  'Crayon',
  'Pearl',
  'Fire',
  'Dots',
  'Sparkle',
  'Double',
] as const;
export type Stroke = {
  id: string;
  by?: string;
  color: string;
  size: number;
  tool: string;
  points: number[][];
  stamp?: string;
  mirror?: boolean;
  opacity?: number;
  filled?: boolean;
};
export type Consent = { sid: string; by: string; accepted: boolean };
export type StickerPack = { name: string; items: string[] };
export type DraftFrame = {
  type: 'draft';
  by: string;
  sid: string;
  endpoint?: string;
  target?: string;
  packet?: string;
  kind: 'hello' | 'ack' | 'data' | 'pause' | 'ping' | 'spark';
  part?: number;
  count?: number;
  seq: number;
  payload: string;
};
export type StreamEvent =
  | DraftFrame
  | { type: 'consent'; by: string; consent: Consent | null }
  | { type: 'presence'; by: string; at: number; activity: string }
  | { type: 'group'; by: string; gid: string }
  | {
      type: 'activity';
      by: string;
      kind: 'read' | 'typing' | 'delivered';
      at: number;
      time?: number;
    }
  | { type: 'reaction'; by: string; id: string; text: string }
  | { type: 'selfRead'; by: string; at: number }
  | { type: 'message'; by: string; message: Letter; more?: Letter[] }
  | { type: 'sendAck'; by: string; items: { id: string; at: number }[] }
  | { type: 'sealed'; by: string; packet: string }
  | { type: 'notes'; by: string }
  | { type: 'refresh' | 'access' | 'gone' | 'flush'; by: string }
  | {
      type: 'ink';
      by: string;
      active: boolean;
      seq: number;
      stroke?: Stroke;
      person?: Person;
    };
export type PetSpecies = 'puppy' | 'kitten' | 'bunny';
export type Care = 'Feed' | 'Play' | 'Cuddle' | 'Rest';
export type Pet = {
  species: PetSpecies;
  name: string;
  born: number;
  growth: number;
  coins: number;
  scene: number;
  hat: number;
  owned: number[];
  mood: Care;
  visits: Record<string, Record<string, number>>;
  rewards?: Record<string, { day: number; count: number }>;
  treasure?: Record<string, { day: number; stars: number }>;
  log: { by: string; at: number; detail: string }[];
};
export type PairRound = {
  seed: number;
  flipped: number[];
  found: number[];
  moves: number;
  at: number;
  by: string;
};
export type QuizRound = {
  question: number;
  votes: Record<string, number>;
  round: number;
  matches: number;
};
export type Party = {
  source: string;
  title: string;
  mode: 'Video' | 'Music' | 'Reels';
  at: number;
  position: number;
  playing: boolean;
  by: string;
};
export type Goal = { id: string; text: string; done: boolean };
export type Appearance = {
  theme: string;
  wallpaper?: string;
  strength?: number;
  blurred?: boolean;
};
export type Bond = {
  appearance?: Appearance;
  active: boolean;
  touch?: {
    id: string;
    by: string;
    at: number;
    status: 'waiting' | 'together' | 'ended';
    started?: number;
    beats: Record<string, number>;
    last?: { by: string; icon: string; at: number };
  };
  affinity?: {
    day: number;
    pick: Record<string, number>;
    attempts: number;
    matched: boolean;
  };
  pet?: Pet;
  togetherSince?: number;
  daily?: { day: number; done: Record<string, string[]>; awarded: string[] };
  pairs?: PairRound;
  quiz?: QuizRound;
  xp: number;
  miss: number;
  streak: number;
  lastDay?: number;
  mood: Record<string, string>;
  goals: Goal[];
  memories: { id: string; title: string; pic: string; at: number }[];
  answers: Record<string, { day: number; text: string }>;
  pulse?: { by: string; at: number };
  party?: Party;
  emote?: { at: number; icon: string; by: string };
  board?: string[];
  records?: Record<string, Record<string, number>>;
  preferenceGame?: { round: number; votes: Record<string, number> };
};
export type Room = {
  consent?: Consent;
  delivered?: Record<string, number>;
  readTimes?: Record<string, number>;
  established?: boolean;
  history?: string;
  letters: Letter[];
  reads: Record<string, number>;
  typing: Record<string, number>;
  cleared?: Record<string, number>;
  vanish: boolean;
  drawing: Stroke[];
  bond: Bond;
  matches?: Partial<Record<GameKey, Match>>;
};
export type Folder = 'Messages' | 'Unknown Senders' | 'Spam' | 'Archived';
export type Preference = {
  nickname?: string;
  unread?: boolean;
  localLook?: boolean;
  strength?: number;
  blurred?: boolean;
  pin?: number;
  muted?: boolean;
  folder?: Folder;
  theme?: string;
  wallpaper?: string;
  cleared?: number;
};
export type Moment = {
  retakes?: number;
  duo?: boolean;
  audience?: 'friends' | 'mutual' | 'public' | 'close';
  id: string;
  by: string;
  at: number;
  pic: string;
  text: string;
  place: string;
  story?: boolean;
  video?: string;
  hearts: string[];
  count: number;
  comments: { id: string; by: string; text: string }[];
  highlighted?: boolean;
};
export type HistoryItem = {
  id: string;
  person: string;
  type: 'incoming' | 'outgoing' | 'missed';
  at: number;
  seconds: number;
};
export type Desk = {
  stickerPacks?: (StickerPack & { id: string })[];
  profileBanners?: ProfileBanner[];
  bannerMode?: BannerMode;
  passwordChangedAt?: number;
  details?: Details;
  photoPolicy?: PhotoPolicy;
  closeFriends?: string[];
  defaultEffect?: string;
  defaultFont?: string;
  defaultStyle?: string;
  welcomeUntil?: number;
  palette?: 'violet';
  privateAccount?: boolean;
  presence?: boolean;
  banners?: boolean;
  previews?: boolean;
  sounds?: boolean;
  ringtone?: boolean;
  vibration?: boolean;
  pushPreview?: 'full' | 'sender' | 'private';
  hidden?: Record<string, string[]>;
  bookmarks?: Record<string, Letter[]>;
  practice?: Partial<Record<'solo' | 'local', Partial<Record<GameKey, Match>>>>;
  receipts?: boolean;
  typing?: boolean;
  history?: boolean;
  alertReadAt?: number;
  seenAlerts?: string[];
  notices?: Partial<Record<AlertKind, boolean>>;
  dismissed?: string[];
  prefs: Record<string, Preference>;
  rooms: Record<string, Room>;
  dark: boolean;
  haptics: boolean;
  motion: boolean;
  moments: Moment[];
  saved: string[];
  seen: string[];
  favorites: string[];
  calls: HistoryItem[];
  listened: string[];
  removedMail: string[];
  reminders?: { id: string; at: number }[];
  recents?: string[];
  recentEmoji?: string[];
  skinTone?: number;
  localBlocks?: string[];
};
export const alertKinds = ['Messages', 'Calls', 'Games', 'Together'] as const;
export type AlertKind = (typeof alertKinds)[number];
export type Signal = {
  id: string;
  from: string;
  call: string;
  type: 'ring' | 'accept' | 'reject' | 'end' | 'offer' | 'answer' | 'ice';
  data: string;
  at: number;
};
export type Friendship = {
  person: Person;
  outgoing: boolean;
  accepted: boolean;
};
export type Live = {
  partial?: boolean;
  versions?: Record<string, string>;
  friendships: Friendship[];
  people: Person[];
  rooms: Record<string, Room>;
  moments: Moment[];
  signals: Signal[];
};
export type Boot = { user: Self; desk: Desk; lock?: Lock; live: Live };
export const emptyLive = (): Live => ({
  friendships: [],
  people: [],
  rooms: {},
  moments: [],
  signals: [],
});
export const dayMs = 86400000;
export const hasPhoto = (src?: string) => !!src && /^\/api\/media\/[a-f0-9-]{36}$/.test(src);
export function folderFor(
  pref: Preference | undefined,
  r: Room | undefined,
  me: string,
  friend?: boolean,
): Exclude<Folder, 'Unknown Senders'> {
  if (pref?.folder === 'Unknown Senders') return 'Spam';
  if (pref?.folder) return pref.folder;
  if (!r || friend || pref?.pin || r.established || r.history || r.bond.active || r.letters.some((m) => m.by === me))
    return 'Messages';
  return r.letters.length || (r.consent && r.consent.by !== me && !r.consent.accepted) ? 'Spam' : 'Messages';
}
export const firstName = (p: Person) => p.nick || (p.members ? p.name : p.name.split(' ')[0]);
export const uid = () => crypto.randomUUID();
export const real = (id: string) => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const messageClock = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
export function clock(at: number) {
  return messageClock.format(at);
}
export function dayLabel(at: number, now: number) {
  const d = new Date(at),
    today = new Date(now);
  if (d.toDateString() === today.toDateString()) return 'Today';
  today.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', now - at < 7 * dayMs ? { weekday: 'long' } : { month: 'short', day: 'numeric' });
}
export function stamp(at: number, now: number) {
  const d = dayLabel(at, now);
  return d === 'Today' ? clock(at) : d;
}
export const duration = (sec: number) =>
  `${Math.floor((sec || 0) / 60)}:${`${Math.floor((sec || 0) % 60)}`.padStart(2, '0')}`;
export function ago(at: number, now: number) {
  let m = Math.floor((now - at) / 60000);
  return m < 1 ? 'Just now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
}
export function preview(m?: Letter) {
  if (!m) return '';
  if (m.ephemeral) return 'Vanish mode';
  if (m.fx === 'Invisible Ink') return 'Invisible Ink';
  if (m.kind === 'once' && m.onceType?.startsWith('instant')) return m.opened ? 'Opened Instant' : 'Instant';
  if (m.kind === 'once')
    return m.opened
      ? 'Opened'
      : m.onceType === 'voice'
        ? 'Listen once'
        : m.onceType === 'text'
          ? 'View once message'
          : 'View once photo';
  if (m.kind === 'audio') return `Voice message · ${duration(m.duration || 0)}`;
  if (m.kind === 'pack') return 'Sticker pack · ' + m.bundle?.name;
  if (m.kind === 'sticker') return m.mini ? 'Custom emoji' : 'Sticker';
  if (m.kind === 'photo') return 'Photo';
  if (m.kind === 'video') return 'Video';
  if (m.kind === 'match') return '🎮 ' + m.text;
  if (m.kind === 'request')
    return m.declined ? 'Request declined' : m.matched ? 'Couple request accepted' : 'Couple request';
  if (m.kind === 'post') return 'Shared a moment';
  if (m.kind === 'poll') return 'Poll: ' + m.text;
  return m.text;
}
export const match = (p: Person, q: string) =>
  `${p.name} ${p.username} ${p.nick || ''}`.toLowerCase().includes(q.trim().toLowerCase().replace(/^@/, ''));
export const blankRoom = (): Room => ({
  letters: [],
  reads: {},
  typing: {},
  drawing: [],
  vanish: false,
  bond: {
    active: false,
    xp: 0,
    miss: 0,
    streak: 0,
    mood: {},
    goals: [],
    memories: [],
    answers: {},
  },
});
export const themes = [
  'Midnight Doodles',
  'Love Rose',
  'Sunset Glow',
  'Ocean Caustics',
  'Midnight Stars',
  'Aurora Dream',
  'My Photo',
  'Vanish',
  'Chalkboard',
  'Neon Arcade',
  'Love Letters',
  'Cherry Kiss',
  'Lavender Haze',
  'After Hours',
  'Paper Hearts',
  'Graphite',
  'Plain',
] as const;
export const typefaces = [
  'Classic',
  'Serif',
  'Mono',
  'Script',
  'Rounded',
  'Poster',
  'Pacifico',
  'Space',
  'Condensed',
  'Hand',
  'Bubble',
  'Orbit',
  'Code',
  'Letter',
] as const;
export const fonts = [
  'Normal',
  'Big',
  'Small',
  'Shake',
  'Ripple',
  'Bloom',
  'Explode',
  'Neon',
  'Orbit',
  'Pulse',
  'Glitch',
  'Frost',
  'Velvet',
  'Glow',
  'Float',
  'Bold',
  'Underline',
  'Strike',
  'Outline',
  'Shadow',
  'Spaced',
  'Italic',
  'Rainbow',
  'Echo',
  'Spark',
  'Clean',
  'Retro',
  'Candy',
  'Mark',
  'Wave',
];
export const bubbleEffects = ['Slam', 'Loud', 'Gentle', 'Invisible Ink'];
export const screenEffects = [
  'Echo',
  'Spotlight',
  'Balloons',
  'Confetti',
  'Love',
  'Lasers',
  'Fireworks',
  'Celebration',
  'Heartbeat',
];
export const emoji = [
  '😂',
  '🥹',
  '🥰',
  '😍',
  '😭',
  '😘',
  '🔥',
  '🥳',
  '🙌',
  '💯',
  '😮',
  '😎',
  '😊',
  '💀',
  '🤍',
  '🤗',
  '🙏',
  '🥺',
  '✨',
  '👀',
  '👋',
  '😆',
  '💋',
  '🫶',
];
export function trigger(s: string) {
  if (/happy birthday/i.test(s)) return 'Balloons';
  if (/congrats|congratulations/i.test(s)) return 'Confetti';
  if (/i love you/i.test(s)) return 'Love';
  if (/happy new year/i.test(s)) return 'Fireworks';
  if (/pew pew/i.test(s)) return 'Lasers';
  if (/happy lunar new year/i.test(s)) return 'Celebration';
}
