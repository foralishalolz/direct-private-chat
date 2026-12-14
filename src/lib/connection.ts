import { dayMs, type Bond, type Room } from './model';
import { complete } from './play';

export const loveSignals = ['❤️', '🫂', '💋', '🔥', '✨'] as const;
export type ConnectionCommand =
  | { op: 'closer'; session: string; intent: 'invite' | 'accept' | 'leave' | 'beat'; icon?: string }
  | { op: 'affinity'; pick: number; day: number; attempt: number };
export const touchLifetime = 5 * 60 * 1000;
export const sharedTime = 60 * 1000;
export function activeTouch(b: Bond, now: number) {
  const t = b.touch;
  if (!b.active || !t || t.status === 'ended') return;
  if (t.started && now - t.started >= sharedTime) return;
  if (t.status === 'waiting' && now - t.at >= touchLifetime) return;
  return t;
}
export const duetPrompts = [
  [
    'Where should we escape to?',
    ['🌊', '🌲', '🏔️', '🌆', '🏝️', '🌌'],
    ['The coast', 'A forest', 'The mountains', 'A city', 'An island', 'The stars'],
  ],
  [
    'What should we share tonight?',
    ['🍕', '🍜', '🍣', '🍝', '🥞', '🍰'],
    ['Pizza', 'Ramen', 'Sushi', 'Pasta', 'Pancakes', 'Cake'],
  ],
  [
    'What would make today sweeter?',
    ['🫂', '💌', '🎬', '🌷', '🎧', '☕'],
    ['A big hug', 'A note', 'Movie night', 'Flowers', 'A playlist', 'Coffee'],
  ],
  [
    'Pick a tiny weekend adventure.',
    ['🚲', '🎨', '🎤', '🍿', '🛶', '🧁'],
    ['Bike ride', 'Paint together', 'Karaoke', 'Cinema', 'Paddle out', 'Try baking'],
  ],
  [
    'Pick a feeling for our next date.',
    ['🥰', '🥳', '😌', '🤩', '😂', '🥹'],
    ['Cozy', 'Festive', 'Chill', 'Exciting', 'Silly', 'Tender'],
  ],
] as const;
export function connect(
  room: Room,
  cmd: ConnectionCommand,
  by: string,
  peer: string,
  now: number,
  award: (n: number) => void,
) {
  const b = room.bond;
  if (!b.active) return;
  const day = Math.floor(now / dayMs);
  if (cmd.op === 'affinity') {
    if (cmd.day !== day) return;
    if (!b.affinity || b.affinity.day !== day) b.affinity = { day, pick: {}, attempts: 0, matched: false };
    const game = b.affinity;
    if (game.attempts !== cmd.attempt || game.matched || game.attempts >= 3) return;
    if (cmd.pick === -1) {
      if (Object.keys(game.pick).length === 2) {
        game.pick = {};
        game.attempts++;
      }
      return;
    }
    if (game.pick[by] !== undefined || cmd.pick < 0 || cmd.pick > 5) return;
    game.pick[by] = cmd.pick;
    if (game.pick[peer] !== undefined) {
      game.matched = game.pick[peer] === cmd.pick;
      if (game.matched || game.attempts === 2) {
        award(12);
        if (b.pet) b.pet.coins += 4;
        for (const who of [by, peer]) complete(b, 'play', who, day, award);
      }
    }
    return;
  }
  const existing = activeTouch(b, now);
  if (cmd.intent === 'invite') {
    if (existing || room.letters.some((l) => l.id === cmd.session)) return;
    b.touch = { id: cmd.session, by, at: now, status: 'waiting', beats: {} };
    room.letters.push({
      id: cmd.session,
      by,
      at: now,
      text: 'A moment together',
      kind: 'affection',
      ephemeral: room.vanish,
    });
    room.reads[by] = now;
    return;
  }
  if (!existing || existing.id !== cmd.session) return;
  if (cmd.intent === 'leave') {
    existing.status = 'ended';
    delete existing.last;
    existing.beats = {};
    return;
  }
  if (cmd.intent === 'accept' && existing.by !== by && existing.status === 'waiting') {
    existing.status = 'together';
    existing.started = now;
    return;
  }
  if (
    cmd.intent === 'beat' &&
    existing.status === 'together' &&
    cmd.icon &&
    loveSignals.some((v) => v === cmd.icon)
  ) {
    if (existing.last?.by === by && now - existing.last.at < 240) return;
    existing.beats[by] = (existing.beats[by] || 0) + 1;
    existing.last = { by, at: now, icon: cmd.icon };
  }
}
