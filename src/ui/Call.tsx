import { playAlert } from './notification-audio';
import { X } from './symbols';
import { track } from './range';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import { AlarmClock, Check, ChevronDown, Headphones, MicOff, Pause, Captions, Video, Ellipsis, Speaker, Users, Volume2, VolumeX } from 'lucide-react';
import { hasPhoto, duration, firstName, real, uid } from '@/lib/model';
import { Avatar, Row, Sheet } from './UI';
import { useApp, type CallState } from './store';
import { Icon } from './icons';
import VoiceLink, { terminal, type Status } from './VoiceLink';
import { request } from './api';
import './caller.css';
import { useCallShare, Sharing } from './CallShare';

import { Transcript, useCallCaptions } from './CallCaptions';

type AudioPicker = MediaDevices & { selectAudioOutput?: () => Promise<MediaDeviceInfo> };
function SoundLevel({ receiver }: { receiver?: RTCRtpReceiver }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (
      !receiver?.getSynchronizationSources ||
      !ref.current ||
      ref.current.closest('.reduced') ||
      matchMedia('(prefers-reduced-motion:reduce)').matches
    )
      return;
    const bars = Array.from(ref.current.children) as HTMLElement[];
    const timer = setInterval(() => {
      if (document.hidden || receiver.track.readyState !== 'live') return;
      const level = receiver.getSynchronizationSources()[0]?.audioLevel || 0;
      const bar = bars.shift()!;
      bar.style.height = 3 + Math.min(31, Math.sqrt(level) * 54) + 'px';
      bar.parentElement?.append(bar);
      bars.push(bar);
    }, 95);
    return () => clearInterval(timer);
  }, [receiver]);
  return (
    <div className="sound-level" ref={ref} aria-hidden>
      {Array.from({ length: 29 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
export default function Call({ call }: { call: CallState }) {
  const { desk, people, buzz, changeCall, update, find, open, toast, user, send, displayName } = useApp(),
    p = people[call.id],
    second = call.additional ? people[call.additional] : undefined;
  const [accepted, answer] = useState(!call.incoming),
    [status, setStatus] = useState<Status>(call.incoming ? 'Ringing…' : 'Calling…'),
    [other, secondStatus] = useState<Status>('Calling…');
  const [quick, setQuick] = useState<'Message' | 'Remind Me' | ''>(''),
    [reply, write] = useState('');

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
  const [portraitError, failedPhoto] = useState(false);
  const [more, menu] = useState(false),
    [receiver, listen] = useState<RTCRtpReceiver>();
  const poster = incoming && !portraitError && hasPhoto(p.pic);
  const canRoute = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
  const picker = typeof navigator !== 'undefined' ? (navigator.mediaDevices as AudioPicker) : undefined;
  const share = useCallShare(status === 'Connected' && !held && !second);

  const cc = useCallCaptions(share.ready && !share.panel && !share.session && !call.mini, muted);
  async function setDevice(id: string) {
    const elements = Array.from(document.querySelectorAll<HTMLAudioElement>('audio[data-call]'));
    if (!canRoute || !elements.length) {
      toast('Choose Speaker in your device audio controls.');
      return;
    }
    try {
      await Promise.all(elements.map((el) => el.setSinkId(id)));
      route(id);
      options(false);
    } catch {
      for (const el of elements) void el.setSinkId(output).catch(() => {});
      toast('Audio output unavailable.');
    }
  }
  async function pickOutput() {
    try {
      const target = await picker?.selectAudioOutput?.();
      if (target) {
        setSinks((prev) => [target, ...prev.filter((v) => v.deviceId !== target.deviceId)]);
        await setDevice(target.deviceId);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Choose Speaker in your device audio controls.');
    }
  }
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
  const audible = desk.notices?.Calls !== false && !desk.prefs[call.id]?.muted &&
    (!desk.prefs[call.id]?.folder || desk.prefs[call.id]?.folder === 'Messages');
  useEffect(() => {
    if (!incoming || !audible || desk.ringtone === false) return;
    let stop: (() => void) | undefined, timer: ReturnType<typeof setInterval> | undefined;
    const play = () => { stop?.(); stop = playAlert('ring'); };
    const refresh = () => {
      clearInterval(timer);
      stop?.();
      if (!document.hidden) {
        play();
        timer = setInterval(play, 3200);
      }
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      stop?.();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [incoming, audible, desk.ringtone]);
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
      d.calls = d.calls.filter(item => item.id !== call.sid);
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
    if (call.additional) {
      toast('Remove the second call first.');
      return;
    }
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
  function audioMenu() {
    options(true);
    document.querySelectorAll<HTMLAudioElement>('audio[data-call]').forEach((a) => void a.play().catch(() => {}));
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => setSinks(list.filter((v) => v.kind === 'audiooutput')))
      .catch(() => {});
  }
  const finishCall = useEffectEvent(end);
  const ring = useEffectEvent(() => { if (audible && !document.hidden && desk.vibration !== false) buzz(130); });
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
  const title = second ? firstName(p) + ' & ' + firstName(second) : displayName(p.id);
  const subtitle = held
    ? 'On Hold'
    : status === 'Connected'
      ? duration(time).padStart(5, '0')
      : incoming
        ? 'Ringing…'
        : status;
  const link = { accepted, held, muted, volume, output, onOutputFail: () => route('') };
  function press(label: string) {
    switch (label) {
      case 'Speaker':
        audioMenu();
        break;
      case 'Video':
        void share.camera();
        break;
      case 'Mute':
        mute(!muted);
        break;
      case 'More':
        menu(true);
        break;
      case 'End':
        end();
        break;
      case 'Friends':
        find({
          title: 'Friends',
          callContacts: true,
          mode: second ? 'select' : 'both',
          voice: addPeer,
          select: (id) => {
            mini();
            open(id);
          },
        });
        break;
    }
  }
  const actions = [
    { label: 'Speaker', icon: volume ? <Volume2 fill="currentColor" /> : <VolumeX />, on: !!output || audio },
    { label: 'Video', icon: <Video fill="currentColor" />, disabled: !share.ready || share.busy || !!share.session },
    { label: 'Mute', icon: <MicOff />, on: muted },
    { label: 'More', icon: <Ellipsis strokeWidth={3.5} /> },
    { label: 'End', icon: <Icon name="Phone" /> },
    { label: 'Friends', icon: <Users fill="currentColor" /> },
  ];
  return (
    <>
      <VoiceLink
        {...link}
        onReceiver={listen}
        attach={(pc, ch) => {
          share.attach(pc, ch);
          cc.attach(ch);
        }}
        status={setStatus}
        peer={call.id}
        sid={call.sid}
        incoming={call.incoming}
      />
      {second && (
        <VoiceLink key={otherSid} {...link} status={secondStatus} peer={second.id} sid={otherSid} incoming={false} />
      )}
      {call.mini ? (
        <div className="mini-call">
          <button onClick={() => mini(false)}>
            <Icon name="Phone" size={17} />
            {firstName(p)} · {share.session ? (share.session.camera ? 'Video' : 'Watch together') : subtitle}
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
        >
          {poster && (
            <>
              <img
                className="incoming-portrait"
                onError={() => failedPhoto(true)}
                alt=""
                src={p.pic}
                draggable={false}
              />
              <div className="poster-dim" />
            </>
          )}
          {!incoming && (
            <button className="minimize" aria-label="Minimize call" onClick={() => mini()}>
              <ChevronDown size={27} />
            </button>
          )}
          <div className="caller">
            {!second && !poster && <Avatar person={p} size={incoming ? 112 : 76} />}
            {second && (
              <div className="duo-photo">
                <Avatar person={p} size={46} />
                <Avatar person={second} size={46} />
              </div>
            )}
            <span className="voice-label">
              <Icon name="Phone" size={12} /> Voice call
            </span>
            <h1 className={title.length > 17 ? 'long-name' : ''}>{title}</h1>
            <p aria-live="off">{subtitle}</p>
            {second && (
              <small>
                {second.name} · {other}
              </small>
            )}
          </div>
          {!incoming && (
            <div className="call-center">
              {!cc.setup && !cc.session ? (
                <>
                  {status === 'Connected' && !held && <SoundLevel receiver={receiver} />}
                  {muted && !held && <small>Microphone muted</small>}
                  {held ? (
                    <button className="caption-pill" onClick={() => hold(false)}>
                      Resume call
                    </button>
                  ) : (
                    share.ready &&
                    !share.session && (
                      <button className="caption-pill" onClick={() => cc.show(true)}>
                        <Captions size={19} />
                        Live captions
                      </button>
                    )
                  )}
                </>
              ) : (
                <Transcript cc={cc} name={firstName(p)} />
              )}
            </div>
          )}
          <Sharing
            share={share}
            name={displayName(p.id)}
            mute={() => mute(!muted)}
            muted={muted}
            volume={volume}
            end={end}
          />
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
            </div>
          ) : (
            <div className="call-controls">
              <div className="voice-controls">
                {actions.map((a) => (
                  <button
                    key={a.label}
                    aria-label={a.label === 'End' ? 'End Call' : a.label}
                    disabled={a.disabled}
                    className={a.label === 'End' ? 'hangup' : ''}
                    aria-pressed={a.on}
                    onClick={() => {
                      buzz();
                      press(a.label);
                    }}
                  >
                    <i>{a.icon}</i>
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {incoming && quick && (
        <Sheet className="voice-sheet" title={quick} close={() => setQuick('')}>
          {quick === 'Message' ? (
            <>
              <div className="grouped">
                {['Can I call you later?', 'I’m on my way.', 'Can’t talk right now. Everything okay?'].map((v) => (
                  <Row key={v} onClick={() => replyInstead(v)}>
                    {v}
                  </Row>
                ))}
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
            </>
          )}
        </Sheet>
      )}
      {more && (
        <Sheet title="Call options" className="voice-sheet" close={() => menu(false)}>
          <div className="grouped">
            <Row
              icon={<Pause />}
              onClick={() => {
                menu(false);
                hold(!held);
              }}
            >
              {held ? 'Resume call' : 'Hold'}
            </Row>
            <Row
              icon={<Icon name="Messages" />}
              onClick={() => {
                menu(false);
                mini();
                open(p.id);
              }}
            >
              Message
            </Row>
            {second && (
              <Row
                danger
                icon={<X />}
                onClick={() => {
                  menu(false);
                  changeCall({ ...call, additional: undefined });
                }}
              >
                Remove {firstName(second)}
              </Row>
            )}
            {share.ready && !share.session && (
              <Row
                icon={<Captions />}
                onClick={() => {
                  menu(false);
                  if (cc.session || cc.setup) cc.stop();
                  else cc.show(true);
                }}
              >
                {cc.session || cc.setup ? 'Stop captions' : 'Live captions'}
              </Row>
            )}
          </div>
        </Sheet>
      )}
      {audio && (
        <Sheet className="voice-sheet" title="Speaker" close={() => options(false)}>
          <div className="grouped">
            <Row
              icon={<Volume2 />}
              end={
                <input
                  aria-label="Call volume"
                  type="range"
                  style={track(volume, 0, 1)}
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
            {canRoute && (
              <Row
                icon={<Speaker />}
                end={output ? null : <Check className="blue" />}
                onClick={() => void setDevice('')}
              >
                Device audio
              </Row>
            )}
            {canRoute && picker?.selectAudioOutput && (
              <Row icon={<Volume2 />} onClick={() => void pickOutput()}>
                Choose speaker
              </Row>
            )}
            {(!canRoute ||
              (!picker?.selectAudioOutput && !sinks.some((v) => v.deviceId && v.deviceId !== 'default'))) && (
              <Row icon={<Speaker />}>Choose Speaker in your device’s audio controls.</Row>
            )}
            {canRoute &&
              sinks
                .filter((s) => s.deviceId && s.deviceId !== 'default')
                .map((s, i) => (
                  <Row
                    icon={<Headphones />}
                    key={s.deviceId}
                    end={s.deviceId === output ? <Check className="blue" /> : undefined}
                    onClick={() => void setDevice(s.deviceId)}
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
