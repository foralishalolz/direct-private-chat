import type { Letter, Room } from '@/lib/model';

export function messageStatus(m: Letter, room: Room, peer: string) {
  if (m.failed) return 'Not sent';
  if (m.sending) return 'Sending…';
  if ((room.reads[peer] || 0) >= m.at) return 'Read';
  if ((room.delivered?.[peer] || 0) >= m.at) return 'Delivered';
  return 'Sent';
}
