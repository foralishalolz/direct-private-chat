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
  SquarePen,
  Moon,
  Search,
  Mic,
  AudioLines,
  Heart,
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
  compose: SquarePen,
  moon: Moon,
  search: Search,
  mic: Mic,
  wave: AudioLines,
  heart: Heart,
  share: Send,
  comment: MessageSquare,
};
const symbols: Record<string, React.ReactNode> = {
  Messages: (
    <path d="M12 3.35C6 3.35 1.9 6.84 1.9 11.74c0 2.75 1.42 5.03 3.87 6.52-.14 1.12-.72 2.27-1.79 3.06 1.77.04 3.67-.55 5.08-1.5.98.21 1.94.3 2.94.3 5.9 0 10.1-3.54 10.1-8.38S17.9 3.35 12 3.35Z" />
  ),
  Moments: (
    <>
      <rect x="2.4" y="6.2" width="19.2" height="15.1" rx="4.4" />
      <path d="M5.6 2.7h12.8 M3 17l4.5-4.5a1.7 1.7 0 0 1 2.4 0l3.6 3.6 1.6-1.6a1.7 1.7 0 0 1 2.4 0l3.5 3.5" />
      <circle cx="16.6" cy="10.45" r="1.25" fill="currentColor" stroke="none" />
    </>
  ),
  Profile: (
    <>
      <circle cx="12" cy="12" r="9.8" />
      <circle cx="12" cy="9.2" r="3.45" className="person-fill" />
      <path d="M5.1 18.8c1.2-2.5 3.36-3.86 6.9-3.86 3.54 0 5.7 1.36 6.9 3.86" />
    </>
  ),
  filter: <path d="M2.7 6.4h18.6M5.3 12h13.4M8 17.6h8" />,
  back: <path d="m15.6 3.6-8.4 8.4 8.4 8.4" />,
  right: <path d="m8.4 3.6 8.4 8.4-8.4 8.4" />,
  Phone: (
    <path d="M5.74 2.39c.87-.44 1.76-.1 2.23.68l2.17 3.79c.44.78.36 1.48-.29 2.11l-1.3 1.26c-.51.45-.47 1.01-.18 1.51a15.08 15.08 0 0 0 3.89 3.88c.49.3 1.04.32 1.5-.17l1.26-1.3c.64-.65 1.35-.73 2.12-.28l3.79 2.17c.8.47 1.12 1.38.67 2.22-.99 2.19-2.51 3.66-4.75 3.5C10.23 21.12 2.88 13.77 2.24 7.14 2.08 4.9 3.56 3.38 5.74 2.39Z" />
  ),
};
export function Icon({ name, size = 24, className = '' }: { name: string; size?: number; className?: string }) {
  const Glyph = glyphs[name];
  const line = name === 'back' || name === 'right' ? 2.4 : 1.88;
  if (symbols[name])
    return (
      <svg
        className={'app-glyph symbol-' + name + ' ' + className}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={line}
        aria-hidden
      >
        {symbols[name]}
      </svg>
    );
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
