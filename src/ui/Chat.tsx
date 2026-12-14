import History from './History';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Flame,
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

type Panel = 'Info' | 'Themes' | 'Photos' | 'Poll' | 'Add' | 'Effects' | 'Couple' | '';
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
          <small>Open Couple Space</small>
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
function ChatHeader({ info, space, draw }: { info: () => void; space: () => void; draw: () => void }) {
  const { back, chatId: id, people, startCall, room, unreadTotal, find, now } = useApp(),
    r = room(id),
    b = r.bond,
    p = people[id];
  return (
    <header className="chat-header">
      <Circle label="Back" onClick={back} className={'back-button ' + (unreadTotal ? 'counted' : '')}>
        <Icon name="back" size={22} />
        {unreadTotal > 0 && <span>{unreadTotal}</span>}
      </Circle>
      <div className="identity">
        <button className="chat-person" aria-label="Contact Info" onClick={info}>
          <Avatar person={p} size={52} />
          <span className="name-chip glass">
            {firstName(p)}
            <Icon name="right" size={11} />
          </span>
        </button>
        {b.active && (
          <button
            aria-label="Couple Space"
            className={
              'bond-pill glass ' + (b.pulse?.by === id && now - b.pulse.at < 4000 ? 'pulse-new' : '')
            }
            onClick={space}
          >
            <Icon name="heart" size={13} /> Level {1 + Math.floor(b.xp / 100)} <i>·</i> {b.xp % 100}% <i>·</i>{' '}
            <Flame size={13} fill="orange" style={{ color: '#f97612' }} />
            {b.streak}
            <Icon name="right" size={10} />
          </button>
        )}
      </div>
      <div className="chat-tools">
        <Circle label="Live Draw" onClick={draw}>
          <PenLine size={20} strokeWidth={2.45} />
        </Circle>
        <Circle
          label="Voice Call"
          onClick={() => (p.members ? find({ title: 'Voice Call', mode: 'call' }) : startCall(id))}
        >
          <Icon name="Phone" size={20} />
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
  const { showGames } = useApp();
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
  const m = r.letters,
    last = m.at(-1),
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
      <ChatHeader info={() => show('Info')} draw={enableDraw} space={() => space()} />
      <div
        ref={list}
        className="chat-scroll scroll"
        onScroll={(e) => {
          const n = e.currentTarget;
          bottom.current = n.scrollHeight - n.scrollTop < n.clientHeight + 80;
          showJump(!bottom.current);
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
          {r.history && !pref?.cleared && <History id={r.history} name={people[id].name} />}
          {m.map((l, i) => {
            const prev = m[i - 1],
              next = m[i + 1],
              stamp = !prev || l.at - prev.at > 3600000;
            return (
              <div key={l.id} className="letter-wrap">
                {stamp && <Timestamp at={l.at} />}
                <Bubble
                  m={l}
                  tail={!next || next.by !== l.by || next.at - l.at > 3600000}
                  start={stamp || prev?.by !== l.by}
                  receipt={selfLast?.id === l.id}
                  actions={() => {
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
                Open Couple Space <Icon name="right" size={14} />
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
              <Plus strokeWidth={2.3} />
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
