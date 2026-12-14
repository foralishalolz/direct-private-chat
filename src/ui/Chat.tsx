import { FindText, useScrollback } from './History';
import { Notebook } from './Notebook';
import { Private } from './Private';
import { Selection, Saved } from './Select';
import {
  EllipsisVertical,
  Paperclip,
  CalendarClock,
  Gift,
  BookOpen,
  Bookmark,
  ListChecks,
  LockKeyhole,
  CheckCircle2,
} from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  AudioLines,
  ChartNoAxesColumn,
  CircleDashed,
  Image as Picture,
  Palette,
  PenLine,
  Plus,
  Sparkles,
  Smile,
  Keyboard,
  WandSparkles,
  X,
} from 'lucide-react';
import {
  firstName,
  fonts,
  pictures,
  preview,
  real,
  screenEffects,
  themes,
  uid,
  type Draft,
  type Letter,
} from '@/lib/model';
import { useApp } from './store';
import { Icon } from './icons';
import { Avatar, Circle, Dots, Row, SendButton, Sheet } from './UI';
import { EmojiBoard } from './EmojiBoard';
import { Drawing } from './Draw';
import { PhotoGrid } from './Photos';
import { RecordNote } from './Audio';
import { Bubble, Tapbacks, Timestamp } from './Bubbles';
import { Contact, PollForm, ThemePicker } from './Contact';
import { cssName, EffectPicker, ScreenEffect } from './Effects';
import './chat.css';

type Panel =
  | 'Menu'
  | 'Search'
  | 'capsule'
  | 'live'
  | 'later'
  | 'note'
  | 'Saved'
  | 'Private'
  | 'Info'
  | 'Themes'
  | 'Photos'
  | 'Poll'
  | 'Add'
  | 'Effects'
  | 'Couple'
  | '';
