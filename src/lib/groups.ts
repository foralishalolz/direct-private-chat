export const groupIcons = [
  '💬',
  '✨',
  '🪐',
  '🍒',
  '🧋',
  '🐈',
  '⚽',
  '🎮',
  '📚',
  '🎧',
  '🦋',
  '🌙',
  '🌷',
  '💜',
  '🧸',
  '🌊',
  '☕',
  '🎬',
  '🚀',
  '🍕',
  '🎵',
  '🏡',
  '🌈',
  '💎',
  '👥',
] as const;
export const reactions = ['❤️', '😂', '👍', '🔥', '😢', '👀'] as const;
export type Role = 'owner' | 'admin' | 'member' | 'invited';
export type Group = {
  id: string;
  title: string;
  description: string;
  icon: string;
  announcements: boolean;
  role: Role;
  muted: boolean;
  count: number;
  unread: number;
  last?: string;
  lastAt?: number;
  lastMine?: boolean | null;
};
export type Member = { id: string; name: string; username: string; role: Role };
export type Post = {
  id: string;
  body: string;
  video?: string;
  author: string;
  sent: number;
  edited: boolean;
  pinned: boolean;
  reply?: string;
  placements?: import('./stickers').Placements;
  reactions: Record<string, string>;
  poll?: { options: string[]; votes: Record<string, number> };
};
export type GroupDetail = {
  group: Group;
  members: Member[];
  messages: Post[];
  pins: Post[];
  more: boolean;
};
