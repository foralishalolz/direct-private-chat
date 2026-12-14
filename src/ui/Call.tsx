import { useEffectEvent, useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  Image as PhotoIcon,
  Check,
  ChevronDown,
  ChevronRight,
  Headphones,
  MicOff,
  Pause,
  Plus,
  Speaker,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { duration, firstName, real, uid } from '@/lib/model';
import { Avatar, Row, Sheet } from './UI';
import { useApp, type CallState } from './store';
import { Icon } from './icons';
import VoiceLink, { terminal, type Status } from './VoiceLink';
import { request } from './api';
import './caller.css';

function Slide({ answer }: { answer: () => void }) {
  const [dx, set] = useState(0),
    start = useRef(0),
    w = useRef(0);
  return (
    <div className="answer-track" data-dragging={dx > 1}>
      <span style={{ opacity: Math.max(0, 1 - dx / 100) }}>
        slide to answer <ChevronRight size={14} />
      </span>
      <button
        aria-label="Slide to answer"
        style={{ transform: `translateX(${dx}px)` }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') answer();
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = e.clientX;
          w.current = e.currentTarget.parentElement!.clientWidth - 38;
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            set(Math.min(w.current, Math.max(0, e.clientX - start.current)));
        }}
        onPointerUp={(e) => {
          if (e.clientX - start.current > w.current * 0.66) answer();
          set(0);
        }}
        onPointerCancel={() => set(0)}
      >
        <ChevronRight strokeWidth={3} size={18} />
      </button>
    </div>
  );
}
export default function Call({ call }: { call: CallState }) {
  const { people, buzz, changeCall, update, find, open, toast, user, send } = useApp(),
    p = people[call.id],
    second = call.additional ? people[call.additional] : undefined;
  const [accepted, answer] = useState(!call.incoming),
    [status, setStatus] = useState<Status>(call.incoming ? 'Ringing…' : 'Calling…'),
    [other, secondStatus] = useState<Status>('Calling…');
  const [quick, setQuick] = useState<'Message' | 'Remind Me' | ''>(''),
    [portrait, showPortrait] = useState(false),
    [reply, write] = useState('');
  const dragStart = useRef(0);
  const [muted, mute] = useState(false),
    [held, hold] = useState(false),
    [volume, setVolume] = useState(1),
    [output, route] = useState(''),
    [audio, options] = useState(false),
    [sinks, setSinks] = useState<MediaDeviceInfo[]>([]);
  const [time, showTime] = useState(0),
    started = useRef(0),
    ended = useRef(false),
    [otherSid, setSid] = useState(uid);
  const incoming = call.incoming && !accepted && !terminal(status);
  const poster = (incoming || portrait) && !second;
  function delay(minutes: number) {
    update((d) => {
      d.reminders = [
        ...(d.reminders || []).filter((v) => v.id !== p.id),
        { id: p.id, at: Date.now() + minutes * 60000 },
      ];
    });
    end();
    toast('Callback reminder set');
  }
  function replyInstead(s: string) {
    if (!s.trim()) return;
    send(p.id, { text: s.trim() }, false);
    end();
    toast('Reply sent');
  }
  useEffect(() => {
    if (!incoming || !window.AudioContext || !navigator.userActivation?.hasBeenActive) return;
    const ctx = new AudioContext();
    const chime = () => {
      if (ctx.state !== 'running') return;
      [659, 988, 830, 1175].forEach((f, i) => {
        const osc = ctx.createOscillator(),
          gain = ctx.createGain(),
          t = ctx.currentTime + i * 0.165;
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.035, t + 0.022);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.53);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.56);
      });
    };
    const first = setTimeout(chime, 260),
      loop = setInterval(chime, 3200);
    return () => {
      clearTimeout(first);
      clearInterval(loop);
      void ctx.close().catch(() => {});
    };
  }, [incoming]);
  const mini = (on = true) => changeCall({ ...call, mini: on });
  function end() {
    if (ended.current) return;
    ended.current = true;
    buzz();
    if (incoming && real(p.id))
      void request('sync', {
        op: 'signal',
        signal: { to: p.id, call: call.sid, type: 'reject', data: '' },
      }).catch(() => {});
    update((d) => {
      d.calls.unshift({
        id: call.sid,
        person: call.id,
        type: call.incoming ? (started.current ? 'incoming' : 'missed') : 'outgoing',
        at: Date.now(),
        seconds: time,
      });
    });
    changeCall(null);
  }
  function accept() {
    setQuick('');
    buzz();
    answer(true);
    setStatus('Connecting…');
  }
  function addPeer(id: string) {
    if (id === p.id) {
      toast('Already on this call.');
      return;
    }
    if (real(id) && !user.registered) {
      toast('Create an account to call this person.');
      return;
    }
    secondStatus('Calling…');
    setSid(uid());
    changeCall({ ...call, additional: id });
  }
  function add() {
    find({ title: 'Add Call', mode: 'select', select: addPeer });
  }
  function audioMenu() {
    options(true);
    document
      .querySelectorAll<HTMLAudioElement>('audio[autoplay]')
      .forEach((a) => void a.play().catch(() => {}));
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => setSinks(list.filter((v) => v.kind === 'audiooutput')))
      .catch(() => {});
  }
  const finishCall = useEffectEvent(end);
  const ring = useEffectEvent(() => buzz(130));
  const removeLine = useEffectEvent(() => changeCall({ ...call, additional: undefined }));
  useEffect(() => {
    if (status === 'Connected' && !started.current) started.current = Date.now();
    if (terminal(status)) {
      const timer = setTimeout(() => finishCall(), 2200);
      return () => clearTimeout(timer);
    }
    const timer = setInterval(() => {
      if (started.current) showTime(Math.floor((Date.now() - started.current) / 1000));
      if (incoming) ring();
    }, 1000);
    return () => clearInterval(timer);
  }, [status, incoming]);
  useEffect(() => {
    if (!terminal(other) || !call.additional) return;
    const t = setTimeout(() => removeLine(), 1800);
    return () => clearTimeout(t);
  }, [other, call.additional]);
  const title = second ? firstName(p) + ' & ' + firstName(second) : p.name;
  const subtitle = held
    ? 'On Hold'
    : status === 'Connected'
      ? duration(time).padStart(5, '0')
      : incoming
        ? 'bitchat Audio'
        : status;
  const link = { accepted, held, muted, volume, output };
  const actions = [
    { label: 'Mute', icon: <MicOff size={29} strokeWidth={2.5} />, on: muted, click: () => mute(!muted) },
    {
      label: 'Users',
      icon: <Users size={30} fill="currentColor" />,
      on: false,
      click: () =>
        find({
          title: 'Users',
          mode: 'both',
          voice: addPeer,
          select: (id) => {
            mini();
            open(id);
          },
        }),
    },
    {
      label: 'Audio',
      icon: volume ? <Volume2 size={32} strokeWidth={2.3} fill="currentColor" /> : <VolumeX size={31} />,
      on: audio || !!output,
      click: audioMenu,
    },
    {
      label: 'Hold Assist',
      icon: <Pause size={29} fill="currentColor" strokeWidth={2.5} />,
      on: held,
      click: () => hold(!held),
    },
    {
      label: second ? 'Remove' : 'Add Call',
      icon: second ? <X size={33} /> : <Plus size={34} />,
      on: !!second,
      click: second ? () => changeCall({ ...call, additional: undefined }) : add,
    },
    {
      label: 'Message',
      icon: <Icon name="Messages" size={30} />,
      on: false,
      click: () => {
        mini();
        open(p.id);
      },
    },
  ];
  return (
    <>
      <VoiceLink {...link} status={setStatus} peer={call.id} sid={call.sid} incoming={call.incoming} />
      {second && (
        <VoiceLink {...link} status={secondStatus} peer={second.id} sid={otherSid} incoming={false} />
      )}
      {call.mini ? (
        <div className="mini-call">
          <button onClick={() => mini(false)}>
            <Icon name="Phone" size={17} />
            {firstName(p)} · {subtitle}
          </button>
          <button className="hangup" aria-label="End Call" onClick={end}>
            <Icon name="Phone" size={18} />
          </button>
        </div>
      ) : (
        <div
          className={
            'calling full ' +
            (incoming ? 'incoming' : 'talking') +
            (poster ? ' with-poster' : '') +
            (terminal(status) ? ' ending' : '')
          }
          data-layer
          role="dialog"
          aria-label={incoming ? 'Incoming call' : 'Audio call'}
          onPointerDown={(e) => {
            dragStart.current = e.clientY;
          }}
          onPointerUp={(e) => {
            if (!incoming && e.clientY - dragStart.current > 125) mini();
          }}
        >
          <div className="poster" style={{ backgroundImage: `url(${p.pic})` }} />
          <img className="portrait-photo" src={p.pic} alt="" draggable={false} />
          <div className="poster-dim full" />
          {!incoming && (
            <button className="minimize" aria-label="Minimize call" onClick={() => mini()}>
              <ChevronDown size={27} />
            </button>
          )}
          {!incoming && !second && (
            <button
              className="minimize poster-toggle"
              aria-label="Toggle contact poster"
              aria-pressed={portrait}
              onClick={() => showPortrait(!portrait)}
            >
              <PhotoIcon size={19} />
            </button>
          )}
          <div className="caller">
            {second && (
              <div className="duo-photo">
                <Avatar person={p} size={46} />
                <Avatar person={second} size={46} />
              </div>
            )}
            <h1 className={title.length > 17 ? 'long-name' : ''}>{title}</h1>
            <p aria-live="off">{subtitle}</p>
            {second && (
              <small>
                {second.name} · {other}
              </small>
            )}
          </div>
          {incoming ? (
            <div className="answer-controls">
              <div className="respond-row">
                <button onClick={() => setQuick('Remind Me')}>
                  <i>
                    <AlarmClock size={23} strokeWidth={2.6} />
                  </i>
                  Remind Me
                </button>
                <button onClick={() => setQuick('Message')}>
                  <i>
                    <Icon name="Messages" size={24} />
                  </i>
                  Message
                </button>
              </div>
              <div className="respond-row pick-up">
                <button onClick={end}>
                  <i className="hangup">
                    <Icon name="Phone" size={32} />
                  </i>
                  Decline
                </button>
                <button onClick={accept}>
                  <i className="accept">
                    <Icon name="Phone" size={32} />
                  </i>
                  Accept
                </button>
              </div>
              <Slide answer={accept} />
            </div>
          ) : (
            <div className="call-controls">
              <div className="voice-controls">
                {actions.map((a) => (
                  <button
                    key={a.label}
                    aria-label={a.label}
                    aria-pressed={a.on}
                    onClick={() => {
                      buzz();
                      a.click();
                    }}
                  >
                    <i>{a.icon}</i>
                    {a.label}
                  </button>
                ))}
              </div>
              <button className="hangup" title="End Call" aria-label="End Call" onClick={end}>
                <Icon name="Phone" size={32} />
              </button>
            </div>
          )}
        </div>
      )}
      {incoming && quick && (
        <Sheet className="voice-sheet" title={quick} close={() => setQuick('')}>
          {quick === 'Message' ? (
            <>
              <div className="grouped">
                {['Can I call you later?', 'I’m on my way.', 'Can’t talk right now. Everything okay?'].map(
                  (v) => (
                    <Row key={v} onClick={() => replyInstead(v)}>
                      {v}
                    </Row>
                  ),
                )}
              </div>
              <form
                className="quick-reply-call"
                onSubmit={(e) => {
                  e.preventDefault();
                  replyInstead(reply);
                }}
              >
                <input
                  placeholder="Custom message"
                  value={reply}
                  maxLength={600}
                  onChange={(e) => write(e.target.value)}
                />
                <button disabled={!reply.trim()}>Send</button>
              </form>
            </>
          ) : (
            <>
              <div className="grouped">
                {[5, 15, 60].map((n) => (
                  <Row key={n} onClick={() => delay(n)} icon={<AlarmClock />}>
                    {n === 60 ? 'In one hour' : `In ${n} minutes`}
                  </Row>
                ))}
              </div>
              <p className="helper">Your callback reminder will appear in bitchat.</p>
            </>
          )}
        </Sheet>
      )}
      {audio && (
        <Sheet className="voice-sheet" title="Audio" close={() => options(false)}>
          <div className="grouped">
            <Row
              icon={<Volume2 />}
              end={
                <input
                  aria-label="Call volume"
                  type="range"
                  value={volume}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(e) => setVolume(+e.target.value)}
                />
              }
            >
              Volume
            </Row>
            <Row
              icon={<Speaker />}
              end={output ? null : <Check className="blue" />}
              onClick={() => route('')}
            >
              Device audio
            </Row>
            {sinks
              .filter((s) => s.deviceId && s.deviceId !== 'default')
              .map((s, i) => (
                <Row
                  icon={<Headphones />}
                  key={s.deviceId}
                  end={s.deviceId === output ? <Check className="blue" /> : undefined}
                  onClick={() => route(s.deviceId)}
                >
                  {s.label || 'Speaker ' + (i + 1)}
                </Row>
              ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
