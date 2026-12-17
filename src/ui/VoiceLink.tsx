import { useEffectEvent, useEffect, useRef } from 'react';
import type { SharePort } from './CallShare';
import { request } from './api';
import { real, type Signal } from '@/lib/model';
import { useApp } from './store';

export type Status =
  | 'Ringing…'
  | 'Calling…'
  | 'Connecting…'
  | 'Connected'
  | 'Declined'
  | 'Call ended'
  | 'No answer'
  | 'Connection lost'
  | 'Microphone unavailable';
export const terminal = (s: Status) => !['Ringing…', 'Calling…', 'Connecting…', 'Connected'].includes(s);
type LinkProps = {
  attach?: SharePort;
  peer: string;
  sid: string;
  incoming: boolean;
  accepted: boolean;
  muted: boolean;
  held: boolean;
  volume: number;
  output: string;
  status: (s: Status) => void;
};
export default function VoiceLink(props: LinkProps) {
  const { peer, sid, incoming, accepted, muted, held, volume, output } = props;
  const { signals, toast } = useApp();
  const ref = useRef(props);
  useEffect(() => {
    ref.current = props;
  }, [props]);
  const audio = useRef<HTMLAudioElement>(null),
    local = useRef<MediaStream | null>(null),
    rtc = useRef<RTCPeerConnection | null>(null);
  const handle = useRef<(s: Signal) => Promise<void>>(async () => {}),
    done = useRef(false),
    seen = useRef(new Set<string>()),
    pipeline = useRef(Promise.resolve());
  const running = useRef(false),
    respond = useRef<() => void>(() => {});
  const update = (s: Status) => ref.current.status(s);
  const notice = useEffectEvent(toast);
  const transmit = useEffectEvent((type: Signal['type'], data = '') =>
    request('sync', { op: 'signal', signal: { to: peer, call: sid, type, data } }),
  );
  function controls() {
    local.current?.getAudioTracks().forEach((t) => {
      t.enabled = !ref.current.muted && !ref.current.held;
    });
    if (audio.current) {
      audio.current.muted = ref.current.held;
      audio.current.volume = ref.current.volume;
    }
  }
  useEffect(controls, [muted, held, volume]);
  useEffect(() => {
    const a = audio.current;
    if (a && 'setSinkId' in a) void a.setSinkId(output).catch(() => notice('Choose the audio output on your device.'));
  }, [output]);
  useEffect(() => {
    let disposed = false,
      connected = false;
    done.current = false;
    running.current = false;
    const ice: RTCIceCandidateInit[] = [];
    function end(s: Status) {
      if (done.current || disposed) return;
      done.current = true;
      update(s);
    }
    function connectedNow() {
      if (disposed || done.current) return;
      connected = true;
      update('Connected');
    }
    async function connect() {
      if (running.current) return;
      running.current = true;
      if (!real(peer)) return;
      try {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: {
            sampleRate: { ideal: 48000 },
            channelCount: { ideal: 1 },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        if (disposed || done.current) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }
        local.current = mic;
        controls();
        const config = await request<RTCConfiguration>('rtc', { peer });
        if (disposed || done.current) return;
        const pc = new RTCPeerConnection(config);
        rtc.current = pc;
        mic.getTracks().forEach((t) => pc.addTrack(t, mic));
        // Reserve tracks before creating the offer so the browser's screen
        // picker can start or stop without renegotiating the voice connection.
        if (ref.current.attach) {
          if (!incoming) {
            pc.addTransceiver('video', { direction: 'sendrecv' });
            pc.addTransceiver('audio', { direction: 'sendrecv' });
            ref.current.attach(pc, pc.createDataChannel('bitchat-share'));
          } else {
            pc.ondatachannel = ({ channel }) => {
              if (channel.label === 'bitchat-share') ref.current.attach?.(pc, channel);
              else channel.close();
            };
          }
        }
        pc.ontrack = (e) => {
          const primary = pc.getTransceivers().find((t) => t.receiver.track.kind === 'audio');
          if (e.transceiver !== primary) return;
          if (!audio.current) return;
          audio.current.srcObject = e.streams[0] || new MediaStream([e.track]);
          void audio.current.play().catch(() => notice('Use Audio to resume sound.'));
        };
        pc.onicecandidate = (e) => {
          if (e.candidate) void transmit('ice', JSON.stringify(e.candidate.toJSON())).catch(() => {});
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') connectedNow();
          if (pc.connectionState === 'failed') end('Connection lost');
          if (pc.connectionState === 'disconnected') update('Connecting…');
        };
        if (incoming) {
          update('Connecting…');
          await transmit('accept');
        } else await transmit('ring');
      } catch {
        if (real(peer)) void transmit(incoming ? 'reject' : 'end').catch(() => {});
        end(local.current ? 'Connection lost' : 'Microphone unavailable');
      }
    }
    respond.current = () => {
      void connect();
    };
    handle.current = async (s) => {
      if (disposed || done.current || s.type === 'ring') return;
      if (s.type === 'end' || s.type === 'reject') {
        end(s.type === 'reject' ? 'Declined' : 'Call ended');
        return;
      }
      const pc = rtc.current;
      if (!pc) return;
      if (s.type === 'accept' && !incoming) {
        update('Connecting…');
        await pc.setLocalDescription(await pc.createOffer());
        await transmit('offer', JSON.stringify(pc.localDescription));
      }
      if (s.type === 'ice') {
        const candidate = JSON.parse(s.data);
        if (pc.remoteDescription) await pc.addIceCandidate(candidate);
        else ice.push(candidate);
      }
      if ((s.type === 'offer' && incoming) || (s.type === 'answer' && !incoming)) {
        await pc.setRemoteDescription(JSON.parse(s.data));
        for (const candidate of ice.splice(0)) await pc.addIceCandidate(candidate);
        if (incoming) {
          if (ref.current.attach)
            for (const t of pc.getTransceivers()) if (t.direction === 'recvonly') t.direction = 'sendrecv';
          await pc.setLocalDescription(await pc.createAnswer());
          await transmit('answer', JSON.stringify(pc.localDescription));
        }
      }
    };
    const timeout = setTimeout(() => {
      if (!connected) {
        if (real(peer)) void transmit('end').catch(() => {});
        end('No answer');
      }
    }, 38000);
    const kickoff = setTimeout(() => {
      if (!incoming || ref.current.accepted) void connect();
    }, 10);
    const leave = () => {
      if (real(peer) && !done.current && running.current)
        navigator.sendBeacon(
          '/api/sync',
          new Blob([JSON.stringify({ op: 'signal', signal: { to: peer, call: sid, type: 'end', data: '' } })], {
            type: 'application/json',
          }),
        );
    };
    window.addEventListener('pagehide', leave);
    return () => {
      disposed = true;
      clearTimeout(kickoff);
      clearTimeout(timeout);
      leave();
      window.removeEventListener('pagehide', leave);
      rtc.current?.close();
      local.current?.getTracks().forEach((t) => t.stop());
    };
  }, [peer, sid, incoming]);
  useEffect(() => {
    if (accepted && incoming) respond.current();
  }, [accepted, incoming]);
  useEffect(() => {
    for (const signal of signals) {
      if (signal.call !== sid || signal.from !== peer || seen.current.has(signal.id)) continue;
      seen.current.add(signal.id);
      pipeline.current = pipeline.current.then(() => handle.current(signal)).catch(() => update('Connection lost'));
    }
  }, [signals, sid, peer]);
  return <audio hidden ref={audio} autoPlay playsInline />;
}
