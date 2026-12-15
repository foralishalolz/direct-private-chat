import { connect, type ConnectionCommand } from './connection';
import { complete, play, type PlayAction } from './play';
import {
  blankRoom,
  dayMs,
  type Decoration,
  type Bond,
  type Goal,
  type Letter,
  type Party,
  type Room,
  type Stroke,
} from './model';

export type Action =
  | ConnectionCommand
  | PlayAction
  | { op: 'appearance'; look: NonNullable<Bond['appearance']> }
  | { op: 'send'; message: Letter }
  | { op: 'read' | 'leave' | 'typing' | 'beat' | 'miss' | 'clearInk' | 'clear' }
  | { op: 'edit' | 'react'; id: string; text: string }
  | { op: 'decorate'; id: string; mark: Omit<Decoration, 'by'> }
  | { op: 'peel'; id: string; markId: string }
  | { op: 'vote'; id: string; choice: number }
  | { op: 'open' | 'undo' | 'removeStroke' | 'decline'; id: string }
  | { op: 'couple' | 'vanish'; on: boolean }
  | { op: 'stroke'; stroke: Stroke }
  | { op: 'award'; points: number }
  | { op: 'goal'; goal: Goal; remove?: boolean }
  | { op: 'memory'; memory: Bond['memories'][number]; remove?: boolean }
  | { op: 'mood' | 'answer' | 'emoji'; text: string }
  | { op: 'party'; party: Party }
  | { op: 'move'; index: number }
  | { op: 'choice'; round: number; choice: number };

export const winLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export function winner(board: string[]) {
  const line = winLines.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  return line ? board[line[0]] : board.every(Boolean) ? 'tie' : '';
}

