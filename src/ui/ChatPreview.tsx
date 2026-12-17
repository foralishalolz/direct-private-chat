import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCheck, ChevronDown } from 'lucide-react';
import { clock, dayLabel, preview } from '@/lib/model';
import { useApp } from './store';
import { Sheet } from './UI';
import { RichEmoji } from './GlassEmoji';
import { Wallpaper, effectiveLook } from './Wallpaper';

// A read-only surface. No composer, read hooks, playback, or one-view downloads.
export function ChatPreview({ peer, close, children }: { peer: string; close: () => void; children: ReactNode }) {
  const { people, room, user, desk, displayName, now, open } = useApp();
  const r = room(peer),
    p = people[peer],
    name = displayName(peer);
  const items = r.letters.slice(-24);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, scrollUp] = useState(false);
  const latest = items.at(-1)?.id;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [latest]);
  const online = p.activeMs && p.activity !== 'Away' && now - p.activeMs < 50000;
  const status =
    r.typing[peer] > now
      ? 'Typing…'
      : online
        ? 'Online'
        : p.activeMs
          ? 'Last seen ' + dayLabel(p.activeMs, now).toLowerCase() + ' at ' + clock(p.activeMs)
          : '';
  return (
    <Sheet title={name} close={close} className="peek-sheet">
      <div className="peek-card crystal">
        <Wallpaper look={effectiveLook(desk.prefs[peer], r.bond)} />
        <button
          className="peek-heading"
          aria-label={'Open chat with ' + name}
          onClick={() => {
            close();
            open(peer);
          }}
        >
          <strong>{name}</strong>
          {status && <small>{status}</small>}
        </button>
        <div
          className="peek-log scroll"
          ref={scroller}
          onScroll={(e) => {
            const n = e.currentTarget;
            stick.current = n.scrollHeight - n.clientHeight - n.scrollTop < 30;
            scrollUp(!stick.current);
          }}
        >
          {items.map((m, i) => {
            const mine = m.by === user.id,
              day = dayLabel(m.at, now);
            return (
              <div key={m.id}>
                {(!i || dayLabel(items[i - 1].at, now) !== day) && (
                  <div className="peek-day">
                    <span>{day}</span>
                  </div>
                )}
                <div className={'peek-letter' + (mine ? ' own' : '')}>
                  <RichEmoji text={preview(m).slice(0, 600)} />
                  <time>
                    {clock(m.at)}
                    {mine && (r.delivered?.[peer] || r.reads[peer] || 0) >= m.at && (
                      <CheckCheck size={13} aria-label={r.reads[peer] >= m.at ? 'Read' : 'Delivered'} />
                    )}
                  </time>
                </div>
              </div>
            );
          })}
          {!items.length && (
            <div className="peek-day">
              <span>No messages</span>
            </div>
          )}
        </div>
        {away && (
          <button
            className="peek-jump"
            aria-label="Latest message"
            onClick={() => {
              const n = scroller.current!;
              n.scrollTo({ top: n.scrollHeight, behavior: desk.motion ? 'smooth' : 'auto' });
            }}
          >
            <ChevronDown size={21} />
          </button>
        )}
      </div>
      <div className="grouped peek-actions">{children}</div>
    </Sheet>
  );
}
