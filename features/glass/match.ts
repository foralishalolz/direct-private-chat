// A direct conversation can host one resumable table of each type.
export const titles = {
  line:'Starline', light:'Last Light', chess: 'Chess',
  ludo: 'Ludo',
  four: 'Four in a Row',
  grid: 'Tic Tac Toe',
  flip: 'Reversi',
  boxes: 'Dots & Boxes',
} as const;
export type GameKey = keyof typeof titles;
export const gameKeys = Object.keys(titles) as GameKey[];
export const isGame = (s?: string): s is GameKey => !!s && Object.hasOwn(titles, s);
export const rules: Record<GameKey, string> = {
  line:'Connect three across, down or diagonally on a four-by-four sky.',light:'Take one, two or three lights. Leave the final light to your opponent.',
  chess:
    'White goes first. Tap a piece, then a highlighted square. You can castle, capture en passant and choose a promotion. Checkmate wins. A stalemate or repeated position is a draw.',
  ludo: 'Bring all four pieces home first. You start with one in play. Roll a six to release a new piece, or advance a piece already out. Sixes and captures give another roll. Stars and starts are safe. Finish each piece with an exact roll.',
  four: 'Tap a column to drop your disc. Line up four discs horizontally, vertically or diagonally before your friend does.',
  grid: 'Take turns placing marks. Make a line of three in any direction before the other player.',
  flip: 'Place a disc on a marked square to trap the other color between your discs. All the discs in between flip to your side. Turns with no moves are skipped. The most discs at the end wins.',
  boxes:
    'Take turns joining a pair of dots. Complete a square to claim it and keep your turn. When all nine squares are filled, the most squares wins.',
};
export const taglines: Record<GameKey, string> = {
  line:'Link three', light:'Leave the last star',chess: 'Classic strategy',
  ludo: 'Race home',
  four: 'Drop & connect',
  grid: 'Quick match',
  flip: 'Flip the board',
  boxes: 'Claim the squares',
};
export type Match = {
  id: string;
  game: GameKey;
  version: number;
  players: [string, string];
  turn: 0 | 1;
  status: 'waiting' | 'live' | 'finished' | 'declined' | 'canceled';
  at: number;
  cells: number[];
  moves: string[];
  note?: string;
  winner?: string;
  line?: number[];
  fen?: string;
  die?: number;
  lastRoll?: number;
  positions?: string[];
};
export type ArenaAction = {
  op: 'arcade';
  game: GameKey;
  round: string;
  version: number;
  command: 'invite' | 'accept' | 'decline' | 'cancel' | 'move' | 'roll' | 'resign';
  value?: string;
};
export type ArenaTarget = { peer?: string; game?: GameKey; mode?: 'solo' | 'local' };
export const isOngoing = (m?: Match) => m?.status === 'live' || m?.status === 'waiting';
export const other = (n: 0 | 1): 0 | 1 => (n ? 0 : 1);
export function matchStatus(m: Match, me: string, opponent: string) {
  if (m.status === 'waiting') return m.players[0] === me ? 'Invitation sent' : 'Your invitation';
  if (m.status === 'finished') return m.winner ? (m.winner === me ? 'You won' : opponent + ' won') : 'Draw';
  if (m.status === 'canceled') return 'Canceled';
  if (m.status === 'declined') return 'Declined';
  return m.players[m.turn] === me ? 'Your turn' : opponent + '’s turn';
}
