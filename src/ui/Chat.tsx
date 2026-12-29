import { SharedChatStickers, visualPlacements } from './Placement';
import { composerDraft } from './composer-drafts';
import { Bookmark, Camera, X } from './symbols';
import dynamic from 'next/dynamic';
import { PanelLeftOpen, Maximize2 } from 'lucide-react';
import { useLiveMode } from './LiveMode';
import { DraftExpressions, EmojiKey, RichEmoji } from './GlassEmoji';
import { upload } from './api';
import { VideoPicker } from './Video';
import { Film } from 'lucide-react';
import { Delivery } from './Delivery';
import { ThemePicker, Wallpaper, effectiveLook } from './Wallpaper';
import { Results, useScrollback } from './History';
import { Notebook } from './Notebook';
import { Private } from './Private';
import { Selection, Saved } from './Select';
import { CalendarClock, Gift, BookOpen, ListChecks, LockKeyhole, CheckCircle2 } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleDashed, Image as Picture, Palette, PenLine, Keyboard, Tag } from 'lucide-react';
import { fonts, typefaces, preview, real, screenEffects, themes, uid, type Draft, type Letter } from '@/lib/model';
import { useApp } from './store';
import { Icon } from './icons';
import { Avatar, Circle, Dots, Row, HoldSend, Sheet } from './UI';
import { EmojiBoard } from './EmojiBoard';
import { Drawing } from './Draw';
import { PhotoGrid } from './Photos';
import { RecordNote } from './Audio';
import { Bubble, Tapbacks, Timestamp } from './Bubbles';
import { Contact } from './Contact';
import { NicknameEditor } from './Nickname';
import { cssName, EffectPicker, ScreenEffect } from './Effects';
import './chat.css';

const Instant = dynamic(() => import('./Instant'));
type Panel =
  | 'Instants'
  | 'Delivery'
  | 'Menu'
  | 'capsule'
  | 'live'
  | 'later'
  | 'note'
  | 'Saved'
  | 'Private'
  | 'Info'
  | 'Nickname'
  | 'Themes'
  | 'Photos'
  | 'Videos'
  | 'Add'
  | 'Effects'
  | 'Couple'
  | '';
