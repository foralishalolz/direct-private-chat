import { petReward, type PetAction } from './pet-care';
import { dayMs, type PetSpecies, type Bond, type Care, type Pet } from './model';

export const creatures = [
  { species: 'puppy', name: 'Pip', action: 'Chase a ball' },
  { species: 'kitten', name: 'Miso', action: 'Chase a ribbon' },
  { species: 'bunny', name: 'Mochi', action: 'Hop together' },
] as const;
export const companions = ['Feed', 'Play', 'Cuddle', 'Rest'] as const;
export const wearables = [
  { title: 'Natural', icon: '', cost: 0 },
  { title: 'Garden bloom', icon: '🌸', cost: 8 },
  { title: 'Sunny sprout', icon: '🌱', cost: 14 },
  { title: 'Party time', icon: '🥳', cost: 18 },
  { title: 'Royal', icon: '👑', cost: 22 },
  { title: 'A little love', icon: '💕', cost: 26 },
  { title: 'Strawberry', icon: '🍓', cost: 30 },
  { title: 'Snowflake', icon: '❄️', cost: 32 },
  { title: 'Star catcher', icon: '🌟', cost: 40 },
];
export const quizPrompts = [
  ['Who’s more likely to plan a surprise?', 'You', 'Partner'],
  ['Which would we pick for a rainy day?', 'Bake something', 'Movie marathon'],
  ['Who takes the longest to say goodbye?', 'You', 'Partner'],
  ['Pick a spontaneous mini date.', 'Try a new café', 'Explore a new street'],
  ['Who’s more likely to start dancing in the kitchen?', 'You', 'Partner'],
  ['Which memory should we make next?', 'A sunrise picnic', 'A starlit drive'],
  ['Who is the better gift detective?', 'You', 'Partner'],
  ['What sounds better after a busy week?', 'A quiet night in', 'A night out'],
  ['Who’s better at making the other laugh?', 'You', 'Partner'],
  ['Choose our soundtrack.', 'Slow and cozy', 'Upbeat and loud'],
  ['Who is the last to fall asleep?', 'You', 'Partner'],
  ['What do we need more of this week?', 'Time outside', 'Time to talk'],
];
export const tileIcons = ['🌷', '🌙', '🍒', '🦋', '💖', '🍓', '🌈', '🐳'];
export function deal(seed: number) {
  const cards = [...tileIcons, ...tileIcons];
  let k = seed;
  for (let i = cards.length - 1; i > 0; i--) {
    k = (Math.imul(k, 1664525) + 1013904223) >>> 0;
    const j = k % (i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
export const ideas = [
  'Name one little thing you noticed and appreciated today.',
  'Tell each other about a song that reminds you of home.',
  'Pick a 15-minute, phone-free date for this week.',
  'Ask: do you need comfort, solutions, or a little space?',
  'Share a moment from this week you’d love to replay.',
  'Take a photo of something that made you think of them.',
  'Choose one chore you can make easier for one another.',
  'Each share something you’re looking forward to.',
  'Find one new place nearby you could explore together.',
  'Thank your partner for something you usually take for granted.',
  'Share one boundary that makes your day feel calmer.',
  'Leave a 10-second good-morning voice note for tomorrow.',
  'Ask your partner to teach you something they enjoy.',
  'Make a three-song playlist for your next walk.',
];
export type Quest = 'care' | 'checkin' | 'play' | 'prompt' | 'kindness' | 'time' | 'art';
export function quests(
  day: number,
): { id: Quest; title: string; icon: string; page: string; hint: string }[] {
  const rituals: { id: Quest; title: string; icon: string; page: string; hint: string }[] = [
    {
      id: 'checkin',
      title: 'Mood check-in',
      icon: '💭',
      page: 'Mood',
      hint: 'Share how you’re feeling, without needing to explain.',
    },
    {
      id: 'prompt',
      title: 'Ask each other',
      icon: '💌',
      page: 'Daily Question',
      hint: 'Write a private answer and discover theirs.',
    },
    {
      id: 'play',
      title: 'Play a round',
      icon: '🎲',
      page: 'Play',
      hint: 'Complete a round or find a matching pair.',
    },
    {
      id: 'art',
      title: 'Make a doodle',
      icon: '🎨',
      page: 'Live Draw',
      hint: 'Leave a little drawing over your chat.',
    },
    {
      id: 'time',
      title: 'Slow down together',
      icon: '🎧',
      page: 'Watch Together',
      hint: 'Start a song or video you can share.',
    },
  ];
  return [
    {
      id: 'care',
      title: 'Care for your pet',
      icon: '🐾',
      page: 'Our Pet',
      hint: 'Feed, play, cuddle or tuck your pet in.',
    },
    rituals[day % rituals.length],
    rituals[(day + 2) % rituals.length],
    { id: 'kindness', title: 'A little kindness', icon: '💛', page: '', hint: ideas[day % ideas.length] },
  ];
}
export type PlayAction =
  | PetAction
  | { op: 'record'; mode: number; score: number }
  | { op: 'adopt'; species: PetSpecies; name: string }
  | { op: 'petName'; name: string }
  | { op: 'care'; care: Care }
  | { op: 'outfit'; index: number }
  | { op: 'scene'; index: number }
  | { op: 'ritual'; day: number }
  | { op: 'pairs'; seed: number; index: number }
  | { op: 'quiz'; round: number; vote: number };
export const dailyFor = (b: Bond, day: number) =>
  b.daily?.day === day ? b.daily : { day, awarded: [] as string[], done: {} as Record<string, string[]> };
export function complete(b: Bond, kind: Quest, by: string, day: number, award: (n: number) => void) {
  if (!b.active) return;
  const d = (b.daily = dailyFor(b, day));
  const done = (d.done[kind] ??= []);
  if (done.includes(by)) return;
  done.push(by);
  if (!quests(day).some((q) => q.id === kind)) return;
  award(5);
  if (b.pet) b.pet.coins += 2;
  if (done.length === 2 && !d.awarded.includes(kind)) {
    d.awarded.push(kind);
    award(10);
    if (b.pet) b.pet.coins += 4;
  }
}
export function createPet(species: PetSpecies, name: string, now: number): Pet {
  return {
    species,
    name,
    born: now,
    growth: 0,
    coins: 10,
    scene: 0,
    hat: 0,
    owned: [0],
    mood: 'Cuddle',
    visits: {},
    log: [],
  };
}
export function play(b: Bond, cmd: PlayAction, by: string, now: number, award: (n: number) => void) {
  if (!b.active) return;
  const day = Math.floor(now / dayMs),
    pet = b.pet;
  const finish = (q: Quest) => complete(b, q, by, day, award);
  function log(detail: string) {
    if (b.pet) b.pet.log = [{ detail, by, at: now }, ...b.pet.log].slice(0, 18);
  }
  switch (cmd.op) {
    case 'record': {
      const records = (b.records ??= {});
      const scores = (records[cmd.mode] ??= {});
      if (cmd.score > (scores[by] || 0)) scores[by] = cmd.score;
      if (cmd.score > 0) finish('play');
      return;
    }
    case 'gift':
    case 'hunt': {
      if (!pet) return;
      const detail = petReward(pet, cmd, by, now);
      if (detail) {
        log(detail);
        if (cmd.op === 'hunt') finish('play');
      }
      return;
    }
    case 'adopt':
      if (!pet) {
        b.pet = createPet(cmd.species, cmd.name, now);
        log('welcomed ' + cmd.name);
        award(10);
      }
      return;
    case 'petName':
      if (pet && cmd.name !== pet.name) {
        pet.name = cmd.name;
        log('chose the name ' + cmd.name);
      }
      return;
    case 'care': {
      if (!pet) return;
      const care = cmd.care,
        visits = (pet.visits[care] ??= {});
      if (visits[by] && now - visits[by] < 3000) return;
      const fresh = visits[by] === undefined || Math.floor(visits[by] / dayMs) !== day;
      const paired =
        fresh && Object.entries(visits).some(([id, t]) => id !== by && Math.floor(t / dayMs) === day);
      visits[by] = now;
      pet.mood = care;
      if (fresh) {
        pet.growth += paired ? 16 : 8;
        pet.coins += paired ? 5 : 2;
        award(paired ? 8 : 3);
      }
      log(
        {
          Feed: 'shared a snack',
          Cuddle: 'gave a cuddle',
          Rest: 'tucked in for a nap',
          Play: 'played together',
        }[care] + (paired ? ' · team bonus!' : ''),
      );
      finish('care');
      return;
    }
    case 'outfit': {
      const item = wearables[cmd.index];
      if (!item || !pet) return;
      if (!pet.owned.includes(cmd.index)) {
        if (pet.coins < item.cost) return;
        pet.coins -= item.cost;
        pet.owned.push(cmd.index);
        log('unlocked ' + item.title);
      }
      pet.hat = cmd.index;
      return;
    }
    case 'scene':
      if (pet) pet.scene = cmd.index;
      return;
    case 'ritual':
      if (cmd.day === day) finish('kindness');
      return;
    case 'pairs': {
      const p = b.pairs;
      if (cmd.index === -1) {
        if (!p || p.found.length === 16)
          b.pairs = { seed: cmd.seed, found: [], flipped: [], moves: 0, at: now, by };
        return;
      }
      if (!p || p.seed !== cmd.seed || p.found.includes(cmd.index)) return;
      if (p.flipped.length === 2) {
        if (now - p.at < 800) return;
        p.flipped = [];
      }
      if (p.flipped.includes(cmd.index)) return;
      p.flipped.push(cmd.index);
      p.by = by;
      p.at = now;
      if (p.flipped.length === 2) {
        p.moves++;
        const [i, j] = p.flipped,
          icons = deal(p.seed);
        if (icons[i] === icons[j]) {
          p.found.push(i, j);
          p.flipped = [];
          award(p.found.length === 16 ? 15 : 2);
          finish('play');
        }
      }
      return;
    }
    case 'quiz': {
      const quiz = (b.quiz ??= { question: day % quizPrompts.length, votes: {}, round: 0, matches: 0 });
      if (quiz.round !== cmd.round) return;
      if (cmd.vote === -1) {
        if (Object.keys(quiz.votes).length === 2) {
          quiz.round++;
          quiz.votes = {};
          quiz.question = (quiz.question + 1) % quizPrompts.length;
        }
        return;
      }
      if (quiz.votes[by] !== undefined) return;
      quiz.votes[by] = cmd.vote;
      const all = Object.values(quiz.votes);
      if (all.length === 2) {
        if (all[0] === all[1]) quiz.matches++;
        award(6);
        for (const key of Object.keys(quiz.votes)) complete(b, 'play', key, day, award);
      }
      return;
    }
  }
}
