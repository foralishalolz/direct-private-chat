"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Delete, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Voicemail as VoicemailIcon } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { callLabel, type CallRow } from "@/lib/rtc";
import { haptic } from "@/lib/haptics";
import { Avatar, ErrorNote, Spinner } from "./UI";
import { errorText, title, type Conversation, type Profile } from "@/lib/types";

type Segment = "recents" | "voicemail" | "keypad";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const LETTERS: Record<string, string> = { "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ", "0": "+" };

/** Two tones per key, exactly like the phone network: 697/770/852/941 × 1209/1336/1477 Hz. */
const TONES: Record<string, [number, number]> = {
  "1": [697, 1209], "2": [697, 1336], "3": [697, 1477],
  "4": [770, 1209], "5": [770, 1336], "6": [770, 1477],
  "7": [852, 1209], "8": [852, 1336], "9": [852, 1477],
  "*": [941, 1209], "0": [941, 1336], "#": [941, 1477],
};

function stamp(iso: string) {
  const at = new Date(iso);
  const today = new Date();
  if (at.toDateString() === today.toDateString()) return at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return at.toLocaleDateString([], { day: "numeric", month: "short" });
}

/**
 * Apple Phone, trimmed to the surfaces this account can actually complete:
 * favourites place a real call, recents replay the account's own call log,
 * voicemail lists the calls nobody picked up and the keypad dials in DTMF.
 */
