import { Send, X } from './symbols';
import { hasPhoto } from '@/lib/model';
import {
  useEffectEvent,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, CircleX, Phone } from 'lucide-react';
import { match, real, type Person } from '@/lib/model';
import { useApp } from './store';
import { request } from './api';
import { Icon } from './icons';

export function Circle({
  label,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={'circle glass ' + className} {...props}>
      {children}
    </button>
  );
}
// Hash the account ID so a person's colour stays the same after a rename or a reload.
function avatarHue(id: string) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  // Keep the entire palette within the brand's blue-violet and plum range.
  const seed = hash >>> 0;
  return { '--h': 250 + (seed % 46), '--avatar-light': 54 + ((seed >>> 12) % 8) } as CSSProperties;
}
export function Avatar({
  person,
  size = 48,
  ring = '',
  className = '',
}: {
  person: Person;
  size?: number;
  ring?: '' | 'story' | 'seen';
  className?: string;
}) {
  const { people } = useApp();
  const [broken, fail] = useState('');
  const initials = (p: Person) =>
    p.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join('')
      .toUpperCase() || p.username?.charAt(0).toUpperCase();
  return (
    <span className={`avatar ${ring} ${className}`} style={{ '--dim': size + 'px' } as CSSProperties}>
      {person.members ? (
        <span className="cluster">
          {person.members.map((id) =>
            hasPhoto(people[id]?.pic) ? (
              <img key={id} src={people[id]?.pic} draggable={false} alt="" />
            ) : (
              <i key={id} style={avatarHue(id)}>
                {people[id] ? initials(people[id]) : ''}
              </i>
            ),
          )}
        </span>
      ) : hasPhoto(person.pic) && broken !== person.pic ? (
        <img src={person.pic} onError={() => fail(person.pic)} draggable={false} alt="" />
      ) : (
        <span aria-hidden className="initials" style={avatarHue(person.id || person.username || person.name)}>
          {initials(person)}
        </span>
      )}
    </span>
  );
}
export function Dots() {
  return (
    <span aria-label="Typing" className="typing-dots">
      <i />
      <i />
      <i />
    </span>
  );
}
export function Switch({ label, on, toggle }: { label: string; on: boolean; toggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={'switch ' + (on ? 'checked' : '')}
      onClick={toggle}
    >
      <i />
    </button>
  );
}
export function HoldSend({
  send,
  options,
  label = 'Send',
  disabled = false,
}: {
  send: () => void;
  options?: () => void;
  label?: string;
  disabled?: boolean;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handled = useRef(false);
  const { buzz } = useApp();
  function cancel() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }
  useEffect(() => cancel, []);
  function menu() {
    cancel();
    if (!options || handled.current || disabled) return;
    handled.current = true;
    buzz(18);
    options();
  }
  return (
    <SendButton
      label={label}
      className="chat-send"
      disabled={disabled}
      title={options ? 'Tap to send · Hold for options' : label}
      aria-haspopup={options ? 'dialog' : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        cancel();
        handled.current = false;
        if (options) timer.current = setTimeout(menu, 440);
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => {
        e.preventDefault();
        if (e.nativeEvent instanceof MouseEvent && e.nativeEvent.button === 2) handled.current = false;
        menu();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') handled.current = false;
        if (
          options &&
          ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu' || (e.key === 'Enter' && e.altKey))
        ) {
          e.preventDefault();
          handled.current = false;
          menu();
        }
      }}
      onClick={() => {
        cancel();
        if (!handled.current) send();
        handled.current = false;
      }}
    />
  );
}
export function SendButton({
  label = 'Send',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label?: string }) {
  return (
    <button aria-label={label} className={'send-btn ' + className} {...props}>
      <Send size={20} aria-hidden />
    </button>
  );
}
export function Row({
  icon,
  children,
  onClick,
  end,
  danger = false,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
  end?: ReactNode;
  danger?: boolean;
}) {
  const inner = (
    <>
      {icon}
      <span className="flex1">{children}</span>
      {end ?? (onClick ? <Icon className="muted" name="right" size={15} /> : null)}
    </>
  );
  return onClick ? (
    <button type="button" className={'action-row ' + (danger ? 'danger' : '')} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className="action-row">{inner}</div>
  );
}
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (k: T) => void;
}) {
  return (
    <div
      className="segments"
      style={
        {
          '--n': options.length,
          '--at': options.indexOf(value),
        } as CSSProperties
      }
    >
      <i />
      {options.map((o) => (
        <button type="button" key={o} aria-pressed={o === value} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}
export function useEscape(close: () => void) {
  const current = useRef(close);
  useEffect(() => {
    current.current = close;
  }, [close]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        current.current();
      }
    }
    const node = document.querySelectorAll('[data-layer]');
    const last = node[node.length - 1];
    const handle = (e: KeyboardEvent) => {
      const nodes = document.querySelectorAll('[data-layer]');
      if (nodes[nodes.length - 1] === last) key(e);
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);
}
export function Sheet({
  title,
  close,
  children,
  tools,
  back,
  className = '',
  large = false,
  locked = false,
  onDismiss,
  guardOpeningClick = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  tools?: ReactNode;
  back?: () => void;
  className?: string;
  large?: boolean;
  locked?: boolean;
  onDismiss?: () => void;
  guardOpeningClick?: boolean;
}) {
  const [out, setOut] = useState(false),
    [drag, setDrag] = useState(0),
    start = useRef(0),
    root = useRef<HTMLDivElement>(null),
    pressed = useRef(false);
  function dismiss() {
    if (out || locked) return;
    onDismiss?.();
    if (root.current?.closest('.reduced') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close();
      return;
    }
    setOut(true);
    setTimeout(close, 210);
  }
  useEscape(back || dismiss);
  useEffect(() => {
    const last = document.activeElement as HTMLElement | null;
    if (!root.current?.contains(last)) root.current?.focus({ preventScroll: true });
    return () => {
      if (last?.isConnected) last.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      data-layer
      className={'sheet-layer ' + (out ? 'sheet-out ' : '') + className}
      onPointerDownCapture={() => {
        pressed.current = true;
      }}
      onClickCapture={(e) => {
        // A long-press can open a sheet while the original touch is still
        // held. Ignore its retargeted release click, not the next real tap.
        if (guardOpeningClick && !pressed.current && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        className={'sheet ' + (large ? 'large' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={root}
        tabIndex={-1}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return;
          const els = root.current?.querySelectorAll<HTMLElement>(
            'button:enabled,input:not([hidden]),textarea,select,a[href]',
          );
          if (els?.length) {
            const first = els[0],
              last = els[els.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              last.focus();
              e.preventDefault();
            } else if (!e.shiftKey && document.activeElement === last) {
              first.focus();
              e.preventDefault();
            }
          }
        }}
      >
        <div
          className="sheet-head"
          onPointerDown={(e) => {
            if (locked || (e.target as Element).closest('button')) return;
            start.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) setDrag(Math.max(0, e.clientY - start.current));
          }}
          onPointerCancel={() => setDrag(0)}
          onPointerUp={() => {
            if (drag > 85) dismiss();
            setDrag(0);
          }}
        >
          <i className="grabber" />
          {back && (
            <button type="button" className="sheet-back" aria-label="Back" onClick={back}>
              <Icon name="back" size={21} />
            </button>
          )}
          <h2>{title}</h2>
          {tools}
          <button type="button" className="sheet-x" aria-label="Close" disabled={locked} onClick={dismiss}>
            <X size={18} strokeWidth={2.7} />
          </button>
        </div>
        <div className="sheet-body scroll">{children}</div>
      </div>
    </div>,
    document.querySelector('.app-canvas') || document.body,
  );
}
export function Confirm({
  title,
  text,
  confirm = 'Delete',
  action,
  close,
}: {
  title: string;
  text: string;
  confirm?: string;
  action: () => void;
  close: () => void;
}) {
  return (
    <Sheet title={title} close={close}>
      <div className="confirm">
        <p>{text}</p>
        <button
          className="primary red"
          onClick={() => {
            close();
            action();
          }}
        >
          {confirm}
        </button>
        <button className="secondary" onClick={close}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
export function Empty({ icon, text, detail }: { icon: ReactNode; text: string; detail?: string }) {
  return (
    <div className="empty-state">
      {icon}
      <h3>{text}</h3>
      {detail && <p>{detail}</p>}
    </div>
  );
}

type VoiceInput = {
  start: () => void;
  stop: () => void;
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onend: () => void;
  onerror: () => void;
};
export function Search({
  value,
  onChange,
  placeholder = 'Search',
  mic = false,
  focus = false,
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
  mic?: boolean;
  focus?: boolean;
}) {
  const { toast } = useApp(),
    input = useRef<HTMLInputElement>(null),
    [listening, setListening] = useState(false),
    rec = useRef<VoiceInput | null>(null);
  useEffect(() => () => rec.current?.stop(), []);
  function speak() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const w = window as unknown as Record<string, new () => VoiceInput>;
    const API = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!API) {
      toast('Voice search isn’t supported in this browser.');
      input.current?.focus();
      return;
    }
    const r = new API();
    rec.current = r;
    r.lang = navigator.language;
    r.onresult = (e) => onChange(e.results[0][0].transcript.replace(/\.$/, ''));
    r.onend = () => setListening(false);
    r.onerror = () => toast('Couldn’t hear you. Check microphone access.');
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
      toast('Voice search unavailable.');
      input.current?.focus();
    }
  }
  return (
    <div className={'search-input ' + (listening ? 'listening' : '')} onClick={() => input.current?.focus()}>
      <Icon name="search" size={21} />
      <input
        aria-label={placeholder}
        autoComplete="off"
        autoCorrect="off"
        type="text"
        enterKeyHint="search"
        ref={input}
        autoFocus={focus}
        placeholder={listening ? 'Listening…' : placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') input.current?.blur();
          if (e.key === 'Escape') {
            onChange('');
            e.preventDefault();
          }
        }}
      />
      {value ? (
        <button aria-label="Clear search" onClick={() => onChange('')}>
          <CircleX size={19} fill="currentColor" stroke="var(--bg)" />
        </button>
      ) : (
        mic && (
          <button
            type="button"
            aria-label={listening ? 'Stop listening' : 'Voice search'}
            onClick={(e) => {
              e.stopPropagation();
              speak();
            }}
          >
            <Icon name="mic" size={20} />
          </button>
        )
      )}
    </div>
  );
}
export function usePeople(q: string, all = false) {
  const { directory, remember, rooms, desk, folder } = useApp();
  const found = useEffectEvent(remember);
  useEffect(() => {
    if (!q.trim().replace(/^@/, '')) return;
    let on = true;
    const t = setTimeout(() => {
      request<{ people: Person[] }>('sync?q=' + encodeURIComponent(q.trim()))
        .then((r) => {
          if (on && r.people?.length) found(r.people);
        })
        .catch(() => {});
    }, 240);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [q, all]);
  const term = q.trim().toLowerCase().replace(/^@/, '');
  const rank = (p: Person) =>
    p.username.toLowerCase() === term ? 0 : p.name.toLowerCase() === term ? 1 : real(p.id) ? 2 : 3;
  return directory
    .filter((p) =>
      term
        ? match(p, q)
        : all &&
          folder(p.id) !== 'Spam' &&
          (p.friend || rooms[p.id]?.letters.length || desk.calls.some((c) => c.person === p.id && c.seconds > 0)),
    )
    .sort((a, b) => rank(a) - rank(b));
}
export function PersonRow({
  p,
  select,
  call,
  end,
  trailing,
}: {
  p: Person;
  select: () => void;
  call?: () => void;
  end?: ReactNode;
  trailing?: ReactNode;
}) {
  const { displayName, people } = useApp();
  return (
    <div className="person-row">
      <button className="person-pick" onClick={select}>
        <Avatar person={p} />
        <span>
          <b>{people[p.id] ? displayName(p.id) : p.name}</b>
          {p.members && <small>{p.members.length + 1} members</small>}
        </span>
        {end}
      </button>
      {trailing}
      {call && (
        <>
          <button className="soft-icon" title={'Message ' + p.name} onClick={select}>
            <Icon name="Messages" size={19} />
          </button>
          <button title={'Call ' + p.name} onClick={call} className="soft-icon">
            <Icon name="Phone" size={18} />
          </button>
        </>
      )}
    </div>
  );
}
export function useCallContacts(q: string) {
  const { directory, blockedIds, folder, desk, rooms, displayName, call } = useApp();
  const recent = new Map<string, number>();
  for (const item of desk.calls)
    if (item.seconds > 0) recent.set(item.person, Math.max(item.at, recent.get(item.person) || 0));
  const seen = (id: string) => Math.max(rooms[id]?.letters.at(-1)?.at || 0, recent.get(id) || 0);
  return directory
    .filter(
      (p) =>
        real(p.id) &&
        !p.members &&
        !blockedIds.includes(p.id) &&
        p.id !== call?.id &&
        p.id !== call?.additional &&
        folder(p.id) !== 'Spam' &&
        (p.friend || seen(p.id) > 0) &&
        (!q.trim() || match(p, q) || displayName(p.id).toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())),
    )
    .sort((a, b) => seen(b.id) - seen(a.id) || a.name.localeCompare(b.name));
}
export function PeopleSheet() {
  const { finder, find, startCall, open, user, setRegister } = useApp();
  const [q, setQ] = useState('');
  const local = finder?.callContacts || finder?.mode === 'call';
  const contacts = useCallContacts(local ? q : '');
  const matches = usePeople(local ? '' : q, true);
  const list = (local ? contacts : matches).filter(
    (p) => (!p.members || finder?.allowGroups) && (finder?.section !== 'Friends' || p.friend),
  );
  if (!finder) return null;
  const select = (id: string) => {
    find(null);
    if (real(id) && !user.registered) {
      setRegister(true);
      return;
    }
    if (finder.select) finder.select(id);
    else if (finder.mode === 'call') startCall(id);
    else open(id);
  };
  return (
    <Sheet title={finder.title} large close={() => find(null)} className="people-sheet">
      <Search placeholder="Search name or username" value={q} onChange={setQ} />
      <div className="person-list">
        {list.map((p) => (
          <PersonRow
            key={p.id}
            p={p}
            select={() => select(p.id)}
            call={
              finder.mode === 'both'
                ? () => {
                    find(null);
                    if (finder.voice) finder.voice(p.id);
                    else startCall(p.id);
                  }
                : undefined
            }
            end={
              finder.mode === 'call' ? (
                <Phone size={18} className="blue" fill="currentColor" />
              ) : finder.mode === 'select' ? (
                <Icon name="share" className="blue" size={22} />
              ) : null
            }
          />
        ))}
        {!list.length && <Empty text="No people found" icon={<Icon name="search" size={44} />} />}
      </div>
    </Sheet>
  );
}
export function PickerMark({ on }: { on: boolean }) {
  return <span className={'picker-mark ' + (on ? 'marked' : '')}>{on && <Check size={15} strokeWidth={3} />}</span>;
}
