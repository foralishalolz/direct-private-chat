import { Heart, Plus, Send } from './symbols';
import { track } from './range';
import { Gem } from './GlassEmoji';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { ExternalLink, Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { duration, firstName, real, type Party } from '@/lib/model';
import { upload } from './api';
import { useApp } from './store';
import { Segments } from './UI';
import { Icon } from './icons';

const sources: Record<Party['mode'], [string, string]> = {
  Video: ['', 'Select a video to watch together'],
  Music: ['', 'Select music to play together'],
  Reels: ['', 'Instagram Reels'],
};
export default function Together({ close }: { close: () => void }) {
  const { chatId: id, room, user, people, act, send, toast, error, buzz } = useApp(),
    b = room(id).bond,
    party = b.party;
  const [mode, changeMode] = useState<Party['mode']>(party?.mode || 'Video');
  const [url, setUrl] = useState(''),
    [loading, setLoading] = useState(false),
    [connected, connect] = useState(!real(id)),
    [muted, mute] = useState(false);
  const [pos, setPos] = useState(0),
    [len, setLen] = useState(0),
    [playing, setPlaying] = useState(false),
    [pops, pop] = useState<{ id: number; icon: string }[]>([]);
  const media = useRef<HTMLVideoElement>(null),
    picker = useRef<HTMLInputElement>(null),
    latest = useRef(party),
    last = useRef(0);
  useEffect(() => {
    latest.current = party;
  }, [party]);
  const [source, title] =
    party?.mode === mode && !party.source.startsWith('/media/') ? [party.source, party.title] : sources[mode];
  function change(src: string, name: string, mode: Party['mode'], playing = false, position = 0) {
    act(id, {
      op: 'party',
      party: { source: src, title: name, mode, position, playing, at: Date.now(), by: user.id },
    });
  }
  function pickMode(v: Party['mode']) {
    if (party?.by === user.id && party.playing) change(source, title, mode, false, pos);
    changeMode(v);
    setPlaying(false);
    setPos(0);
    setLen(0);
  }
  function update(on: boolean, time = pos) {
    const el = media.current;
    if (!el || !source) return;
    connect(true);
    el.currentTime = Math.max(0, time);
    if (on) el.play().catch(() => toast('Press play to resume.'));
    else el.pause();
    change(source, title, mode, on, time);
  }
  function jump() {
    const el = media.current,
      p = latest.current;
    if (!el || !p || !connected || p.by === user.id || source !== p.source || el.readyState < 1) return;
    const ideal = p.position + (p.playing ? (Date.now() - p.at) / 1000 : 0);
    if (Math.abs(el.currentTime - ideal) > 0.65) el.currentTime = Math.min(el.duration, Math.max(0, ideal));
    if (!p.playing || ideal >= el.duration) el.pause();
    else if (el.paused) el.play().catch(() => connect(false));
  }
  const onClock = useEffectEvent(jump);
  const onTransport = useEffectEvent(() => {
    if (party && party.by !== user.id && connected) {
      changeMode(party.mode);
      jump();
    }
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => onTransport());
    return () => cancelAnimationFrame(frame);
  }, [party?.at, connected]);
  useEffect(() => {
    const el = media.current;
    if (!el || !connected || mode === 'Reels' || !party?.playing || party.source !== source) return;
    const timer = setInterval(() => onClock(), 4000);
    return () => clearInterval(timer);
  }, [mode, connected, source, party?.at, party?.playing, party?.source]);
  useEffect(() => {
    if (!b.emote || b.emote.at === last.current || Date.now() - b.emote.at > 3500) return;
    last.current = b.emote.at;
    const icon = b.emote.icon;
    pop((old) => [...old.slice(-8), { id: Date.now(), icon }]);
  }, [b.emote]);
  async function attach(f?: File) {
    if (!f) return;
    setLoading(true);
    try {
      const src = await upload(f, id);
      change(src, f.name.replace(/\.[^.]+$/, '').slice(0, 90) || mode, mode);
      setPos(0);
      connect(true);
    } catch (e) {
      error(e);
    } finally {
      setLoading(false);
    }
  }
  function reel() {
    const match = url.trim().match(/^https:\/\/(?:www\.)?instagram\.com\/reel\/([A-Za-z0-9_-]+)(?:\/|\?|$)/);
    if (!match) {
      toast('Enter a public Instagram Reel link.');
      return;
    }
    change('https://www.instagram.com/reel/' + match[1] + '/', 'Instagram Reel', 'Reels');
    setUrl('');
    connect(true);
  }
  function invite() {
    if (!source) return;
    if (!party || source !== party.source) change(source, title, mode, playing, pos);
    send(id, {
      kind: 'invite',
      text:
        mode === 'Music'
          ? 'Listen together · ' + title
          : mode === 'Video'
            ? 'Watch Party · ' + title
            : 'Watch a Reel together',
    });
    close();
  }
  return (
    <div className="together">
      <Segments options={['Video', 'Music', 'Reels'] as const} value={mode} onChange={pickMode} />
      {mode === 'Reels' && (
        <form
          className="reel-link"
          onSubmit={(e) => {
            e.preventDefault();
            reel();
          }}
        >
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste Instagram Reel link"
            type="url"
            required
          />
          <button aria-label="Add Reel">
            <Plus />
          </button>
        </form>
      )}
      <div className={'watch-player ' + mode.toLowerCase()}>
        {mode === 'Reels' ? (
          source ? (
            <iframe
              title="Instagram Reel"
              src={source + 'embed/'}
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="reel-cover">
              <Icon name="Moments" size={61} />
              <h2>Reels together</h2>
            </div>
          )
        ) : !source ? (
          <button className="reel-cover" onClick={() => picker.current?.click()}>
            <Plus size={44} />
            <b>{mode === 'Video' ? 'Choose video' : 'Choose music'}</b>
          </button>
        ) : (
          <>
            {mode === 'Music' && (
              <div className={'album-cover ' + (playing ? 'spinning' : '')}>
                <Music2 size={47} fill="white" />
              </div>
            )}
            <video
              key={source}
              src={source}
              ref={media}
              playsInline
              muted={muted}

              preload="metadata"
              onError={() => toast('This format isn’t supported by your device.')}
              onLoadedMetadata={(e) => {
                setLen(e.currentTarget.duration || 0);
                if (party?.by === user.id && source === party.source) e.currentTarget.currentTime = party.position;
                else jump();
              }}
              onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
              onEnded={() => {
                setPlaying(false);
                if (party?.by === user.id) change(source, title, mode, false, 0);
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
            {mode === 'Video' && (
              <button
                className="big-play"
                aria-label={playing ? 'Pause video' : 'Play video'}
                onClick={() => update(!playing, pos >= len ? 0 : pos)}
              >
                {!playing && <Play fill="white" />}
              </button>
            )}
          </>
        )}
        <div className="float-reactions">
          {pops.map((p, i) => (
            <b key={p.id} style={{ right: `${8 + ((i * 16) % 77)}%` }}>
              <Gem glyph={p.icon} />
            </b>
          ))}
        </div>
      </div>
      <div className="track-info">
        <h3>{title}</h3>
        {mode === 'Reels' && source && (
          <a href={source} target="_blank" rel="noreferrer" aria-label="Open in Instagram">
            <ExternalLink size={18} />
          </a>
        )}
      </div>
      {mode !== 'Reels' ? (
        source && (
          <div className="transport">
            <button aria-label={playing ? 'Pause' : 'Play'} onClick={() => update(!playing, pos >= len ? 0 : pos)}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <span>{duration(pos)}</span>
            <input
              aria-label="Seek"
              type="range"
              style={track(pos, 0, len || 1)}
              min={0}
              step={0.1}
              max={len || 1}
              value={pos}
              onChange={(e) => {
                const time = +e.target.value;
                setPos(time);
                update(playing, time);
              }}
            />
            <span>{duration(len)}</span>
            <button aria-label="Volume" onClick={() => mute(!muted)}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
        )
      ) : (
        <p className="helper">Public Reels open in Instagram’s player. You each control your own playback.</p>
      )}
      <div className="emotion-row">
        {['❤️', '🔥', '😂', '🥹', '🍿'].map((icon) => (
          <button
            key={icon}
            onClick={() => {
              buzz();
              act(id, { op: 'emoji', text: icon });
            }}
          >
            <Gem glyph={icon} />
          </button>
        ))}
      </div>
      {party && party.by !== user.id && !connected ? (
        <button
          className="primary"
          onClick={() => {
            connect(true);
            changeMode(party.mode);
            void media.current?.play().catch(() => {});
          }}
        >
          <Heart size={18} />
          Join {firstName(people[id])}
        </button>
      ) : (
        <button disabled={!source} className="primary" onClick={invite}>
          <Send size={17} />
          Invite {firstName(people[id])} to {mode === 'Music' ? 'listen' : 'watch'}
        </button>
      )}
      {mode !== 'Reels' && (
        <>
          <input
            type="file"
            accept={mode === 'Video' ? 'video/*' : 'audio/*'}
            ref={picker}
            hidden
            onChange={(e) => void attach(e.target.files?.[0])}
          />
          <button disabled={loading} className="secondary" onClick={() => picker.current?.click()}>
            <Plus size={18} />
            {loading ? 'Uploading…' : mode === 'Music' ? 'Choose a song' : 'Choose a video'}
          </button>
        </>
      )}
    </div>
  );
}