const typeTime = () => performance.now();
function ChatHeader({ info, live }: { info: () => void; live: ReactNode }) {
  const [query, change] = useState(''),
    [searching, toggle] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  function stop() {
    change('');
    field.current?.blur();
    toggle(false);
  }
  const { back, displayName, split, setSplit, chatId: id, people, startCall, room, now, unreadTotal } = useApp(),
    p = people[id];
  const online = p.activeMs && p.activity !== 'Away' && now - p.activeMs < 32000;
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
          : '';

  return (
    <header className={'chat-header compact' + (searching ? ' thread-search-active' : '')}>
      <div className="header-leading">
        <Circle className="nav-back" label="Back" onClick={searching ? stop : back}>
          <Icon name="back" size={23} />
          {unreadTotal > 0 && <b>{unreadTotal > 999 ? '999+' : unreadTotal}</b>}
        </Circle>
        {!searching && (
          <Circle
            className="split-switch"
            label={split ? 'Full screen chat' : 'Show conversations'}
            onClick={() => setSplit(!split)}
          >
            {split ? <Maximize2 size={17} /> : <PanelLeftOpen size={18} />}
          </Circle>
        )}
        {!searching && live}
      </div>
      <div className="identity">
        <button className="chat-person glass-title" onClick={info} aria-label="Contact Info" title={activity}>
          <span className="header-pic">
            <Avatar person={p} size={52} />
            {online && <i className="status-dot" aria-label={activity} />}
          </span>
          <span className="name-chip glass">
            <b>{displayName(id)}</b>
            <Icon name="right" size={12} />
          </span>
          <small className="activity-text" suppressHydrationWarning>
            {activity}
          </small>
        </button>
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
      {searching && !!query.trim() && (
        <div className="thread-results glass scroll">
          <Results query={query} peer={id} close={stop} />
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
    sendStickers,
    buzz,
    brushTarget,
    setBrushTarget,
    allowed,
    restricted,
    markRead,
  } = useApp();
  const { focusMessage, displayName, closing, call, openSpace, setOpenSpace } = useApp();
  const r = room(id),
    pref = desk.prefs[id],
    look = effectiveLook(pref, r.bond),
    index = r.vanish ? 7 : themes.findIndex((k) => k === look.theme);
  const [attachment, attach] = useState<{
    url: string;
    once: boolean;
    voice?: number;
  }>();
  const [themeOrigin, rememberThemeOrigin] = useState<Panel>('Info');
  function chooseTheme() {
    rememberThemeOrigin(panel);
    show('Themes');
  }
  const [selfieReply, setSelfieReply] = useState('');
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
  const savedDraft = composerDraft(user.id, id, 'chat');
  const [restored] = useState(() => (r.vanish ? { text: '', reply: '' } : savedDraft.read()));
  const [draft, setDraft] = useState(restored.text),
    [replyId, setReply] = useState(restored.reply || ''),
    [editId, setEdit] = useState(''),
    [target, setTarget] = useState('');
  const [play, playEffect] = useState<Letter | null>(null),
    [puff, setPuff] = useState(''),
    [jump, showJump] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    list = useRef<HTMLDivElement>(null),
    bottom = useRef(true),
    lastType = useRef(0);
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
  const messageById = new Map(m.map((v) => [v.id, v]));
  const selfLast = m.findLast((l) => l.by === user.id && !l.failed && !l.sending);
  const received = m.findLast((l) => l.by === id)?.id;
  const lastEffect = useRef(last?.id);
  const close = () => show('');
  function space(initial = '') {
    setPage(initial);
    show('Couple');
  }
  useEffect(() => {
    if (openSpace !== id) return;
    const t = setTimeout(() => {
      setOpenSpace('');
      show('Couple');
    }, 0);
    return () => clearTimeout(t);
  }, [id, openSpace, setOpenSpace]);
  function focus() {
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  const live = useLiveMode(
    id,
    draft,
    !!draft || !!attachment || !!edit,
    !!edit || !!attachment || recording || closing || !!call || restricted('Messages') || drawing || !!panel,
  );
  useEffect(() => {
    if (live.active && lastType.current) {
      lastType.current = 0;
      act(id, { op: 'typing', stop: true });
    }
    // The ordinary typing indicator must not overlap accepted live mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.active, id]);
  function text(v: string) {
    setDraft(v);
    if (live.active) live.share(v);
    if (!editId && !r.vanish && !attachment?.once) savedDraft.write(v, replyId);
    if (!live.active && !v && lastType.current) {
      lastType.current = 0;
      act(id, { op: 'typing', stop: true });
    }
    if (!live.active && v && real(id) && (!lastType.current || typeTime() - lastType.current > 1500)) {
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
    message({
      kind: 'sticker',
      sticker,
      mini,
      text: mini ? 'Custom emoji' : 'Sticker',
    });
    emoji(false);
  }
  function resetComposer() {
    setReply('');
    setStyle(undefined);
    setFont(undefined);
    emoji(false);
    format(false);
    if (editId) setDraft(r.vanish ? '' : savedDraft.read().text);
    else {
      text('');
      if (attachment?.once || r.vanish) savedDraft.write('');
    }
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
    if (!r.vanish && !attachment?.once) savedDraft.write(editId ? savedDraft.read().text : draft, l.id);
    if (editId) setDraft(r.vanish ? '' : savedDraft.read().text);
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
    if (n)
      n.scrollTo({
        top: n.scrollHeight,
        behavior: smooth ? 'smooth' : 'instant',
      });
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
    const thread = list.current?.querySelector('.thread');
    if (thread) ob.observe(thread);
    return () => {
      ob.disconnect();
    };
  }, []);
  const readVisible = useEffectEvent(() => {
    if (
      received &&
      !closing &&
      !panel &&
      !drawing &&
      !call &&
      !gap &&
      bottom.current &&
      !document.hidden &&
      list.current?.offsetWidth
    )
      markRead(id, received);
  });
  useEffect(() => {
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => readVisible());
    };
    // Check after DOM layout and after an overlay is dismissed. The target
    // receipt is the newest rendered incoming letter, not an unseen later one.
    const observer = new MutationObserver((records) => {
      if (
        records.some((r) =>
          [...r.addedNodes, ...r.removedNodes].some(
            (n) => n instanceof Element && (n.matches('[data-layer]') || n.querySelector('[data-layer]')),
          ),
        )
      )
        check();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', check);
    };
  }, [received, panel, closing, drawing, call, gap, jump]);
  const onLastMessage = useEffectEvent(() => {
    if (bottom.current || last?.by === user.id) scroll();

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
  }, [last?.id, received, typing, r.bond.active, r.vanish]);

  useLayoutEffect(() => {
    const el = list.current;
    if (el && bottom.current && live.connected) el.scrollTop = el.scrollHeight;
  }, [live.preview, live.connected]);

  const stickerItems = useMemo(() => visualPlacements(m), [m]);
  const stickerAnchors = useMemo(
    () =>
      new Set(
        r.letters
          .filter((l) => !l.sending && !l.failed && !l.ephemeral && l.kind !== 'once' && l.fx !== 'Invisible Ink')
          .map((l) => l.id),
      ),
    [r.letters],
  );
  return (
    <div className={`chat full crystal scene-${index} ${r.vanish ? 'vanish' : ''} `}>
      <Wallpaper look={r.vanish ? { theme: themes[7] } : look} />
      <ChatHeader live={live.button} info={() => show('Info')} />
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
                  stickerItems={stickerItems.get(l.id)}
                  stickerAnchor={stickerAnchors.has(l.id) ? l.id : undefined}
                  quoted={l.reply ? messageById.get(l.reply) : undefined}
                  tail={!next || next.by !== l.by || next.at - l.at > 3600000}
                  start={stamp || prev?.by !== l.by}
                  receipt={selfLast?.id === l.id || !!l.sending}
                  actions={() => {
                    if (!r.letters.some((x) => x.id === l.id)) {
                      select([l.id]);
                      return;
                    }
                    input.current?.blur();
                    emoji(false);
                    setTarget(l.id);
                    format(false);
                  }}
                  reply={() => respond(l)}
                  selfie={() => {
                    setSelfieReply(l.id);
                    emoji(false);
                    format(false);
                    show('Instants');
                  }}
                  replay={() => playEffect({ ...l, id: uid() })}
                  space={space}
                  removed={puff === l.id}
                />
              </div>
            );
          })}
          {!m.length && (
            <div className="intro-person">
              <Avatar person={people[id]} size={74} />
              <h3>{displayName(id)}</h3>
            </div>
          )}
          {live.bubble}
          {typing && !live.active && (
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
      <SharedChatStickers
        canvas={list}
        messages={m}
        context={'chat:' + id}
        post={(source, placement, stickerId) => act(id, { op: 'place', id: source, placement, stickerId })}
        closePicker={() => {
          setTarget('');
          emoji(false);
        }}
      />
      <div className="composer-wrap">
        {live.bar}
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
              type="button"
              aria-label={edit ? 'Cancel edit' : 'Cancel reply'}
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                if (edit) setDraft(r.vanish ? '' : savedDraft.read().text);
                else if (!r.vanish && !attachment?.once) savedDraft.write(draft);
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
                attach({
                  url: note.url!,
                  once: false,
                  voice: note.duration ?? 0,
                });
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
              <DraftExpressions text={draft} />
              <textarea
                ref={input}
                rows={1}
                className={'face-' + cssName(font)}
                readOnly={attachment?.voice != null}
                placeholder={attachment?.voice != null ? 'Voice note' : attachment ? 'Add a caption' : 'Message'}
                aria-label="bitchat"
                onFocus={() => emoji(false)}
                maxLength={5000}
                onPaste={(e) => {
                  const el = e.currentTarget;
                  const size =
                    el.value.length -
                    (el.selectionEnd - el.selectionStart) +
                    e.clipboardData.getData('text/plain').length;
                  if (size > 5000) {
                    e.preventDefault();
                    toast('That paste would exceed 5,000 characters. Send it in parts.');
                  }
                }}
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
                      setSelfieReply('');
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
                {emojis ? <Keyboard size={21} /> : <EmojiKey />}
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
            placementSource={r.letters.findLast((l) => stickerAnchors.has(l.id))?.id}
            placementContext={'chat:' + id}
            close={() => emoji(false)}
            insert={insertEmoji}
            select={edit || attachment ? undefined : sendSticker}
            sharePack={(p) => {
              message({
                kind: 'pack',
                text: 'Sticker pack · ' + p.name,
                bundle: p,
              });
              emoji(false);
            }}
            selectMany={(tokens) => {
              sendStickers(id, tokens, reply?.id);
              setReply('');
              emoji(false);
              bottom.current = true;
            }}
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

            <Row icon={<Tag />} onClick={() => show('Nickname')}>
              {pref?.nickname ? 'Change nickname' : 'Set nickname'}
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
        <Contact options={() => show('Menu')} close={close} theme={chooseTheme} space={() => space()} notebook={show} />
      )}
      {panel === 'Nickname' && <NicknameEditor peer={id} close={close} back={() => show('Menu')} />}
      {panel === 'Themes' && <ThemePicker close={close} back={() => show(themeOrigin)} />}
      {panel === 'Couple' && r.bond.active && couple(page, close)}
      {panel === 'Instants' && (
        <Instant
          peer={id}
          close={close}
          selfie={!!selfieReply}
          send={(url, onceType) => {
            const shot = {
              kind: 'once' as const,
              url,
              onceType,
              text: 'Instant',
            };
            if (!selfieReply) return message(shot);
            // A camera reaction must leave the text composer and reply target intact.
            send(id, { ...shot, reply: selfieReply });
            bottom.current = true;
            close();
          }}
        />
      )}
      {panel === 'Videos' && (
        <Sheet title="Videos" back={() => show('Add')} close={close} locked={false}>
          <VideoPicker
            peer={id}
            close={close}
            done={(url, caption) => {
              send(id, { kind: 'video', url, text: 'Video' });
              if (caption) send(id, { text: caption });
            }}
          />
        </Sheet>
      )}
      {panel === 'Photos' && (
        <Sheet title="Photos" back={() => show('Add')} close={close}>
          <PhotoGrid
            peer={id}
            canOnce
            caption={draft}
            batchDone={resetComposer}
            choose={async (url, once, caption, now, batch) => {
              setEdit('');
              if (now) {
                if (once) {
                  const captionUrl = caption.trim()
                    ? await upload(new Blob([caption.trim()], { type: 'text/plain' }), id, true)
                    : undefined;
                  const note = {
                    kind: 'once',
                    onceType: 'photo',
                    url,
                    captionUrl,
                    text: 'View once photo',
                    font,
                    style,
                  } as const;
                  if (batch) send(id, note);
                  else message(note);
                } else {
                  const publish = batch ? (d: Draft) => send(id, d) : message;
                  publish({ kind: 'photo', url, text: 'Photo' });
                  if (caption.trim()) publish({ text: caption.trim(), font, style });
                }
                if (!batch) resetComposer();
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
      {panel === 'Add' && (
        <Sheet title="Add to Chat" className="chat-add" close={close}>
          <div className="grouped add-tools">
            <Row icon={<Picture />} onClick={() => show('Photos')}>
              Photos
            </Row>
            <Row icon={<Film />} onClick={() => show('Videos')}>
              Videos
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
            <Row icon={<ListChecks />} onClick={() => show('Menu')}>
              Chat options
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
            setDraft(chosen.text);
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
