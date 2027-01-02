import { Bookmark, Camera, Heart, Plus, X } from './symbols';
import dynamic from 'next/dynamic';
import { upload } from './api';
import { clipCover } from './clip';
import { RichEmoji, Gem } from './GlassEmoji';
import { hasPhoto } from '@/lib/model';
import { Bin } from '@/ui/icons';
import { Report } from './Safety';
import {
  SlidersHorizontal,
  Flag,
  Clapperboard,
  PanelsTopLeft,
  CircleDashed,
  Video,
  MapPin,
  Type,
  Users,
  RefreshCw,
} from 'lucide-react';
import { real } from '@/lib/model';
import { useEffectEvent, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Ellipsis, Image as ImageIcon, MessageCircle, Star, Volume2, VolumeX } from 'lucide-react';
import { ago, dayMs, firstName, uid, type Moment } from '@/lib/model';
import { useApp } from './store';
import { Icon } from './icons';
import { Avatar, Circle, Confirm, Empty, Row, SendButton, Sheet, Switch, useEscape } from './UI';
import { PhotoGrid } from './Photos';
import './social.css';
const PhotoLab = dynamic(() => import('./PhotoLab'));

const Instant = dynamic(() => import('./Instant'));

function useStories() {
  const { now, posts, user, people, desk, friendships } = useApp();
  const friends = new Set(friendships.filter((f) => f.accepted).map((f) => f.person.id));
  const active = posts.filter(
    (p) =>
      p.story &&
      people[p.by] &&
      now - p.at < dayMs &&
      (p.audience !== 'public' || p.by === user.id || people[p.by].friend || friends.has(p.by)),
  );
  const owners = Array.from(new Set(active.map((s) => s.by))).sort((a, b) =>
    a === user.id ? -1 : b === user.id ? 1 : 0,
  );
  const segments = (id: string) => active.filter((s) => s.by === id).reverse();
  return {
    owners,
    segments,
    seen: (id: string) => segments(id).every((s) => desk.seen.includes(s.id)),
    all: owners.flatMap(segments),
  };
}
function StoryRail({ create }: { create: () => void }) {
  const { people, user, showStory, desk } = useApp(),
    { owners, segments, seen } = useStories();
  const mine = owners.includes(user.id);
  return (
    <div className="story-rail rail">
      <div className="story-tile">
        <button onClick={() => (mine ? showStory(segments(user.id)[0].id) : create())}>
          <Avatar person={user} size={70} ring={!mine ? '' : seen(user.id) ? 'seen' : 'story'} />
          <span>Your moment</span>
        </button>
        <button aria-label="Add story" className="add-story" onClick={create}>
          <Plus size={17} strokeWidth={3.2} />
        </button>
      </div>
      {owners
        .filter((o) => o !== user.id)
        .map((o) => (
          <div key={o} className="story-tile">
            <button
              onClick={() => showStory((segments(o).find((v) => !desk.seen.includes(v.id)) || segments(o)[0]).id)}
            >
              <Avatar person={people[o]} size={70} ring={seen(o) ? 'seen' : 'story'} />
              <span>{people[o].username || firstName(people[o])}</span>
            </button>
          </div>
        ))}
    </div>
  );
}
export function StoryViewer() {
  const { people, showStory, story, user, desk, update, postChange, send, buzz, toast, now } = useApp(),
    { all, segments } = useStories();
  const post = all.find((s) => s.id === story),
    [paused, pause] = useState(false),
    [text, input] = useState(''),
    [beat, set] = useState(false),
    [sound, audible] = useState(false),
    [length, setLength] = useState(0),
    [hidden, setHidden] = useState(false);
  const scrollAt = useRef(-Infinity);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  const started = useRef({ t: 0, x: 0, y: 0 }),
    reply = useRef<HTMLInputElement>(null),
    bar = useRef<HTMLElement>(null),
    video = useRef<HTMLVideoElement>(null);
  function close() {
    showStory('');
  }
  useEscape(close);
  function next(direction = 1) {
    const i = all.findIndex((p) => p.id === story) + direction;
    input('');
    if (i < 0) {
      if (bar.current) {
        bar.current.getAnimations().forEach((a) => (a.currentTime = 0));
      }
      return;
    }
    setLength(0);
    pause(false);
    showStory(all[i]?.id || '');
  }
  const present = !!post;
  const track = useEffectEvent(() => {
    if (!post) {
      close();
      return;
    }
    if (!desk.seen.includes(story))
      update((d) => {
        d.seen.push(story);
      });
  });
  const browse = useEffectEvent((n: number) => next(n));
  useEffect(() => {
    track();
    const arrows = (e: KeyboardEvent) => {
      if (document.activeElement !== reply.current) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') browse(1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') browse(-1);
      }
    };
    document.addEventListener('keydown', arrows);
    return () => document.removeEventListener('keydown', arrows);
  }, [story, present]);
  useEffect(() => {
    if (paused || hidden || text) video.current?.pause();
    else void video.current?.play().catch(() => {});
  }, [paused, story, hidden, text]);
  if (!post) return null;
  const p = people[post.by],
    group = segments(p.id),
    index = group.findIndex((s) => s.id === story),
    me = post.by === user.id,
    liked = post.hearts.includes(user.id);
  function up(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    pause(false);
    const v = started.current;
    if (e.clientY - v.y < -60 && Math.abs(e.clientX - v.x) < 60) return next();
    if (e.clientY - v.y > 65) {
      close();
      return;
    }
    if (Math.abs(e.clientX - v.x) > 55) {
      next(e.clientX > v.x ? -1 : 1);
      return;
    }
    if (performance.now() - v.t < 320) next(e.clientX - r.left < r.width * 0.33 ? -1 : 1);
  }
  return (
    <div data-layer className="story-view full" key={story}>
      <div
        className="story-frame"
        onWheel={(event) => {
          if (event.ctrlKey || paused || text) return;
          const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
          const t = performance.now();
          if (Math.abs(delta) < (event.deltaMode ? 1 : 12) || t - scrollAt.current < 480) return;
          scrollAt.current = t;
          next(delta > 0 ? 1 : -1);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          started.current = {
            x: e.clientX,
            y: e.clientY,
            t: performance.now(),
          };
          pause(true);
        }}
        onPointerUp={up}
        onPointerCancel={() => pause(false)}
      >
        {post.video ? (
          <video
            playsInline
            muted={!sound}
            autoPlay
            loop
            onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
            src={post.video}
            poster={post.pic}
            ref={video}
          />
        ) : (
          <img src={post.pic} alt={post.text} />
        )}
        {beat && (
          <span className="heart-burst">
            <Icon name="heart" size={88} />
          </span>
        )}
        <div className="story-caption">
          <p>
            <RichEmoji text={post.text} />
          </p>
          {post.place && <span>{post.place}</span>}
        </div>
      </div>
      <div className="story-nav">
        <div className="progress-segs">
          {group.map((s, i) => (
            <span key={s.id}>
              <i
                ref={i === index ? bar : null}
                className={i === index ? 'current' : ''}
                style={{
                  width: i < index ? '100%' : '0%',
                  animationDuration: s.video && length ? length + 's' : undefined,
                  animationPlayState: paused || hidden || text ? 'paused' : 'running',
                }}
                onAnimationEnd={() => {
                  if (i === index) next();
                }}
              />
            </span>
          ))}
        </div>
        <div>
          <Avatar person={p} size={38} />
          <b>{me ? 'Your moment' : p.username ? '@' + p.username : p.name}</b>
          <small>{ago(post.at, now)}</small>
          {post.video && (
            <button aria-label={sound ? 'Mute story' : 'Unmute story'} onClick={() => audible(!sound)}>
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
          )}
          <button aria-label="Close story" onClick={close}>
            <X size={29} />
          </button>
        </div>
      </div>
      {me ? (
        <div className="story-actions">
          <button onClick={() => postChange(post.id, 'highlight')}>
            <Star fill={post.highlighted ? 'currentColor' : 'none'} />
            {post.highlighted ? 'In Highlights' : 'Add to Highlights'}
          </button>
        </div>
      ) : (
        <form
          className="story-actions"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            send(post.by, { kind: 'post', text: post.text || 'Story', url: post.id }, false);
            send(post.by, { text: text.trim() });
            toast('Reply sent');
            close();
          }}
        >
          <input
            ref={reply}
            aria-label="Send message"
            value={text}
            onChange={(e) => input(e.target.value)}
            onFocus={() => pause(true)}
            onBlur={() => pause(false)}
            maxLength={1500}
          />
          {text.trim() ? (
            <SendButton label="Send story reply" />
          ) : (
            <button
              type="button"
              aria-label="Like story"
              className={liked ? 'liked' : ''}
              onClick={() => {
                buzz();
                postChange(post.id, 'like');
                if (!liked) {
                  set(true);
                  send(post.by, { text: '❤️' }, false);
                  setTimeout(() => set(false), 850);
                }
              }}
            >
              <Heart size={28} fill={liked ? 'currentColor' : 'none'} />
            </button>
          )}
        </form>
      )}
    </div>
  );
}
function Comments({ p, close }: { p: Moment; close: () => void }) {
  const { people, postChange, user } = useApp(),
    [v, set] = useState('');
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet title="Comments" close={close} className="comment-sheet">
      <div className="comments">
        {p.comments.map((c) => (
          <article key={c.id}>
            <Avatar person={people[c.by] || user} size={36} />
            <div>
              <b>{people[c.by]?.username || 'Friend'}</b>
              <p>
                <RichEmoji text={c.text} />
              </p>
              <button
                onClick={() => {
                  set('@' + (people[c.by]?.username || 'friend') + ' ');
                  input.current?.focus();
                }}
              >
                Reply
              </button>
            </div>
          </article>
        ))}
        {!p.comments.length && <Empty icon={<MessageCircle size={42} />} text="No comments yet" />}
        <div className="comment-compose">
          <div className="quick-emoji">
            {['❤️', '🙌', '🔥', '😂', '😍', '😮', '👏', '🥹'].map((e) => (
              <button
                key={e}
                onClick={() => {
                  set(v + e);
                  input.current?.focus();
                }}
              >
                <Gem glyph={e} />
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (v.trim()) postChange(p.id, 'comment', v.trim());
              set('');
            }}
          >
            <Avatar person={user} size={37} />
            <input
              aria-label="Add a comment"
              ref={input}
              maxLength={500}
              value={v}
              onChange={(e) => set(e.target.value)}
            />
            <SendButton label="Post comment" disabled={!v.trim()} />
          </form>
        </div>
      </div>
    </Sheet>
  );
}
function Clip({ p }: { p: Moment }) {
  const el = useRef<HTMLVideoElement>(null),
    [mute, muted] = useState(true),
    [broken, fail] = useState(false);
  const { story, viewPost } = useApp();
  useEffect(() => {
    const v = el.current!;
    let visible = false;
    const play = () => {
      if (visible && !document.hidden && !story && (!viewPost || v.closest('.post-viewer')))
        void v.play().catch(() => {});
      else v.pause();
    };
    document.addEventListener('visibilitychange', play);
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.6;
        play();
      },
      { threshold: 0.6 },
    );
    observer.observe(v);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', play);
      v.pause();
    };
  }, [story, viewPost]);
  return (
    <>
      <video
        ref={el}
        onError={() => fail(true)}
        preload="metadata"
        src={p.video}
        poster={p.pic}
        muted={mute}
        loop
        playsInline
      />
      <button
        className="clip-mute"
        aria-label={broken ? 'Retry video' : 'Toggle sound'}
        onClick={(e) => {
          e.stopPropagation();
          if (broken) {
            fail(false);
            el.current?.load();
            void el.current?.play().catch(() => fail(true));
            return;
          }
          muted(!mute);
        }}
      >
        {broken ? <RefreshCw size={17} /> : mute ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
    </>
  );
}
function Card({ p }: { p: Moment }) {
  const {
    people,
    desk,
    now,
    user,
    open,
    share,
    showStory,
    postChange,
    showPhoto,
    showPost,
    buzz,
    toast,
    displayName,
    find,
    tabTo,
  } = useApp();
  const [report, reporting] = useState(false);
  const owner = people[p.by],
    liked = p.hearts.includes(user.id),
    saved = desk.saved.includes(p.id),
    mine = p.by === user.id,
    ring = p.story && now - p.at < dayMs;
  const [comments, discuss] = useState(false),
    [burst, show] = useState(0),
    [menu, setMenu] = useState(false),
    [del, confirm] = useState(false);
  const last = useRef(0);
  function like() {
    buzz();
    postChange(p.id, 'like');
  }
  function tap() {
    const t = Date.now();
    if (t - last.current < 310) {
      if (!liked) like();
      show(t);
      last.current = 0;
    } else last.current = t;
  }
  if (!owner) return null;
  const name = mine ? user.name : displayName(p.by);
  function profile() {
    showPost('');
    if (mine) tabTo('Profile');
    else find({ title: 'Find People', profileId: p.by });
  }
  return (
    <article className="post-card" data-story={ring || undefined}>
      <div className="post-head">
        <button
          aria-label={owner.name}
          onClick={() =>
            ring ? showStory(p.id) : hasPhoto(owner.pic) ? showPhoto({ url: owner.pic, temporary: true }) : profile()
          }
        >
          <Avatar person={owner} size={35} ring={ring ? (desk.seen.includes(p.id) ? 'seen' : 'story') : ''} />
        </button>
        <button className="post-name" onClick={profile}>
          <b>{name}</b>
          <small>
            {p.place || ago(p.at, now)}
            {p.duo && ' · Duo'}
            {!!p.retakes && ' · ' + p.retakes + (p.retakes === 1 ? ' retake' : ' retakes')}
          </small>
        </button>
        {ring && (
          <button className="open-story" aria-label={'View story by ' + owner.name} onClick={() => showStory(p.id)}>
            <CircleDashed size={20} />
          </button>
        )}
        <button title="Post options" className="more-post" onClick={() => setMenu(true)}>
          <Ellipsis size={23} />
        </button>
      </div>
      <div
        className="post-body"
        onClick={tap}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu(true);
        }}
      >
        {p.video ? <Clip p={p} /> : <img loading="lazy" decoding="async" src={p.pic} alt={p.text || 'Moment'} />}
        {burst !== 0 && (
          <span className="heart-burst" key={burst} onAnimationEnd={() => show(0)}>
            <Icon name="heart" size={106} />
          </span>
        )}
      </div>
      <div className="post-actions">
        <button aria-label={liked ? 'Unlike' : 'Like'} className={liked ? 'liked' : ''} onClick={like}>
          <Heart size={27} fill={liked ? 'currentColor' : 'none'} strokeWidth={2.1} />
        </button>
        <button aria-label="Comments" onClick={() => discuss(true)}>
          <Icon name="comment" size={27} />
        </button>
        <button aria-label="Share to Chat" onClick={() => share(p)}>
          <Icon name="share" size={28} />
        </button>
        <button
          aria-label={saved ? 'Remove bookmark' : 'Bookmark'}
          onClick={() => {
            postChange(p.id, 'save');
            if (!saved) toast('Saved to Profile');
          }}
        >
          <Bookmark size={26} strokeWidth={2.05} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="post-caption">
        <b>
          {(p.count + p.hearts.length).toLocaleString('en-US')} {p.count + p.hearts.length === 1 ? 'like' : 'likes'}
        </b>
        {p.text && (
          <p>
            <b>{name}</b> <RichEmoji text={p.text} />
          </p>
        )}
        <button onClick={() => discuss(true)}>
          {p.comments.length
            ? 'View ' + (p.comments.length > 1 ? `all ${p.comments.length} comments` : '1 comment')
            : 'Add a comment'}
        </button>
        <small>{ago(p.at, now)}</small>
      </div>
      {comments && <Comments p={p} close={() => discuss(false)} />}
      {report && <Report id={p.by} kind="Moment" item={p.id} close={() => reporting(false)} />}
      {menu && (
        <Sheet title={owner.name} close={() => setMenu(false)}>
          <div className="grouped">
            <Row
              icon={<ImageIcon />}
              onClick={() => {
                setMenu(false);
                hasPhoto(p.pic) && showPhoto({ url: p.pic, temporary: true });
              }}
            >
              View Photo
            </Row>
            {!mine && (
              <Row
                icon={<Icon name="Messages" />}
                onClick={() => {
                  setMenu(false);
                  open(p.by);
                }}
              >
                Message
              </Row>
            )}
            <Row
              icon={<Icon name="share" />}
              onClick={() => {
                setMenu(false);
                share(p);
              }}
            >
              Share to Chat
            </Row>
            {!mine && real(p.by) && (
              <Row
                danger
                icon={<Flag />}
                onClick={() => {
                  setMenu(false);
                  reporting(true);
                }}
              >
                Report Moment
              </Row>
            )}
            {mine && (
              <>
                <Row
                  icon={<Star />}
                  onClick={() => {
                    postChange(p.id, 'highlight');
                    setMenu(false);
                  }}
                >
                  {p.highlighted ? 'Remove from Highlights' : 'Add to Highlights'}
                </Row>
                <Row
                  icon={<Bin />}
                  danger
                  onClick={() => {
                    setMenu(false);
                    confirm(true);
                  }}
                >
                  Delete Moment
                </Row>
              </>
            )}
          </div>
        </Sheet>
      )}
      {del && (
        <Confirm
          title="Delete Moment?"
          text="This moment will be permanently removed."
          action={() => {
            postChange(p.id, 'delete');
            showPost('');
          }}
          close={() => confirm(false)}
        />
      )}
    </article>
  );
}
export function PostViewer() {
  const { viewPost, showPost, posts } = useApp();
  const p = posts.find((v) => v.id === viewPost);
  return (
    <Sheet title="Moment" close={() => showPost('')} className="post-viewer">
      {p ? <Card p={p} /> : <Empty icon={<ImageIcon />} text="Moment expired" />}
    </Sheet>
  );
}
export function CreateMoment({ close, startCamera = false }: { close: () => void; startCamera?: boolean }) {
  const [editing, editPhoto] = useState<File>();
  const [camera, shoot] = useState(startCamera),
    [single, one] = useState(false),
    [clip, setClip] = useState<{ file: File; url: string }>(),
    [meta, details] = useState<{ duo: boolean; retakes: number }>(),
    file = useRef<HTMLInputElement>(null),
    [capture, setCapture] = useState<Blob>();
  const [audience, setAudience] = useState<'friends' | 'mutual' | 'public' | 'close'>('friends');
  const { publish, user, error, toast, desk } = useApp(),
    [pic, choose] = useState(''),
    [text, set] = useState(''),
    [place, where] = useState(''),
    [story, include] = useState(true),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (capture && pic.startsWith('blob:')) return () => URL.revokeObjectURL(pic);
  }, [capture, pic]);
  useEffect(() => {
    if (clip) return () => URL.revokeObjectURL(clip.url);
  }, [clip]);
  async function selectVideo(v: File) {
    wait(true);
    try {
      const cover = await clipCover(v);
      setClip({ file: v, url: URL.createObjectURL(v) });
      setCapture(cover);
      choose(URL.createObjectURL(cover));
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  function resetPhoto() {
    setClip(undefined);
    details(undefined);
    setCapture(undefined);
    choose('');
  }
  async function save() {
    if (!pic || busy) return;
    wait(true);
    try {
      // Leave Duo photos on-device until the audience and Share are confirmed.
      const src = capture ? await upload(capture, undefined, false, true, true) : pic;
      const video = clip ? await upload(clip.file, undefined, false, true, true) : undefined;
      await publish({
        video,
        ...meta,
        id: uid(),
        pic: src,
        text: text.trim(),
        by: user.id,
        at: Date.now(),
        place,
        story,
        audience: !story && audience === 'public' ? 'friends' : audience,
        hearts: [],
        comments: [],
        count: 0,
      });
      close();
      toast('Moment shared');
    } catch (e) {
      error(e);
      wait(false);
    }
  }
  function preparePhoto(blob: Blob) {
    setCapture(blob);
    choose(URL.createObjectURL(blob));
  }
  if (editing)
    return (
      <PhotoLab
        source={editing}
        cancel={() => editPhoto(undefined)}
        done={async (file) => {
          preparePhoto(file);
          editPhoto(undefined);
        }}
        canOnce={false}
        initialOnce={false}
        initialCaption=""
      />
    );
  if (camera)
    return (
      <Instant
        single={single}
        moment={(file, info) => {
          details(info);
          preparePhoto(file);
          setAudience('friends');
          shoot(false);
        }}
        close={() => (startCamera ? close() : shoot(false))}
      />
    );
  return (
    <Sheet
      className="moment-compose"
      title="New Moment"
      close={close}
      locked={busy}
      back={pic && !busy ? resetPhoto : undefined}
    >
      {pic ? (
        <div className="form-block">
          {clip ? (
            <video src={clip.url} poster={pic} controls playsInline className="vault-cover" />
          ) : (
            <div className="moment-photo">
              <img src={pic} className="vault-cover" alt="Selected photo" />
              {capture && (
                <button
                  type="button"
                  className="edit-moment"
                  onClick={() => editPhoto(new File([capture], 'moment.jpg', { type: capture.type }))}
                >
                  <SlidersHorizontal size={17} />
                  Edit photo
                </button>
              )}
            </div>
          )}
          <label className="moment-copy">
            <span>
              <Type size={16} />
              Caption
            </span>
            <textarea
              aria-label="Write a caption"
              rows={2}
              maxLength={1000}
              value={text}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <label className="moment-copy">
            <span>
              <MapPin size={16} />
              Location
            </span>
            <input aria-label="Add location" maxLength={55} value={place} onChange={(e) => where(e.target.value)} />
          </label>
          <div className="grouped">
            <Row
              end={
                <select
                  aria-label="Audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as typeof audience)}
                >
                  <option value="friends">Friends</option>
                  <option value="close" disabled={!user.closeFriends?.length}>
                    Close Friends
                  </option>
                  {!desk.privateAccount && <option value="mutual">Friends of friends</option>}
                  {story && !desk.privateAccount && <option value="public">Public story</option>}
                </select>
              }
            >
              Audience
            </Row>
            <Row end={<Switch label="Share to story" on={story} toggle={() => include(!story)} />}>Share to story</Row>
          </div>

          <button className="primary" disabled={busy} onClick={save}>
            {busy ? 'Sharing…' : 'Share Moment'}
          </button>
        </div>
      ) : (
        <>
          <div className="moment-sources" inert={busy}>
            <button
              className="moment-duo"
              onClick={() => {
                one(false);
                shoot(true);
              }}
            >
              <PanelsTopLeft size={23} />
              Duo camera
            </button>
            <button className="pick-clip" onClick={() => file.current?.click()}>
              <Video size={23} />
              {busy ? 'Loading…' : 'Video'}
            </button>
            <input
              ref={file}
              type="file"
              hidden
              aria-label="Choose video"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void selectVideo(f);
              }}
            />
            <PhotoGrid
              onPrepared={preparePhoto}
              share
              choose={choose}
              onCamera={() => {
                one(true);
                shoot(true);
              }}
            />
          </div>
        </>
      )}
    </Sheet>
  );
}
export default function Moments() {
  const { posts, now, find, people, user, friendships } = useApp(),
    [add, create] = useState(false),
    [clips, setClips] = useState(false),
    [camera, shoot] = useState(false);
  const friends = new Set(friendships.filter((f) => f.accepted).map((f) => f.person.id));
  const feed = posts.filter(
    (p) =>
      (!clips || !!p.video) &&
      now - p.at < dayMs &&
      (p.audience !== 'public' || p.by === user.id || people[p.by]?.friend || friends.has(p.by)),
  );
  return (
    <div className="moments-page full">
      <div className="scroll full padded-page">
        <div className="toolbar">
          <Circle label="Search people" onClick={() => find({ title: 'Find People', mode: 'both' })}>
            <Icon name="search" size={22} />
          </Circle>
          <span className="flex1" />
          <Circle label="Duo camera" onClick={() => shoot(true)}>
            <Camera size={21} />
          </Circle>
          <Circle className="lilac-primary" label="New Moment" onClick={() => create(true)}>
            <Plus size={24} strokeWidth={2.5} />
          </Circle>
        </div>
        <h1>Moments</h1>
        <StoryRail create={() => create(true)} />
        <div className="moment-tabs">
          <button aria-pressed={!clips} onClick={() => setClips(false)}>
            <Users size={18} />
            Friends
          </button>
          <button aria-pressed={clips} onClick={() => setClips(true)}>
            <Clapperboard size={18} />
            Clips
          </button>
        </div>
        <div className="moment-stream">
          {feed.map((p) => (
            <Card p={p} key={p.id} />
          ))}
        </div>
        {!feed.length && (
          <div className="collection-empty">
            <span className="collection-emblem">
              <ImageIcon />
            </span>
            {clips && <h3>No clips</h3>}
            <button className="primary" onClick={() => create(true)}>
              <Plus size={18} />
              Add moment
            </button>
          </div>
        )}
      </div>
      {camera && <CreateMoment startCamera close={() => shoot(false)} />}
      {add && <CreateMoment close={() => create(false)} />}
    </div>
  );
}