// Same deterministic mutations for optimistic updates, local conversations and locked database rows.
export function apply(room: Room, action: Action, by: string, peer: string, now: number, network = false) {
  const b = room.bond,
    today = Math.floor(now / dayMs);
  const award = (points: number) => {
    b.xp = Math.max(0, b.xp + points);
    if (today !== b.lastDay) {
      b.streak = b.lastDay === today - 1 ? b.streak + 1 : 1;
      b.lastDay = today;
    }
  };
  const m = 'id' in action ? room.letters.find((l) => l.id === action.id) : undefined;
  switch (action.op) {
    case 'appearance':
      if (b.active) b.appearance = action.look;
      return;
    case 'send': {
      const msg = { ...action.message, by, at: now, ephemeral: room.vanish };
      if (room.letters.some((l) => l.id === msg.id)) return;
      if (msg.kind === 'affection' || msg.kind === 'match') return;
      if (['invite', 'game', 'pulse'].includes(msg.kind || '') && !b.active) return;
      if (msg.kind === 'request') {
        if (b.active || room.letters.some((l) => l.kind === 'request' && !l.declined)) return;
        msg.ephemeral = false;
      }
      room.letters.push(msg);
      room.reads[by] = now;
      room.typing[by] = 0;
      if (b.active) award(1);
      return;
    }
    case 'read':
      room.reads[by] = now;
      return;
    case 'typing':
      room.typing[by] = now + 4000;
      return;
    case 'edit':
      if (m?.by === by && !m.kind) {
        m.text = action.text;
        m.edited = true;
      }
      return;
    case 'decorate':
      if (m && m.kind !== 'once') {
        const marks = m.decorations ?? [];
        if (marks.some((v) => v.id === action.mark.id && v.by !== by)) return;
        const own = marks.filter((v) => v.by === by && v.id !== action.mark.id);
        m.decorations = [...marks.filter((v) => v.by !== by), ...own.slice(-3), { ...action.mark, by }];
      }
      return;
    case 'peel':
      if (m?.decorations) m.decorations = m.decorations.filter((v) => v.id !== action.markId || v.by !== by);
      return;
    case 'react':
      if (m) {
        m.reactions ??= {};
        if (m.reactions[by] === action.text || !action.text) delete m.reactions[by];
        else m.reactions[by] = action.text;
      }
      return;
    case 'open':
      if (m?.kind === 'once' && (!network || m.by !== by)) {
        m.opened = true;
        delete m.url;
        delete m.captionUrl;
      }
      return;
    case 'vote':
      if (m?.kind === 'poll' && m.options?.[action.choice]) {
        m.votes ??= {};
        if (m.votes[by] === action.choice) delete m.votes[by];
        else m.votes[by] = action.choice;
      }
      return;
    case 'undo':
      if (m?.kind === 'affection' && m.by === by && b.touch?.id === m.id) delete b.touch;
      if (m?.by === by && m.kind === 'match' && m.url) {
        const match = Object.values(room.matches || {}).find((v) => v?.id === m.id);
        if (match?.status === 'waiting') match.status = 'canceled';
      }
      if (m?.by === by) room.letters = room.letters.filter((l) => l.id !== action.id);
      return;
    case 'clear': {
      delete b.touch;
      if (!network) {
        room.letters = [];
        return;
      }
      room.letters = room.letters.filter((l) => l.kind !== 'request');
      room.cleared ??= {};
      room.cleared[by] = now;
      // Release history that both participants have discarded.
      const cutoff = Math.min(room.cleared[peer] || 0, now);
      room.letters = room.letters.filter((l) => l.at > cutoff);
      return;
    }
    case 'decline':
      if (m?.kind === 'request' && m.by !== by) m.declined = true;
      return;
    case 'vanish':
      room.vanish = action.on;
      if (!action.on) room.letters = room.letters.filter((l) => !l.ephemeral);
      return;
    case 'leave':
      room.typing[by] = 0;
      room.letters = room.letters.filter(
        (l) => !l.ephemeral || (network && l.by === by && (room.reads[peer] || 0) < l.at),
      );
      return;
    case 'couple': {
      if (action.on) {
        if (
          b.active ||
          !room.letters.some(
            (l) => l.kind === 'request' && l.by === peer && !l.declined && l.at > (room.cleared?.[by] || 0),
          )
        )
          return;
        b.active = true;
        b.togetherSince = now;
        room.letters = room.letters.filter((l) => l.kind !== 'request');
        award(5);
      } else if (b.active) {
        // Disconnect immediately for both people. A later match starts with a new, empty space.
        room.bond = blankRoom().bond;
        room.letters = room.letters.filter(
          (l) => !['request', 'invite', 'pulse', 'game', 'affection'].includes(l.kind || ''),
        );
      }
      return;
    }
    case 'stroke': {
      const existing = room.drawing.find((s) => s.id === action.stroke.id);
      if (existing?.by && existing.by !== by) return;
      const path = { ...action.stroke, by };
      room.drawing = [...room.drawing.filter((s) => s.id !== path.id).slice(-79), path];
      complete(b, 'art', by, today, award);
      return;
    }
    case 'removeStroke':
      room.drawing = room.drawing.filter((s) => s.id !== action.id || (!!s.by && s.by !== by));
      return;
    case 'clearInk':
      room.drawing = [];
      return;
  }
  if (!b.active) return;
  switch (action.op) {
    case 'closer':
    case 'affinity':
      connect(room, action, by, peer, now, award);
      return;
    case 'award':
      award(action.points);
      complete(b, 'play', by, today, award);
      return;
    case 'goal': {
      const i = b.goals.findIndex((g) => g.id === action.goal.id);
      if (action.remove) {
        if (i !== -1) b.goals.splice(i, 1);
      } else if (i === -1) b.goals.push(action.goal);
      else {
        if (action.goal.done !== b.goals[i].done) award(action.goal.done ? 20 : -20);
        b.goals[i] = action.goal;
      }
      return;
    }
    case 'memory':
      b.memories = b.memories.filter((v) => v.id !== action.memory.id);
      if (!action.remove) {
        b.memories.unshift(action.memory);
        award(5);
      }
      return;
    case 'miss':
      b.miss++;
      b.pulse = { at: now, by };
      award(3);
      return;
    case 'beat':
      b.pulse = { at: now, by };
      return;
    case 'mood':
      b.mood[by] = action.text;
      complete(b, 'checkin', by, today, award);
      return;
    case 'answer':
      if (b.answers[by]?.day !== today) award(10);
      if (b.answers[by]?.day !== today) b.answers[by] = { text: action.text, day: today };
      complete(b, 'prompt', by, today, award);
      return;
    case 'party':
      b.party = { ...action.party, by, at: now };
      if (action.party.playing) complete(b, 'time', by, today, award);
      return;
    case 'emoji':
      b.emote = { at: now, icon: action.text, by };
      return;
    case 'choice': {
      const g = (b.preferenceGame ??= { round: 0, votes: {} });
      if (g.round !== action.round) return;
      if (action.choice === -1) {
        g.round++;
        g.votes = {};
        return;
      }
      if (g.votes[by] !== undefined) return;
      g.votes[by] = action.choice;
      if (Object.keys(g.votes).length === 2) {
        award(5);
        complete(b, 'play', by, today, award);
        complete(b, 'play', peer, today, award);
      }
      return;
    }
    case 'move': {
      const board = b.board?.length === 9 ? b.board : Array<string>(9).fill('');
      if (action.index === -1) {
        b.board = Array<string>(9).fill('');
        return;
      }
      if (
        board[action.index] ||
        winner(board) ||
        board.filter((c) => c === by).length > board.filter((c) => c === peer).length
      )
        return;
      board[action.index] = by;
      b.board = board;
      if (winner(board)) {
        award(15);
        complete(b, 'play', by, today, award);
        complete(b, 'play', peer, today, award);
      }
      return;
    }
    case 'record':
    case 'gift':
    case 'hunt':
    case 'adopt':
    case 'petName':
    case 'care':
    case 'outfit':
    case 'scene':
    case 'ritual':
    case 'pairs':
    case 'quiz':
      play(b, action, by, now, award);
      return;
  }
}