const drafts = new Map<string, string>();
const typeTime = () => performance.now();
function Backdrop({ index, url }: { index: number; url: string }) {
  const [prev, setPrev] = useState({ index, url }),
    old = useRef({ index, url });
  useLayoutEffect(() => {
    setPrev(old.current);
    old.current = { index, url };
  }, [index, url]);
  return (
    <div className="wall-wrap full">
      <div
        className={'wall wall-' + prev.index}
        style={prev.index === 6 ? { backgroundImage: `url(${prev.url})` } : undefined}
      />
      <div
        className={'wall crossfade wall-' + index}
        key={`${index}${url}`}
        style={index === 6 ? { backgroundImage: `url(${url})` } : undefined}
      />
    </div>
  );
}
function MatchCelebration({ open }: { open: () => void }) {
  const { chatId: id, people, room, user } = useApp(),
    bond = room(id).bond;
  const [active, reveal] = useState(false);
  const since = bond.togetherSince;
  useEffect(() => {
    if (!since || !bond.active || Date.now() - since > 3500) return;
    const begin = setTimeout(() => reveal(true), 75),
      end = setTimeout(() => reveal(false), 3350);
    return () => {
      clearTimeout(begin);
      clearTimeout(end);
    };
  }, [bond.active, since]);
  if (!active || !bond.active) return null;
  return (
    <div className="match-celebration" aria-live="polite">
      <button
        onClick={() => {
          reveal(false);
          open();
        }}
      >
        <span>
          <Avatar person={user} size={31} />
          <Avatar person={people[id]} size={31} />
        </span>
        <div>
          <b>You’re matched!</b>
          <small>Open Love Space</small>
        </div>
        <Icon name="right" size={15} />
      </button>
      {Array.from({ length: 11 }, (_, i) => (
        <i
          key={i}
          style={{
            left: 4 + i * 9 + '%',
            fontSize: 14 + ((i * 11) % 19),
            animationDelay: ((i * 37) % 61) / 74 + 's',
          }}
        >
          {i % 3 === 0 ? '✨' : i % 3 === 1 ? '💖' : '💕'}
        </i>
      ))}
    </div>
  );
}
function ChatHeader({ info, search, menu }: { info: () => void; search: () => void; menu: () => void }) {
  const { back, chatId: id, people, startCall, room, now } = useApp(),
    p = people[id];
  const online = p.activeMs && p.activity !== 'Away' && now - p.activeMs < 50000;
  const activity =
    room(id).typing[id] > now
      ? 'Typing…'
      : online
        ? p.activity
        : p.activeMs
          ? 'Last seen ' +
            new Date(p.activeMs).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })
          : '@' + p.username;
  return (
    <header className="chat-header compact">
      <Circle label="Back" onClick={back} className="back-button">
        <Icon name="back" size={22} />
      </Circle>
      <button className="peer-head" aria-label="Contact Info" onClick={info}>
        <Avatar person={p} size={40} />
        <span>
          <b>{p.name}</b>
          <small suppressHydrationWarning className={online ? 'online' : ''}>
            {activity}
          </small>
        </span>
      </button>
      <div className="chat-tools">
        <Circle label="Search conversation" onClick={search}>
          <Icon name="search" size={19} />
        </Circle>
        <Circle label="Voice Call" onClick={() => startCall(id)}>
          <Icon name="Phone" size={18} />
        </Circle>
        <Circle label="Chat options" onClick={menu}>
          <EllipsisVertical size={21} />
        </Circle>
      </div>
    </header>
  );
}
export default function Chat({ couple }: { couple: (initial: string, close: () => void) => ReactNode }) {
  const {
    chatId: id,
    people,
    desk,
    room,
    user,
    now,
    act,
    send,
    buzz,
    brushTarget,
    setBrushTarget,
    allowed,
    restricted,
  } = useApp();
  const { showGames, focusMessage } = useApp();
  const r = room(id),
    pref = desk.prefs[id],
    themeIndex = Math.max(
      0,
      themes.findIndex((k) => k === pref?.theme),
    ),
    index = r.vanish ? 7 : themeIndex;
  const [panel, show] = useState<Panel>(''),
    [page, setPage] = useState(''),
    [emojis, emoji] = useState(false);
  const drawing = brushTarget === id && (!real(id) || (!restricted('Live Draw') && !restricted('Messages')));
  const draw = (on: boolean) => setBrushTarget(on ? id : '');
  const [formatting, format] = useState(false),
    [style, setStyle] = useState('Normal'),
    [recording, record] = useState(false);
  const draftKey = user.id + ':' + id;
  const [draft, setDraft] = useState(() => (r.vanish ? '' : drafts.get(draftKey) || '')),
    [replyId, setReply] = useState(''),
    [editId, setEdit] = useState(''),
    [target, setTarget] = useState('');
  const [play, playEffect] = useState<Letter | null>(null),
    [puff, setPuff] = useState(''),
    [jump, showJump] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    list = useRef<HTMLDivElement>(null),
    bottom = useRef(true),
    lastType = useRef(-2500),
    hold = useRef<ReturnType<typeof setTimeout> | null>(null),
    held = useRef(false);
  const [selected, select] = useState<string[] | null>(null);
  const {
    letters: m,
    earlier,
    loading,
    more,
    gap,
    newer,
    boundary,
  } = useScrollback(pref?.cleared ? undefined : r.history, list, r.letters, focusMessage);
  const last = m.at(-1),
    typing = r.typing[id] > now,
    reply = m.find((l) => l.id === replyId),
    edit = m.find((l) => l.id === editId),
    chosen = m.find((l) => l.id === target);
  const selfLast = m
    .slice()
    .reverse()
    .find((l) => l.by === user.id);
  const lastEffect = useRef(last?.id);
  const close = () => show('');
  function space(initial = '') {
    setPage(initial);
    show('Couple');
  }
  function focus() {
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  function text(v: string) {
    setDraft(v);
    if (r.vanish || !v) drafts.delete(draftKey);
    else drafts.set(draftKey, v);
    if (v && real(id) && typeTime() - lastType.current > 2400) {
      lastType.current = typeTime();
      act(id, { op: 'typing' });
    }
  }
  function insertEmoji(key: string) {
    const el = input.current;
    let from = el?.selectionStart ?? draft.length;
    const to = el?.selectionEnd ?? draft.length;
    if (!key && from === to && from) {
      const prefix = draft.slice(0, from);
      from =
        typeof Intl.Segmenter !== 'undefined'
          ? ([...new Intl.Segmenter().segment(prefix)].at(-1)?.index ?? 0)
          : from - ([...prefix].at(-1)?.length || 1);
    }
    const next = draft.slice(0, from) + key + draft.slice(to);
    if (next.length > 5000) return;
    text(next);
    requestAnimationFrame(() => el?.setSelectionRange(from + key.length, from + key.length));
  }
  function message(data: Draft) {
    if (real(id) && !allowed('Messages')) return;
    bottom.current = true;
    const letter = send(id, { ...data, reply: reply?.id });
    setReply('');
    setEdit('');
    format(false);
    close();
    if (screenEffects.includes(letter.fx || '')) playEffect(letter);
  }
  function submit(fx?: string) {
    if (!draft.trim() || (real(id) && !allowed('Messages'))) return;
    emoji(false);
    if (edit) {
      act(id, { op: 'edit', id: edit.id, text: draft.trim() });
      setEdit('');
      format(false);
    } else message({ text: draft.trim(), fx, style });
    setStyle('Normal');
    text('');
    close();
    focus();
  }
  function respond(l: Letter) {
    setTarget('');
    setReply(l.id);
    setEdit('');
    focus();
  }
  function stopHold() {
    if (hold.current) clearTimeout(hold.current);
  }
  function undo(l: Letter) {
    setTarget('');
    setPuff(l.id);
    setTimeout(() => {
      act(id, { op: 'undo', id: l.id });
      setPuff('');
    }, 295);
  }
  function enableDraw() {
    if (real(id) && (!allowed('Live Draw') || !allowed('Messages'))) return;
    emoji(false);
    document.activeElement instanceof HTMLElement && document.activeElement.blur();
    format(false);
    draw(true);
  }
  function scroll(smooth = false) {
    const n = list.current;
    if (n) n.scrollTo({ top: n.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
  }
  useLayoutEffect(() => {
    const el = input.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(113, el.scrollHeight) + 'px';
    }
  }, [draft, recording]);
  useLayoutEffect(() => {
    scroll();
    const ob = new ResizeObserver(() => {
      if (bottom.current) scroll();
    });
    ob.observe(list.current!);
    return () => {
      ob.disconnect();
      stopHold();
    };
  }, []);
  const onLastMessage = useEffectEvent(() => {
    if (bottom.current || last?.by === user.id) scroll();
    if (last && last.by !== user.id && (r.reads[user.id] || 0) < last.at) act(id, { op: 'read' });
    if (
      last?.id !== lastEffect.current &&
      (last?.by !== user.id || last?.kind === 'pulse') &&
      last?.fx &&
      screenEffects.includes(last.fx)
    )
      playEffect(last);
    lastEffect.current = last?.id;
  });
  useLayoutEffect(() => {
    onLastMessage();
  }, [last?.id, typing, r.bond.active, r.vanish]);

  return (
    <div
      className={`chat full scheme-${index} ${r.vanish ? 'vanish' : ''} ${r.bond.active ? 'bonded' : ''} ${index > 0 ? 'themed' : ''}`}
    >
      <Backdrop index={index} url={pref?.wallpaper || pictures[0]} />
      <MatchCelebration open={() => space()} />
      <ChatHeader info={() => show('Info')} search={() => show('Search')} menu={() => show('Menu')} />
      {selected && (
        <Selection messages={m.filter((l) => selected.includes(l.id))} close={() => select(null)} />
      )}
      <div
        ref={list}
        className="chat-scroll scroll"
        onScroll={(e) => {
          const n = e.currentTarget;
          bottom.current = n.scrollHeight - n.scrollTop < n.clientHeight + 80;
          showJump(!bottom.current);
          if (n.scrollTop < 125 && more && !loading && !bottom.current) void earlier();
          else if (gap) {
            const line = n.querySelector('.newer-page')?.getBoundingClientRect();
            if (line && line.top < n.getBoundingClientRect().bottom + 300 && line.bottom > 0) void newer();
          }
        }}
        onClick={(e) => {
          if (!(e.target as Element).closest('button')) {
            format(false);
            emoji(false);
            input.current?.blur();
          }
        }}
      >
        <div className="thread">
          {loading && <small className="load-past">Loading…</small>}
          {m.map((l, i) => {
            const prev = m[i - 1],
              next = m[i + 1],
              stamp = !prev || l.at - prev.at > 3600000;
            return (
              <div
                key={l.id}
                className={'letter-wrap ' + (selected?.includes(l.id) ? 'selected' : '')}
                onClickCapture={(e) => {
                  if (!selected) return;
                  e.preventDefault();
                  e.stopPropagation();
                  select(selected.includes(l.id) ? selected.filter((a) => a !== l.id) : [...selected, l.id]);
                }}
              >
                {gap && i === boundary && (
                  <button className="newer-page primary" onClick={() => void newer()}>
                    Show newer messages
                  </button>
                )}
                {stamp && <Timestamp at={l.at} />}
                <Bubble
                  m={l}
                  quoted={l.reply ? m.find((x) => x.id === l.reply) : undefined}
                  tail={!next || next.by !== l.by || next.at - l.at > 3600000}
                  start={stamp || prev?.by !== l.by}
                  receipt={selfLast?.id === l.id}
                  actions={() => {
                    if (selected) return;
                    if (!r.letters.some((x) => x.id === l.id)) {
                      select([l.id]);
                      return;
                    }
                    setTarget(l.id);
                    format(false);
                  }}
                  reply={() => respond(l)}
                  replay={() => playEffect({ ...l, id: uid() })}
                  space={space}
                  removed={puff === l.id}
                />
              </div>
            );
          })}
          {!m.length && r.bond.active ? (
            <div className="intro-person match-intro">
              <div>
                <Avatar person={user} size={68} />
                <Avatar person={people[id]} size={68} />
                <i>
                  <Icon name="heart" size={17} />
                </i>
              </div>
              <h2>You & {firstName(people[id])}</h2>
              <button onClick={() => space()}>
                Open Love Space <Icon name="right" size={14} />
              </button>
            </div>
          ) : (
            !m.length && (
              <div className="intro-person">
                <Avatar person={people[id]} size={74} />
                <h3>{people[id].name}</h3>
                <p>@{people[id].username}</p>
              </div>
            )
          )}
          {typing && (
            <div className="typing-bubble">
              <Dots />
            </div>
          )}
          {r.vanish && (
            <p className="vanish-tip">
              <CircleDashed size={14} />
              Seen messages disappear when you leave
            </p>
          )}
        </div>
      </div>
      <div className="composer-wrap">
        {jump && (
          <Circle label="Latest messages" className="jump" onClick={() => scroll(true)}>
            <Icon name="back" size={18} />
          </Circle>
        )}
        {(reply || edit) && (
          <div className="reply-preview glass">
            <div>
              <b>
                {edit
                  ? 'Editing message'
                  : `Replying to ${reply?.by === user.id ? 'yourself' : people[reply!.by]?.name}`}
              </b>
              <span>{preview(reply || edit)}</span>
            </div>
            <button
              aria-label="Cancel"
              onClick={() => {
                if (edit) text('');
                setEdit('');
                setReply('');
              }}
            >
              <X size={19} />
            </button>
          </div>
        )}
        {recording ? (
          <RecordNote peer={id} send={message} close={() => record(false)} />
        ) : (
          <div className="composer">
            <Circle
              label="Add"
              className={panel === 'Add' ? 'rotated' : ''}
              onClick={() => {
                format(false);
                emoji(false);
                show('Add');
              }}
            >
              <Paperclip size={21} />
            </Circle>
            <div className="compose-input">
              <textarea
                ref={input}
                rows={1}
                placeholder="bitchat"
                aria-label="bitchat"
                onFocus={() => emoji(false)}
                maxLength={5000}
                value={draft}
                onChange={(e) => text(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    !window.matchMedia('(pointer:coarse)').matches
                  ) {
                    e.preventDefault();
                    submit();
                  }
                }}
              />
              <button
                className={'format-a ' + (style !== 'Normal' || formatting ? 'selected' : '')}
                aria-label="Text effects"
                onClick={() => {
                  emoji(false);
                  format(!formatting);
                  input.current?.blur();
                }}
              >
                A
              </button>
              <button
                className={'emoji-toggle ' + (emojis ? 'selected' : '')}
                aria-label={emojis ? 'Keyboard' : 'Emoji'}
                onClick={() => {
                  format(false);
                  if (emojis) {
                    emoji(false);
                    focus();
                  } else {
                    input.current?.blur();
                    emoji(true);
                  }
                }}
              >
                {emojis ? <Keyboard size={21} /> : <Smile size={21} strokeWidth={2.05} />}
              </button>
              {draft.trim() ? (
                <SendButton
                  onPointerDown={() => {
                    held.current = false;
                    if (!edit)
                      hold.current = setTimeout(() => {
                        held.current = true;
                        buzz(20);
                        show('Effects');
                      }, 400);
                  }}
                  onPointerCancel={stopHold}
                  onPointerLeave={stopHold}
                  onPointerUp={stopHold}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    stopHold();
                    if (!edit) show('Effects');
                  }}
                  onClick={() => {
                    if (!held.current) submit();
                    held.current = false;
                  }}
                />
              ) : (
                <button
                  className="audio-icon"
                  aria-label="Voice note"
                  onClick={() => {
                    format(false);
                    record(true);
                  }}
                >
                  <Icon name="wave" size={24} />
                </button>
              )}
            </div>
          </div>
        )}
        {emojis && !recording && <EmojiBoard close={() => emoji(false)} insert={insertEmoji} />}
        {formatting && (
          <div className="format-tray">
            {fonts.map((f) => (
              <button
                key={f}
                aria-pressed={style === f}
                onClick={() => {
                  setStyle(f);
                  buzz();
                }}
                className={'format-' + cssName(f)}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
      <Drawing id={id} active={drawing} join={enableDraw} close={() => draw(false)} />
      {panel === 'Search' && <FindText peer={id} close={close} />}
      {panel === 'Saved' && <Saved close={close} />}
      {panel === 'Private' && <Private peer={id} close={close} />}
      {(panel === 'note' || panel === 'later' || panel === 'capsule' || panel === 'live') && (
        <Notebook initial={panel} peer={id} close={close} />
      )}
      {panel === 'Menu' && (
        <Sheet title="Chat options" close={close}>
          <div className="grouped">
            <Row icon={<Icon name="heart" />} onClick={() => (r.bond.active ? space() : show('Info'))}>
              Love Space
            </Row>
            <Row icon={<Gift />} onClick={() => show('capsule')}>
              Time capsule
            </Row>
            <Row icon={<BookOpen />} onClick={() => show('note')}>
              Journal
            </Row>
            <Row icon={<ListChecks />} onClick={() => show('live')}>
              Live notes
            </Row>
            <Row icon={<CalendarClock />} onClick={() => show('later')}>
              Send later
            </Row>
            <Row icon={<LockKeyhole />} onClick={() => show('Private')}>
              Private chat
            </Row>
            <Row
              icon={<CircleDashed />}
              onClick={() => {
                act(id, { op: 'vanish', on: !r.vanish });
                close();
              }}
            >
              {r.vanish ? 'Turn off vanish mode' : 'Vanish mode'}
            </Row>
            <Row icon={<Bookmark />} onClick={() => show('Saved')}>
              Saved messages
            </Row>
            <Row
              icon={<CheckCircle2 />}
              onClick={() => {
                select([]);
                close();
              }}
            >
              Select messages
            </Row>
          </div>
        </Sheet>
      )}
      {panel === 'Info' && <Contact close={close} theme={() => show('Themes')} space={() => space()} />}
      {panel === 'Themes' && <ThemePicker close={close} back={() => show('Info')} />}
      {panel === 'Couple' && r.bond.active && couple(page, close)}
      {panel === 'Photos' && (
        <Sheet title="Photos" back={() => show('Add')} close={close}>
          <PhotoGrid
            peer={id}
            canOnce
            choose={(url, once) => message({ url, kind: once ? 'once' : 'photo', text: 'Photo' })}
          />
        </Sheet>
      )}
      {panel === 'Poll' && <PollForm close={close} save={message} />}
      {panel === 'Add' && (
        <Sheet title="Add to Chat" close={close}>
          <div className="grouped add-tools">
            {r.bond.active && (
              <Row icon={<Icon name="heart" />} onClick={() => space('Make Love')}>
                Make Love
              </Row>
            )}
            {!people[id].members && (
              <Row
                icon={<Icon name="playpad" />}
                onClick={() => {
                  close();
                  showGames({ peer: id });
                }}
              >
                Play Together
              </Row>
            )}
            <Row icon={<CalendarClock />} onClick={() => show('later')}>
              Send later
            </Row>
            <Row icon={<Picture />} onClick={() => show('Photos')}>
              Photos
            </Row>
            <Row
              icon={<AudioLines />}
              onClick={() => {
                close();
                record(true);
              }}
            >
              Voice Note
            </Row>
            <Row icon={<ChartNoAxesColumn />} onClick={() => show('Poll')}>
              Poll
            </Row>
            <Row icon={<Sparkles />} onClick={() => show('Effects')}>
              Send with Effect
            </Row>
            <Row
              icon={<WandSparkles />}
              onClick={() => {
                close();
                format(true);
              }}
            >
              Text Effects
            </Row>
            <Row
              icon={<PenLine />}
              onClick={() => {
                close();
                enableDraw();
              }}
            >
              Live Draw
            </Row>
            <Row icon={<Palette />} onClick={() => show('Themes')}>
              Chat Themes
            </Row>
            <Row
              icon={<CircleDashed />}
              onClick={() => {
                act(id, { op: 'vanish', on: !r.vanish });
                close();
              }}
            >
              {r.vanish ? 'Turn Off Vanish Mode' : 'Vanish Mode'}
            </Row>
          </div>
        </Sheet>
      )}
      {panel === 'Effects' && <EffectPicker text={draft} edit={text} send={submit} close={close} />}
      {chosen && (
        <Tapbacks
          m={chosen}
          close={() => setTarget('')}
          reply={() => respond(chosen)}
          undo={() => undo(chosen)}
          edit={() => {
            setReply('');
            setTarget('');
            text(chosen.text);
            setEdit(chosen.id);
            focus();
          }}
        />
      )}
      {play && <ScreenEffect name={play.fx!} text={play.text} key={play.id} end={() => playEffect(null)} />}
    </div>
  );
}
