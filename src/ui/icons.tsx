import {
  Flame,
  ArrowUp,
  Plus,
  Smile,
  UserRoundPlus,
  Bell,
  BellOff,
  Trash2,
  Gamepad2,
  ListFilter,
  SquarePen,
  Moon,
  Search,
  Mic,
  MessageCircle,
  GalleryVerticalEnd,
  Phone,
  CircleUserRound,
  AudioLines,
  Heart,
  ChevronLeft,
  ChevronRight,
  Send,
  MessageSquare,
  Ellipsis,
  type LucideIcon,
} from 'lucide-react';

const glyphs: Record<string, LucideIcon> = {
  flame: Flame,
  arrowUp: ArrowUp,
  plus: Plus,
  more: Ellipsis,
  smile: Smile,
  addPerson: UserRoundPlus,
  notification: Bell,
  silent: BellOff,
  trash: Trash2,
  playpad: Gamepad2,
  filter: ListFilter,
  compose: SquarePen,
  moon: Moon,
  search: Search,
  mic: Mic,
  Messages: MessageCircle,
  Moments: GalleryVerticalEnd,
  Phone,
  Profile: CircleUserRound,
  wave: AudioLines,
  heart: Heart,
  back: ChevronLeft,
  right: ChevronRight,
  share: Send,
  comment: MessageSquare,
};
export function Icon({ name, size = 24, className = '' }: { name: string; size?: number; className?: string }) {
  const Glyph = glyphs[name];
  if (!Glyph) return null;
  return (
    <Glyph
      className={'app-glyph ' + className}
      size={size}
      strokeWidth={name === 'back' || name === 'right' ? 2.25 : 1.85}
      fill={name === 'heart' ? 'currentColor' : 'none'}
      aria-hidden="true"
    />
  );
}
export const Bin = ({ size = 21, className = '' }: { size?: number; className?: string }) => (
  <Icon name="trash" size={size} className={className} />
);
export const AlertIcon = ({ size = 22, muted = false }: { size?: number; muted?: boolean }) => (
  <Icon name={muted ? 'silent' : 'notification'} size={size} />
);
