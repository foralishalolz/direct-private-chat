import { Mic } from './symbols';
import { useState } from 'react';
import { Icon } from './icons';
import { CalendarClock, Sparkles, Clock3, CircleDashed } from 'lucide-react';
import { Sheet, Row } from './UI';
import { request } from './api';
import { useApp } from './store';
function local(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function Delivery({
  draft,
  attachment,
  style,
  reply,
  font,
  fx,
  once,
  close,
  now,
  effects,
  done,
}: {
  draft: string;
  attachment?: { url: string; once: boolean; voice?: number };
  font: string;
  fx?: string;
  once: () => Promise<void>;
  style: string;
  reply?: string;
  close: () => void;
  now: () => void;
  effects: () => void;
  done: () => void;
}) {
  const { chatId, room, people, error, toast, allowed } = useApp();
  const voice = attachment?.voice != null;
  const [when, choose] = useState(''),
    [busy, wait] = useState(false);
  const [scheduled, schedule] = useState(false),
    canSchedule = !room(chatId).vanish && !attachment?.once;
  function after(minutes: number) {
    choose(local(new Date(Date.now() + minutes * 60000)));
  }
  function tomorrow() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    choose(local(d));
  }
  async function sendLater() {
    const due = new Date(when).getTime();
    if (!Number.isFinite(due) || due < Date.now() + 2000) return toast('Choose a future time');
    if (due > Date.now() + 31536000000) return toast('Choose a time within one year');
    if (!canSchedule || busy || !allowed('Messages')) return;
    wait(true);
    try {
      await request('plans', {
        kind: 'later',
        body: draft.trim(),
        peer: chatId,
        due,
        image: attachment?.url.split('/').at(-1),
        options: { style, reply, font, fx: fx === 'None' ? undefined : fx, voice: attachment?.voice },
      });
      done();
      toast(
        'Scheduled for ' +
          new Date(due).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          }),
      );
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet
      title={scheduled ? 'Send later' : 'Send message'}
      className="delivery-sheet"
      close={() => {
        if (!busy) close();
      }}
      back={
        scheduled
          ? () => {
              if (!busy) schedule(false);
            }
          : undefined
      }
    >
      <div className="delivery-preview">
        {voice ? <Mic /> : attachment && !attachment.once && <img alt="Selected attachment" src={attachment.url} />}
        <span>
          <small>To {people[chatId].name}</small>
          <strong>{voice ? 'Voice note' : draft.trim() || (attachment?.once ? 'View once photo' : 'Photo')}</strong>
        </span>
      </div>
      {!scheduled ? (
        <div className="grouped" inert={busy}>
          <Row
            onClick={() => {
              if (!busy) now();
            }}
            icon={<Icon name="arrowUp" size={20} />}
          >
            Send now
          </Row>
          {canSchedule && (
            <Row
              onClick={() => {
                schedule(true);
                after(15);
              }}
              icon={<CalendarClock size={19} />}
            >
              Send later
            </Row>
          )}
          {!attachment?.once && (
            <Row
              icon={<CircleDashed />}
              onClick={async () => {
                if (busy) return;
                wait(true);
                try {
                  await once();
                } catch (e) {
                  error(e);
                } finally {
                  wait(false);
                }
              }}
            >
              {busy ? 'Preparing…' : voice ? 'Listen once' : 'View once'}
            </Row>
          )}
          {!attachment?.once && (
            <Row
              onClick={() => {
                if (!busy) effects();
              }}
              icon={<Sparkles size={19} />}
            >
              Send with effect
            </Row>
          )}
        </div>
      ) : (
        <form
          className="delivery-form"
          onSubmit={(e) => {
            e.preventDefault();
            void sendLater();
          }}
        >
          <label>
            <Clock3 size={18} />
            Delivery time
            <input
              required
              aria-label="Delivery time"
              type="datetime-local"
              value={when}
              onChange={(e) => choose(e.currentTarget.value)}
              min={local(new Date(Date.now() + 60000))}
              max={local(new Date(Date.now() + 31536000000))}
            />
          </label>
          <div>
            <button type="button" onClick={() => after(15)}>
              In 15 min
            </button>
            <button type="button" onClick={() => after(60)}>
              In 1 hour
            </button>
            <button type="button" onClick={tomorrow}>
              Tomorrow at 9
            </button>
          </div>
          <p className="helper">
            {Intl.DateTimeFormat().resolvedOptions().timeZone} · Delivery runs every minute. Manage scheduled messages
            under Send later in Chat options.
          </p>
          <button disabled={!canSchedule || busy} type="submit" className="primary">
            <CalendarClock size={18} />
            {busy ? 'Scheduling…' : 'Schedule message'}
          </button>
        </form>
      )}
    </Sheet>
  );
}
