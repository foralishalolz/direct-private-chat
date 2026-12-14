import { dayMs, type Pet } from './model';

export const milestones = [
  { xp: 0, title: 'Baby', detail: 'Your first day together' },
  { xp: 32, title: 'Explorer', detail: 'A bigger, bouncier buddy' },
  { xp: 112, title: 'Sidekick', detail: 'A new grown-up look' },
  { xp: 240, title: 'Best friend', detail: 'A shining star aura' },
];
export const gifts = [4, 5, 7, 8, 10, 12, 20];
export const petStage = (xp: number) =>
  Math.max(
    0,
    milestones.findLastIndex((v) => v.xp <= xp),
  );
export const giftValue = (n: number) => gifts[n % gifts.length];
export type PetAction = { op: 'gift'; day: number } | { op: 'hunt'; day: number; stars: number };

export function petReward(pet: Pet, cmd: PetAction, by: string, at: number) {
  const day = Math.floor(at / dayMs);
  if (cmd.day !== day) return;
  if (cmd.op === 'gift') {
    const claimed = (pet.rewards ??= {});
    if (claimed[by]?.day === day) return;
    const n = claimed[by]?.count || 0;
    const cared = Object.values(pet.visits).some((visit) => Math.floor(visit[by] / dayMs) === day);
    if (!cared) return;
    pet.coins += giftValue(n);
    pet.growth += 8;
    claimed[by] = { day, count: n + 1 };
    return `opened gift ${(n % 7) + 1} · +${giftValue(n)} coins`;
  }
  if (!Number.isInteger(cmd.stars) || cmd.stars < 1 || cmd.stars > 12) return;
  const record = (pet.treasure ??= {});
  const best = record[by]?.day === day ? record[by].stars : 0;
  if (cmd.stars <= best) return;
  const gain = cmd.stars - best;
  pet.coins += gain;
  pet.growth += gain;
  record[by] = { day, stars: cmd.stars };
  return `caught ${cmd.stars} stars · +${gain} coins`;
}
