import { useEffectEvent, useEffect, useRef } from 'react';
import type { SharePort } from './CallShare';
import { ApiError, request } from './api';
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
  onOutputFail: () => void;
  onReceiver?: (track: RTCRtpReceiver) => void;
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
  const transmit = useEffectEvent(async (type: Signal['type'], data = '') => {
    const body = { op: 'signal', signal: { to: peer, call: sid, type, data } };
    for (let attempt = 0; ; attempt++) {
      try {
        await request('sync', body, AbortSignal.timeout(5500));
        return;
      } catch (error) {
        if (
          attempt ||
          done.current ||
          ref.current.sid !== sid ||
          (error instanceof ApiError && error.status && error.status < 500)
        )
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 220));
        if (done.current || ref.current.sid !== sid) return;
      }
    }
  });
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
    if (!a || a.sinkId === output || !('setSinkId' in a)) return;
    let active = true;
    void a.setSinkId(output).catch(() => {
      if (active) {
        ref.current.onOutputFail();
        notice('Choose the audio output on your device.');
      }
    });
    return () => {
      active = false;
    };
  }, [output]);
  useEffect(() => {
    let disposed = false,
      connected = false;
    done.current = false;
    running.current = false;
    const ice: RTCIceCandidateInit[] = [];
    let reconnect: ReturnType<typeof setTimeout> | undefined,
      deadline: ReturnType<typeof setTimeout> | undefined,
      restartCount = 0;
    const descriptions = new Set<string>();
    async function offer(pc: RTCPeerConnection, restart = false) {
      if (pc.signalingState !== 'stable' || disposed || done.current) return;
      const sdp = await pc.createOffer({ iceRestart: restart });
      if (disposed || done.current) return;
      await pc.setLocalDescription(sdp);
      await transmit('offer', JSON.stringify(pc.localDescription));
    }
    function recover(pc: RTCPeerConnection) {
      if (disposed || done.current || !connected) return;
      update('Connecting…');
      deadline ??= setTimeout(() => end('Connection lost'), 22000);
      if (!incoming && !reconnect && restartCount < 2) {
        reconnect = setTimeout(
          () => {
            reconnect = undefined;
            if (pc.connectionState !== 'connected' && !done.current && !disposed) {
              restartCount++;
              void offer(pc, true).catch(() => {});
              recover(pc);
            }
          },
          restartCount ? 7500 : 1400,
        );
      }
    }
    function end(s: Status) {
      if (done.current || disposed) return;
      done.current = true;
      update(s);
    }
    function connectedNow() {
      if (disposed || done.current) return;
      clearTimeout(reconnect);
      clearTimeout(deadline);
      reconnect = deadline = undefined;
      restartCount = 0;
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
          ref.current.onReceiver?.(e.receiver);
          audio.current.srcObject = e.streams[0] || new MediaStream([e.track]);
          void audio.current.play().catch(() => notice('Tap Speaker to resume sound.'));
        };
        pc.onicecandidate = (e) => {
          if (e.candidate) void transmit('ice', JSON.stringify(e.candidate.toJSON())).catch(() => {});
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') connectedNow();
          if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
            if (connected) recover(pc);
            else if (pc.connectionState === 'failed') end('Connection lost');
          }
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
        if (pc.localDescription) return;
        update('Connecting…');
        await offer(pc);
      }
      if (s.type === 'ice') {
        const candidate = JSON.parse(s.data);
        if (pc.remoteDescription) await pc.addIceCandidate(candidate).catch(() => {});
        else ice.push(candidate);
      }
      if ((s.type === 'offer' && incoming) || (s.type === 'answer' && !incoming)) {
        if (descriptions.has(s.data)) return;
        descriptions.add(s.data);
        if (!incoming && pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(JSON.parse(s.data));
        for (const candidate of ice.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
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
      clearTimeout(reconnect);
      clearTimeout(deadline);
      clearTimeout(timeout);
      leave();
      done.current = true;
      window.removeEventListener('pagehide', leave);
      if (rtc.current) {
        rtc.current.onconnectionstatechange = null;
        rtc.current.onicecandidate = null;
        rtc.current.close();
        rtc.current = null;
      }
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
      pipeline.current = pipeline.current
        .then(() => {
          if (ref.current.sid === signal.call) return handle.current(signal);
        })
        .catch(() => {
          if (!done.current && ref.current.sid === signal.call && rtc.current?.connectionState !== 'connected')
            update('Connection lost');
        });
    }
  }, [signals, sid, peer]);
  return <audio data-call hidden ref={audio} autoPlay playsInline />;
}