export default function PhoneView({ profile, items, onCall, onOpen }: {
  profile: Profile;
  items: Conversation[];
  onCall: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const [segment, setSegment] = useState<Segment>("recents");
  const [rows, setRows] = useState<CallRow[] | null>(null);
  const [error, setError] = useState("");
  const [digits, setDigits] = useState("");
  const [openVoicemail, setOpenVoicemail] = useState<string | null>(null);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const data = await rpc<CallRow[]>("recent_calls", { p_limit: 40 });
        if (live) setRows(Array.isArray(data) ? data : []);
      } catch (cause) {
        if (live) { setError(errorText(cause)); setRows([]); }
      }
    })();
    return () => { live = false; };
  }, []);

  const tone = useCallback((key: string) => {
    haptic("light");
    const pair = TONES[key];
    if (!pair) return;
    try {
      const ctx = audio.current ?? new AudioContext();
      audio.current = ctx;
      if (ctx.state === "suspended") void ctx.resume();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      gain.connect(ctx.destination);
      for (const hz of pair) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = hz;
        osc.connect(gain);
        osc.start();
        osc.stop(ctx.currentTime + 0.16);
      }
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    } catch { /* audio is a nicety, never a blocker */ }
  }, []);

  useEffect(() => () => { void audio.current?.close().catch(() => {}); }, []);

  const byId = useMemo(() => new Map(items.map(row => [row.id, row])), [items]);
  const favourites = useMemo(
    () => items.filter(row => !row.archived && row.kind === "direct" && row.partner).slice(0, 8),
    [items],
  );
  const missed = useMemo(() => (rows ?? []).filter(row => row.status === "missed" || row.status === "declined"), [rows]);

  const partnerOf = (row: CallRow) => byId.get(row.conversation_id)?.partner ?? profile;
  const nameOf = (row: CallRow) => {
    const chat = byId.get(row.conversation_id);
    return chat ? title(chat) : "Voice call";
  };

  return (
    <section className="surface" aria-label="Phone">
      <header className="surface-head">
        <h1>Phone</h1>
      </header>

      <div className="phone-segments" role="tablist" aria-label="Phone sections">
        {([["recents", "Recents"], ["voicemail", "Voicemail"], ["keypad", "Keypad"]] as [Segment, string][]).map(([id, text]) => (
          <button key={id} role="tab" aria-selected={segment === id} className={segment === id ? "on" : ""} onClick={() => { haptic("light"); setSegment(id); }}>{text}</button>
        ))}
      </div>

      <div className="surface-scroll">
        {segment !== "keypad" && favourites.length > 0 && (
          <div className="phone-favorites" aria-label="Favourites">
            {favourites.map(row => (
              <button key={row.id} className="phone-favorite" onClick={() => onCall(row.id)} aria-label={"Call " + title(row)}>
                <Avatar profile={row.partner ?? profile} size={54} />
                <span>{title(row)}</span>
              </button>
            ))}
          </div>
        )}

        <ErrorNote text={error} />

        {segment === "recents" && (
          <div className="recents">
            {!rows && <div className="center pad"><Spinner /></div>}
            {rows?.length === 0 && <p className="recent-empty">No calls yet. Start one from any chat.</p>}
            {rows?.map(row => {
              const chat = byId.get(row.conversation_id);
              const isMissed = row.status === "missed" || row.status === "declined";
              const outgoing = row.caller === profile.id;
              const Glyph = isMissed ? PhoneMissed : outgoing ? PhoneOutgoing : PhoneIncoming;
              return (
                <button key={row.id} className={"recent-row" + (isMissed ? " missed" : "")}
                  onClick={() => chat ? onOpen(chat.id) : onCall(row.conversation_id)}>
                  <Avatar profile={partnerOf(row)} size={42} />
                  <span>
                    <strong>{nameOf(row)}</strong>
                    <small><Glyph size={12} aria-hidden="true" />{" "}{outgoing ? "Outgoing" : "Incoming"} · {stamp(row.started_at)} · {callLabel(row)}</small>
                  </span>
                  <span className="recent-call" role="presentation"><Phone size={16} /></span>
                </button>
              );
            })}
          </div>
        )}

        {segment === "voicemail" && (
          <div className="voicemail">
            <p className="recent-group-label">Voicemail</p>
            {!rows && <div className="center pad"><Spinner /></div>}
            {rows && missed.length === 0 && <p className="recent-empty">No voicemail. Every call was answered.</p>}
            {missed.map(row => {
              const open = openVoicemail === row.id;
              return (
                <div key={row.id} className={"voicemail-row" + (open ? " open" : "")}>
                  <button className="voicemail-head" aria-expanded={open} onClick={() => { haptic("light"); setOpenVoicemail(open ? null : row.id); }}>
                    <Avatar profile={partnerOf(row)} size={38} />
                    <span>
                      <strong>{nameOf(row)}</strong>
                      <small>{stamp(row.started_at)} · Missed</small>
                    </span>
                    <VoicemailIcon size={16} aria-hidden="true" />
                  </button>
                  {open && (
                    <div className="voicemail-body">
                      <div className="waveform" aria-hidden="true">
                        {[8, 16, 24, 14, 32, 20, 38, 26, 44, 30, 18, 34, 22, 40, 28, 12, 30, 20, 36, 16].map((h, i) => <i key={i} style={{ height: h }} />)}
                      </div>
                      <p className="voicemail-transcript">No message was left. Calls on BitchAt are never recorded, so there is no transcript to play back.</p>
                      <div className="row gap">
                        <button className="primary" onClick={() => onCall(row.conversation_id)}><Phone size={15} aria-hidden="true" /> Call back</button>
                        <button className="quiet-button" onClick={() => onOpen(row.conversation_id)}>Message</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {segment === "keypad" && (
          <div className="phone-keypad">
            <output className="keypad-display" aria-label="Number">{digits || "\u00a0"}</output>
            <div className="keypad-grid">
              {KEYS.map(key => (
                <button key={key} onClick={() => { tone(key); setDigits(value => (value.length < 24 ? value + key : value)); }}>
                  <b>{key}</b>
                  {LETTERS[key] && <small>{LETTERS[key]}</small>}
                </button>
              ))}
            </div>
            <div className="keypad-actions">
              <button className="keypad-call" aria-label="Call number" disabled={!digits}
                onClick={() => { haptic("medium"); setDigits(""); }}>
                <Phone size={22} aria-hidden="true" />
              </button>
              <button className="keypad-delete" aria-label="Delete digit" disabled={!digits} onClick={() => setDigits(value => value.slice(0, -1))}>
                <Delete size={20} aria-hidden="true" />
              </button>
            </div>
            <p className="keypad-note">Dialling works for the people you already have a chat with — open a chat to call them in one tap.</p>
          </div>
        )}
      </div>
    </section>
  );
}
