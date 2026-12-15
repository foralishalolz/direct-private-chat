import dynamic from 'next/dynamic';
import { Camera } from 'lucide-react';
import { RichEmoji, Gem } from './GlassEmoji';
import { upload } from './api';
import { Delivery } from './Delivery';
import { ThemePicker, Wallpaper, effectiveLook } from './Wallpaper';
import { Results, useScrollback } from './History';
import { Notebook } from './Notebook';
import { Private } from './Private';
import { Selection, Saved } from './Select';
import { CalendarClock, Gift, BookOpen, Bookmark, ListChecks, LockKeyhole, CheckCircle2 } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChartNoAxesColumn,
  CircleDashed,
  Image as Picture,
  Palette,
  PenLine,
  Sparkles,
  Sticker,
  Keyboard,
  WandSparkles,
  X,
} from 'lucide-react';
import {
  firstName,
  fonts,
  typefaces,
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
import { Avatar, Circle, Dots, Row, HoldSend, Sheet } from './UI';
import { EmojiBoard } from './EmojiBoard';
import { Drawing } from './Draw';
import { PhotoGrid } from './Photos';
import { RecordNote } from './Audio';
import { Bubble, Tapbacks, Timestamp } from './Bubbles';
import { Contact, PollForm } from './Contact';
import { cssName, EffectPicker, ScreenEffect } from './Effects';
import './chat.css';

const Instant = dynamic(() => import('./Instant'));
type Panel =
  | 'Instants'
  | 'Stickers'
  | 'Delivery'
  | 'Menu'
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
          <Gem glyph={i % 3 === 0 ? '✨' : i % 3 === 1 ? '💖' : '💕'} />
        </i>
      ))}
    </div>
  );
}
function ChatHeader({ info, space }: { info: () => void; space: () => void }) {
  const [query, change] = useState(''),
    [searching, toggle] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  function stop() {
    change('');
    field.current?.blur();
    toggle(false);
  }
  const { back, chatId: id, people, startCall, room, now, unreadTotal } = useApp(),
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
  const { bond } = room(id);
  return (
    <header className={'chat-header compact' + (searching ? ' thread-search-active' : '')}>
      <div className="header-leading">
        <Circle className="nav-back" label="Back" onClick={searching ? stop : back}>
          <Icon name="back" size={23} />
          {unreadTotal > 0 && <b>{unreadTotal > 999 ? '999+' : unreadTotal}</b>}
        </Circle>
      </div>
      <div className="identity">
        <button className="chat-person glass-title" onClick={info} aria-label="Contact Info" title={activity}>
          <span className="header-pic">
            <Avatar person={p} size={52} />
            {online && <i className="status-dot" aria-label={activity} />}
          </span>
          <span className="name-chip glass">
            <b>{p.name}</b>
            <Icon name="right" size={12} />
          </span>
          <small className="activity-text" suppressHydrationWarning>
            {activity}
          </small>
        </button>
        {bond.active && (
          <button className="bond-pill glass" aria-label="Love Space details" onClick={space}>
            <Icon name="heart" size={13} />
            Love Space
            <Icon name="right" size={11} />
          </button>
        )}
      </div>
      <div className="header-actions">
        <label className="thread-lookup glass">
          <Icon name="search" size={19} />
          <input
            enterKeyHint="search"
            ref={field}
            type="search"
            placeholder={searching ? 'Search messages' : 'Search'}
            aria-label="Search conversation"
            value={query}
            onChange={(e) => change(e.target.value)}
            onFocus={() => toggle(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') stop();
            }}
          />
        </label>
        {searching && (
          <Circle label="Close search" onClick={stop}>
            <X size={18} />
          </Circle>
        )}
        <Circle label="Voice Call" onClick={() => startCall(id)}>
          <Icon name="Phone" size={19} />
        </Circle>
      </div>
      {searching && (
        <div className="thread-results glass scroll">
          {query.trim() ? (
            <Results query={query} peer={id} close={stop} />
          ) : (
            <p className="helper">Search this conversation</p>
          )}
        </div>
      )}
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
    look = effectiveLook(pref, r.bond),
    index = r.vanish ? 7 : themes.findIndex((k) => k === look.theme);
  const [attachment, attach] = useState<{ url: string; once: boolean; voice?: number }>();
  const [themeOrigin, rememberThemeOrigin] = useState<Panel>('Info');
  function chooseTheme() {
    rememberThemeOrigin(panel);
    show('Themes');
  }
  const [panel, show] = useState<Panel>(''),
    [page, setPage] = useState(''),
    [emojis, emoji] = useState(false);
  const drawing = brushTarget === id && (!real(id) || (!restricted('Live Draw') && !restricted('Messages')));
  const draw = (on: boolean) => setBrushTarget(on ? id : '');
  const [formatting, format] = useState(false),
    [customStyle, setStyle] = useState<string>(),
    [customFont, setFont] = useState<string>(),
    [typeTab, typeMode] = useState(false),
    [recording, record] = useState(false);
  const style = customStyle || desk.defaultStyle || 'Normal',
    font = customFont || desk.defaultFont || 'Classic';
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
    lastType = useRef(-2500);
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
  const selfLast = m.findLast((l) => l.by === user.id);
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
  function sendSticker(sticker: string, mini: boolean) {
    if (edit || attachment) {
      toast('Finish this draft first.');
      return;
    }
    message({ kind: 'sticker', sticker, mini, text: mini ? 'Custom emoji' : 'Sticker' });
    emoji(false);
  }
  function resetComposer() {
    setReply('');
    setStyle(undefined);
    setFont(undefined);
    emoji(false);
    format(false);
    text('');
    attach(undefined);
    close();
  }
  function submit(fx?: string) {
    if ((!draft.trim() && !attachment) || (real(id) && !allowed('Messages'))) return;
    if (edit) {
      act(id, { op: 'edit', id: edit.id, text: draft.trim() });
      setEdit('');
    } else {
      if (attachment?.once) {
        void submitOnce().catch((e) => toast(e.message));
        return;
      }
      if (attachment) {
        const voice = attachment.voice != null;
        message({
          url: attachment.url,
          kind: voice ? 'audio' : 'photo',
          duration: attachment.voice,
          text: voice ? 'Voice message' : 'Photo',
          fx: !draft.trim() ? fx : undefined,
        });
      }
      if (draft.trim()) message({ text: draft.trim(), fx, style, font });
    }
    resetComposer();
    focus();
  }
  const { toast } = useApp();
  const sendingOnce = useRef(false);
  async function submitOnce() {
    if (sendingOnce.current || !allowed('Messages')) return;
    sendingOnce.current = true;
    try {
      const payload = draft.trim()
        ? await upload(new Blob([draft.trim()], { type: 'text/plain' }), id, true)
        : undefined;
      const onceType = attachment ? (attachment.voice != null ? 'voice' : 'photo') : 'text';
      message({
        kind: 'once',
        onceType,
        text: onceType === 'voice' ? 'Listen once' : onceType === 'text' ? 'View once message' : 'View once photo',
        url: attachment?.url || payload,
        captionUrl: attachment ? payload : undefined,
        duration: attachment?.voice,
        font,
        style,
      });
      resetComposer();
    } finally {
      sendingOnce.current = false;
    }
  }
  function options() {
    emoji(false);
    format(false);
    input.current?.blur();
    show('Delivery');
  }
  function respond(l: Letter) {
    setTarget('');
    setReply(l.id);
    setEdit('');
    focus();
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
    <div className={`chat full crystal scene-${index} ${r.vanish ? 'vanish' : ''} ${r.bond.active ? 'bonded' : ''} `}>
      <Wallpaper look={r.vanish ? { theme: themes[7] } : look} />
      <MatchCelebration open={() => space()} />
      <ChatHeader space={() => space()} info={() => show('Info')} />
      {selected && <Selection messages={m.filter((l) => selected.includes(l.id))} close={() => select(null)} />}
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
              <span>
                <RichEmoji text={preview(reply || edit)} />
              </span>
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
        {attachment && (
          <div className="attached-photo glass">
            {attachment.voice != null ? (
              <Icon name="wave" />
            ) : attachment.once ? (
              <LockKeyhole size={22} />
            ) : (
              <img alt="Selected photo" src={attachment.url} />
            )}
            <span>{attachment.voice != null ? 'Voice note' : attachment.once ? 'View once' : 'Photo'}</span>
            <button aria-label="Remove attachment" onClick={() => attach(undefined)}>
              <X size={19} />
            </button>
          </div>
        )}
        {recording ? (
          <RecordNote
            peer={id}
            send={(note, choose) => {
              if (!choose) message(note);
              else {
                attach({ url: note.url!, once: false, voice: note.duration ?? 0 });
                options();
              }
            }}
            close={() => record(false)}
          />
        ) : (
          <div className="composer">
            <Circle
              disabled={!!edit}
              label="Add"
              className={panel === 'Add' ? 'rotated' : ''}
              onClick={() => {
                format(false);
                emoji(false);
                show('Add');
              }}
            >
              <Icon name="plus" size={23} />
            </Circle>
            <div className="compose-input">
              <textarea
                ref={input}
                rows={1}
                className={'face-' + cssName(font)}
                readOnly={attachment?.voice != null}
                placeholder={attachment?.voice != null ? 'Voice note' : attachment ? 'Add a caption' : 'bitchat'}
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
              {real(id) && !edit && !draft && !attachment && (
                <button
                  className="instant-quick"
                  aria-label="Open Instants"
                  onClick={() => {
                    if (allowed('Messages')) {
                      emoji(false);
                      format(false);
                      show('Instants');
                    }
                  }}
                >
                  <Camera size={21} />
                </button>
              )}
              <button
                className={'format-a ' + (style !== 'Normal' || font !== 'Classic' || formatting ? 'selected' : '')}
                disabled={attachment?.voice != null}
                aria-label="Text effects"
                onClick={() => {
                  emoji(false);
                  format(!formatting);
                  input.current?.blur();
                }}
              >
                Aa
              </button>
              <button
                className={'emoji-toggle ' + (emojis ? 'selected' : '')}
                disabled={attachment?.voice != null}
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
                {emojis ? <Keyboard size={21} /> : <Icon name="smile" size={22} />}
              </button>
              {draft.trim() || attachment ? (
                <HoldSend send={() => submit()} options={edit ? undefined : options} />
              ) : (
                <button
                  className="audio-icon"
                  aria-label="Voice note"
                  onClick={() => {
                    format(false);
                    record(true);
                  }}
                >
                  <Icon name="wave" size={23} />
                </button>
              )}
            </div>
          </div>
        )}
        {emojis && !recording && attachment?.voice == null && (
          <EmojiBoard
            close={() => emoji(false)}
            insert={insertEmoji}
            select={edit || attachment ? undefined : sendSticker}
          />
        )}
        {formatting && (
          <div className="format-tray" key={typeTab ? 'font' : 'style'}>
            <button className="style-option face-toggle" onClick={() => typeMode(!typeTab)}>
              <span aria-hidden="true">{typeTab ? '✦' : 'Tt'}</span>
              {typeTab ? 'Styles' : 'Fonts'}
            </button>
            {(typeTab ? typefaces : fonts).map((f) => (
              <button
                key={f}
                aria-pressed={(typeTab ? font : style) === f}
                onClick={() => {
                  if (typeTab) setFont(f);
                  else setStyle(f);
                  buzz();
                }}
                className="style-option"
              >
                <span aria-hidden="true" className={(typeTab ? 'face-' : 'format-') + cssName(f)}>
                  Aa
                </span>
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
      {panel === 'Delivery' && (
        <Delivery
          draft={draft}
          style={style}
          font={font}
          fx={draft.trim() ? desk.defaultEffect : undefined}
          once={submitOnce}
          attachment={attachment}
          reply={reply?.id}
          now={() => submit()}
          close={close}
          effects={() => show('Effects')}
          done={resetComposer}
        />
      )}
      <Drawing id={id} active={drawing} join={enableDraw} close={() => draw(false)} />

      {panel === 'Saved' && <Saved close={close} />}
      {panel === 'Private' && <Private peer={id} close={close} />}
      {(panel === 'note' || panel === 'later' || panel === 'capsule' || panel === 'live') && (
        <Notebook initial={panel} peer={id} close={close} />
      )}
      {panel === 'Menu' && (
        <Sheet title="Chat options" className="chat-options" close={close}>
          <div className="grouped">
            <Row icon={<Palette />} onClick={chooseTheme}>
              Chat theme & wallpaper
            </Row>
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
      {panel === 'Info' && (
        <Contact options={() => show('Menu')} close={close} theme={chooseTheme} space={() => space()} />
      )}
      {panel === 'Themes' && <ThemePicker close={close} back={() => show(themeOrigin)} />}
      {panel === 'Couple' && r.bond.active && couple(page, close)}
      {panel === 'Instants' && (
        <Instant
          peer={id}
          close={close}
          send={(url, onceType) => message({ kind: 'once', url, onceType, text: 'Instant' })}
        />
      )}
      {panel === 'Photos' && (
        <Sheet title="Photos" back={() => show('Add')} close={close}>
          <PhotoGrid
            peer={id}
            canOnce
            caption={draft}
            choose={async (url, once, caption, now) => {
              setEdit('');
              if (now) {
                if (once) {
                  const captionUrl = caption.trim()
                    ? await upload(new Blob([caption.trim()], { type: 'text/plain' }), id, true)
                    : undefined;
                  message({ kind: 'once', onceType: 'photo', url, captionUrl, text: 'View once photo', font, style });
                } else {
                  message({ kind: 'photo', url, text: 'Photo' });
                  if (caption.trim()) message({ text: caption.trim(), font, style });
                }
                resetComposer();
              } else {
                text(caption);
                attach({ url, once });
                close();
                focus();
              }
            }}
          />
        </Sheet>
      )}
      {panel === 'Stickers' && (
        <Sheet title="Stickers" className="stamp-sheet" close={close}>
          <EmojiBoard
            picking
            initial="sticker"
            close={close}
            insert={(key) => {
              insertEmoji(key);
              close();
            }}
            select={sendSticker}
          />
        </Sheet>
      )}
      {panel === 'Poll' && <PollForm close={close} save={message} />}
      {panel === 'Add' && (
        <Sheet title="Add to Chat" className="chat-add" close={close}>
          <div className="grouped add-tools">
            <Row icon={<ListChecks />} onClick={() => show('Menu')}>
              Chat options
            </Row>
            {r.bond.active && (
              <Row icon={<Icon className="heart-symbol" name="heart" />} onClick={() => space('Make Love')}>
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
            {!edit && !attachment && (
              <Row icon={<Sticker />} onClick={() => show('Stickers')}>
                Stickers
              </Row>
            )}
            {real(id) && !edit && !attachment && (
              <Row
                icon={<Camera />}
                onClick={() => {
                  if (allowed('Messages')) show('Instants');
                }}
              >
                Instants
              </Row>
            )}
            <Row icon={<Picture />} onClick={() => show('Photos')}>
              Photos
            </Row>
            {!draft.trim() && !attachment && (
              <Row
                icon={<Icon name="wave" />}
                onClick={() => {
                  close();
                  record(true);
                }}
              >
                Voice Note
              </Row>
            )}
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
            <Row icon={<Palette />} onClick={chooseTheme}>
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
      {panel === 'Effects' && (
        <EffectPicker
          text={draft || (attachment?.voice != null ? 'Voice note' : attachment ? 'Photo' : '')}
          edit={text}
          send={submit}
          close={close}
        />
      )}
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
            attach(undefined);
            setEdit(chosen.id);
            focus();
          }}
        />
      )}
      {play && <ScreenEffect name={play.fx!} text={play.text} key={play.id} end={() => playEffect(null)} />}
    </div>
  );
}
