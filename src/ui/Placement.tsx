import { useState, type PointerEvent } from 'react';
import { Shuffle, Trash2 } from 'lucide-react';
import { preview, type Letter } from '@/lib/model';
import { expressions } from '@/lib/expressions';
import { pack, type Placement, type Placements } from '@/lib/stickers';
import { useApp } from './store';
import { Sheet } from './UI';
import { Picture } from './Picture';
import { EmojiBoard } from './EmojiBoard';
import { RichEmoji, Stamp } from './GlassEmoji';
import './placement.css';

const choices = [...expressions.map((e) => e.glyph), ...Object.keys(pack)];
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export function PlacedStickers({ items }: { items?: Placements }) {
  if (!items || !Object.keys(items).length) return null;
  return (
    <span className="placed-stickers" aria-label="Stickers">
      {Object.entries(items).map(([key, { value, x, y }]) => (
        <span className="sticker-on" key={key} style={{ left: x + '%', top: y + '%' }}>
          <Stamp value={value} />
        </span>
      ))}
    </span>
  );
}

export function PlacementSheet({
  items,
  text,
  photo,
  close,
  post,
  group = false,
}: {
  items?: Placements;
  text: string;
  photo?: string;
  close: () => void;
  post: (placement: Placement | null) => void | Promise<boolean>;
  group?: boolean;
}) {
  const { user, buzz } = useApp();
  const own = items?.[user.id];
  const [stamp, set] = useState<Placement>(
    () =>
      own || {
        value: choices[Math.floor(Math.random() * choices.length)],
        x: Object.keys(items || {}).length % 2 ? 0 : 100,
        y: 0,
      },
  );
  const [saving, wait] = useState(false);
  function move(e: PointerEvent<HTMLDivElement>) {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    set((current) => ({
      ...current,
      x: clamp((100 * (e.clientX - left)) / width),
      y: clamp((100 * (e.clientY - top)) / height),
    }));
  }
  function choose(value: string) {
    if (value) set((current) => ({ ...current, value }));
  }
  async function save(next: Placement | null) {
    if (saving) return;
    wait(true);
    try {
      if ((await post(next)) !== false) {
        buzz(12);
        close();
      }
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title="Place sticker" close={close} className="stamp-sheet reaction-sheet placement-sheet" guardOpeningClick>
      <div className="placement-preview">
        <div
          className={'placement-target' + (photo ? ' with-photo' : '')}
          tabIndex={0}
          aria-label="Position sticker with a tap, drag or arrow keys"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
          }}
          onKeyDown={(e) => {
            const dx = e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0;
            const dy = e.key === 'ArrowUp' ? -5 : e.key === 'ArrowDown' ? 5 : 0;
            if (!dx && !dy) return;
            e.preventDefault();
            set({ ...stamp, x: clamp(stamp.x + dx), y: clamp(stamp.y + dy) });
          }}
        >
          {photo ? (
            <Picture src={photo} />
          ) : (
            <span className="placement-text">
              <RichEmoji text={text} />
            </span>
          )}
          <PlacedStickers items={{ ...items, [user.id]: stamp }} />
        </div>
      </div>
      <p className="place-hint">Drag to position · Visible in this chat without a name</p>
      <div className="place-actions">
        <button
          onClick={() => {
            const next = choices.filter((v) => v !== stamp.value);
            choose(next[Math.floor(Math.random() * next.length)]);
            buzz(8);
          }}
        >
          <Shuffle size={16} />
          Shuffle
        </button>
        {own && (
          <button aria-label="Remove sticker" disabled={saving} onClick={() => save(null)}>
            <Trash2 size={17} />
          </button>
        )}
        <button disabled={saving} onClick={() => save(stamp)}>
          {own ? 'Update sticker' : 'Post sticker'}
        </button>
      </div>
      <EmojiBoard picking insert={choose} select={choose} builtInOnly={group} close={close} current={stamp.value} />
    </Sheet>
  );
}

export function DirectPlacement({ message, peer, close }: { message: Letter; peer: string; close: () => void }) {
  const { act } = useApp();
  return (
    <PlacementSheet
      items={message.placements}
      text={preview(message)}
      photo={message.kind === 'photo' && !message.ephemeral && message.fx !== 'Invisible Ink' ? message.url : undefined}
      close={close}
      post={(placement) => act(peer, { op: 'place', id: message.id, placement })}
    />
  );
}
