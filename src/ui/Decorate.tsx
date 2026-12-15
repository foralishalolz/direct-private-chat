import { track } from './range';
import { useState, useRef, type PointerEvent } from 'react';
import { Shuffle, Check, Trash2, Move, RotateCw, Scaling } from 'lucide-react';
import { uid, preview, type Letter, type Decoration } from '@/lib/model';
import { useApp } from './store';
import { Sheet } from './UI';
import { Stamp, RichEmoji } from './GlassEmoji';
import { EmojiBoard } from './EmojiBoard';

type Mark = Omit<Decoration, 'by'>;
const positions = (mark: Mark) => ({
  left: mark.x * 100 + '%',
  top: mark.y * 100 + '%',
  fontSize: mark.size,
  rotate: mark.angle + 'deg',
});
export function Decorations({ marks }: { marks: Decoration[] }) {
  return (
    <>
      {marks.map((mark) => (
        <span key={mark.id} className="message-stamp" style={positions(mark)}>
          <Stamp value={mark.stamp} />
        </span>
      ))}
    </>
  );
}
const surprises = [
  '🫶',
  '💜',
  '✨',
  '😘',
  '🥹',
  '🌹',
  '❤️‍🔥',
  '💕',
  '💋',
  '🦋',
  'p:smitten',
  'p:kiss',
  'p:hug',
  'p:rose',
  'p:flying',
];
const random = (list: string[]) => list[Math.floor(Math.random() * list.length)];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function Decorate({ m, close }: { m: Letter; close: () => void }) {
  const { act, chatId, user, buzz } = useApp();
  const mine = m.by === user.id;
  const [draft, set] = useState<Mark>(() => ({
    id: uid(),
    stamp: '💜',
    size: 37,
    angle: 12,
    x: mine ? 0.12 : 0.88,
    y: 0.1,
  }));
  const anchor = useRef<HTMLDivElement>(null);
  const marks = m.decorations || [],
    own = marks.filter((mark) => mark.by === user.id);
  function pick(stamp: string) {
    set((d) => ({ ...d, stamp }));
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const r = anchor.current!.getBoundingClientRect();
    set((d) => ({ ...d, x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }));
  }
  return (
    <Sheet
      title="Decorate"
      className="stamp-sheet"
      close={close}
      tools={
        <button
          aria-label="Place sticker"
          className="place-stamp"
          onClick={() => {
            act(chatId, { op: 'decorate', id: m.id, mark: draft });
            buzz();
            close();
          }}
        >
          <Check size={20} />
        </button>
      }
    >
      <div className="decorate-area">
        <div
          className="stamp-target"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
          }}
        >
          <div ref={anchor} className={'msg-bubble ' + (mine ? 'mine' : 'from')}>
            <div className="mark-sample">
              {m.sticker ? (
                <Stamp value={m.sticker} />
              ) : (
                <RichEmoji text={!m.kind && m.fx !== 'Invisible Ink' ? m.text : preview(m)} />
              )}
            </div>
            <Decorations marks={marks} />
            <span className="message-stamp new-stamp" style={positions(draft)}>
              <Stamp value={draft.stamp} />
            </span>
          </div>
        </div>
        <div className="arrange-row">
          <small>
            <Move size={14} />
            Drag to place
          </small>
          <button
            onClick={() => {
              set({
                ...draft,
                stamp: random(surprises),
                x: Math.random(),
                y: Math.random() > 0.5 ? 0.08 : 0.92,
                angle: Math.round(Math.random() * 64 - 32),
                size: 32 + Math.round(Math.random() * 17),
              });
              buzz();
            }}
          >
            <Shuffle size={15} />
            Surprise me
          </button>
        </div>
        <div className="arrange-row sliders">
          <label>
            <Scaling size={16} />
            <input
              type="range"
              style={track(draft.size, 20, 68)}
              aria-label="Sticker size"
              min={20}
              max={68}
              value={draft.size}
              onChange={(e) => set({ ...draft, size: +e.target.value })}
            />
          </label>
          <label>
            <RotateCw size={16} />
            <input
              type="range"
              style={track(draft.angle, -180, 180)}
              aria-label="Rotation"
              min={-180}
              max={180}
              value={draft.angle}
              onChange={(e) => set({ ...draft, angle: +e.target.value })}
            />
          </label>
        </div>
        {!!own.length && (
          <div className="own-stamps">
            <small>
              <Trash2 size={14} />
              Remove
            </small>
            {own.map((v, i) => (
              <button
                key={v.id}
                aria-label={'Remove decoration ' + (i + 1)}
                onClick={() => {
                  act(chatId, { op: 'peel', id: m.id, markId: v.id });
                  buzz();
                }}
              >
                <Stamp value={v.stamp} />
              </button>
            ))}
            {own.length >= 4 && <small>Oldest swaps next</small>}
          </div>
        )}
      </div>
      <EmojiBoard close={close} picking insert={pick} select={pick} />
    </Sheet>
  );
}
