import { rpc } from "@/lib/supabase";
export type Member = {
  id: string;
  seat: number;
  name: string;
  wins: number;
  read: string | null;
};
export type Msg = {
  id: string;
  sender_id: string;
  body: string;
  quote?: string;
  created_at: string;
  reactions: string[];
  pending?: boolean;
  reply_to?: string;
};
export type Note = {
  id: string;
  author_id: string;
  body: string;
  color: number;
  pinned: boolean;
};
export type Room = {
  id: string;
  rev: number;
  code?: string;
  seat: number;
  typing: boolean;
  receipts: boolean;
  members: Member[];
  messages: Msg[];
  notes: Note[];
  pace: number;
  today: number;
  total: number;
  lastPulse?: { id: string; sender_id: string };
  coins: number;
  xp: number;
  pet: string;
  gear: string[];
  wear: string;
  fed: string;
  hugged: string;
  played: string;
  game: string;
  turn: number;
  board: string;
  winner: number;
  stars: number;
  round_id: string;
};
export type Action = (
  op: string,
  p?: Record<string, unknown>,
) => Promise<boolean>;
export const request = (op: string, p = {}) => rpc<Room>("together", { op, p });
export function feedback(kind = "tap") {
  navigator.vibrate?.(kind === "pulse" ? [35, 70, 48] : 9);
}
let audio: AudioContext | undefined;
export function chime() {
  try {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume();
    for (const [freq, delay] of [
      [659, 0],
      [988, 0.09],
    ]) {
      const osc = ctx.createOscillator(),
        volume = ctx.createGain(),
        t = ctx.currentTime + delay;
      osc.frequency.value = freq;
      osc.connect(volume).connect(ctx.destination);
      volume.gain.setValueAtTime(0.035, t);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  } catch {}
}
