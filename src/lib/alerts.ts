import { type Desk, type AlertKind, type Room, preview } from './model';
import { isGame, matchStatus, type GameKey } from './match';
export type Notice = {
  key: string;
  at: number;
  peer: string;
  category: AlertKind;
  label: string;
  game?: GameKey;
};
export function alerts(
  desk: Desk,
  rooms: Record<string, Room>,
  me: string,
  examples: boolean,
  visible: Set<string>,
) {
  const list: Notice[] = [];
  for (const [peer, r] of Object.entries(rooms)) {
    if (
      !visible.has(peer) ||
      desk.prefs[peer]?.muted ||
      (desk.prefs[peer]?.folder && desk.prefs[peer].folder !== 'Messages')
    )
      continue;
    for (const m of r.letters.slice(-36)) {
      if (m.by === me || m.ephemeral || m.kind === 'match') continue;
      const pair = ['game', 'pulse', 'affection', 'invite', 'request'].includes(m.kind || '');
      if (pair && !r.bond.active && m.kind !== 'request') continue;
      list.push({
        key: 'n' + m.id,
        at: m.at,
        peer,
        category: pair ? 'Together' : 'Messages',
        label: preview(m),
      });
    }
    for (const game of Object.values(r.matches || {}))
      if (
        game &&
        isGame(game.game) &&
        (game.status === 'live' ||
          (game.status === 'waiting' && game.players[0] !== me) ||
          game.status === 'finished')
      ) {
        list.push({
          key: 'g' + game.id + '-' + game.version,
          at: game.at,
          peer,
          category: 'Games',
          game: game.game,
          label: game.status === 'waiting' ? 'Invited you to play' : matchStatus(game, me, 'Opponent'),
        });
      }
    const pet = r.bond.pet;
    if (r.bond.active && pet?.log[0]?.by === peer)
      list.push({
        key: 'p' + pet.log[0].at,
        at: pet.log[0].at,
        category: 'Together',
        peer,
        label: pet.name + ' · ' + pet.log[0].detail,
      });
  }
  for (const c of desk.calls)
    if (
      c.type === 'missed' &&
      !desk.prefs[c.person]?.muted &&
      (!desk.prefs[c.person]?.folder || desk.prefs[c.person].folder === 'Messages') &&
      visible.has(c.person) &&
      (examples || c.person.length === 36)
    )
      list.push({ key: 'c' + c.id, at: c.at, peer: c.person, category: 'Calls', label: 'Missed voice call' });
  const dismissed = new Set(desk.dismissed || []);
  return list
    .filter((n) => !dismissed.has(n.key) && desk.notices?.[n.category] !== false)
    .sort((a, b) => b.at - a.at)
    .slice(0, 60);
}
