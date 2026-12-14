import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { Send, Reply, X, Ghost, Heart } from "lucide-react";
import { request, feedback, type Msg, type Room, type Action } from "./api";
import Pace from "./Pace";
import MissYou from "./MissYou";
export default function Chat({
  room: r,
  act,
  uid,
  draft,
  broadcast,
  notify,
  live,
}: {
  room: Room;
  act: Action;
  uid: string;
  draft: string;
  broadcast: (s: string) => void;
  notify: (s: string) => void;
  live: boolean;
}) {
  const [text, set] = useState(""),
    [reply, quote] = useState<Msg>(),
    [menu, select] = useState(""),
    [ghost, enable] = useState(false),
    [pending, queue] = useState<Msg[]>([]),
    [older, history] = useState<Msg[]>([]),
    [more, hasMore] = useState(true),
    [failed, retry] = useState<Msg[]>([]);
  const partner = r.members.find((v) => v.id !== uid)!,
    scroll = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    last = r.messages.at(-1),
    sent = useRef(""),
    lastDraft = useRef(0),
    bottom = useRef(true);
  const previous = useRef(r.messages);
  useEffect(() => {
    const prev = previous.current;
    previous.current = r.messages;
    if (!older.length || !r.messages.length) return;
    const keep = prev.filter(
      (m) =>
        m.created_at < r.messages[0].created_at &&
        !r.messages.some((x) => x.id === m.id),
    );
    if (keep.length)
      history((o) => [
        ...o,
        ...keep.filter((m) => !o.some((x) => x.id === m.id)),
      ]);
  }, [r.messages, older.length]);
  const all = [
    ...older,
    ...r.messages,
    ...pending.filter((q) => !r.messages.some((m) => q.id === m.id)),
    ...failed.filter((q) => !r.messages.some((m) => q.id === m.id)),
  ];
  useLayoutEffect(() => {
    const s = scroll.current;
    if (s && bottom.current) s.scrollTop = s.scrollHeight;
  }, [last?.id, draft, pending, reply, failed]);
  useEffect(() => {
    if (!ghost || !r.typing || !live) return;
    const timer = setTimeout(
      () => {
        broadcast(text);
        lastDraft.current = Date.now();
      },
      Math.max(0, 120 - (Date.now() - lastDraft.current)),
    );
    return () => clearTimeout(timer);
  }, [text, ghost, broadcast, live, r.typing]);
  useEffect(() => () => broadcast(""), [broadcast]);
  useEffect(() => {
    const node = scroll.current;
    if (!node) return;
    const resize = new ResizeObserver(() => {
      if (bottom.current) node.scrollTop = node.scrollHeight;
    });
    resize.observe(node);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    const read = () => {
      if (
        !document.hidden &&
        r.receipts &&
        last &&
        last.sender_id !== uid &&
        sent.current !== last.id &&
        bottom.current
      ) {
        sent.current = last.id;
        void act("read", { id: last.id }).then((ok) => {
          if (!ok) sent.current = "";
        });
      }
    };
    read();
    document.addEventListener("visibilitychange", read);
    const s = scroll.current;
    s?.addEventListener("scroll", read);
    return () => {
      document.removeEventListener("visibilitychange", read);
      s?.removeEventListener("scroll", read);
    };
  }, [uid, last?.id, r.receipts, act]);
  async function post(msg: Msg, reply?: string) {
    bottom.current = true;
    queue((v) => [...v, msg]);
    const ok = await act("send", { id: msg.id, body: msg.body, reply });
    queue((v) => v.filter((x) => x.id !== msg.id));
    if (!ok) retry((v) => [...v, msg]);
  }
  function submit() {
    if (!text.trim()) return;
    feedback();
    void post(
      {
        body: text.trim(),
        reply_to: reply?.id,
        id: crypto.randomUUID(),
        sender_id: uid,
        created_at: new Date().toISOString(),
        quote: reply?.body,
        reactions: [],
        pending: true,
      },
      reply?.id,
    );
    set("");
    quote(undefined);
    broadcast("");
    input.current?.focus();
  }
  async function load() {
    const s = scroll.current;
    if (!s || !all.length) return;
    try {
      const x = await request("state", { before: all[0].created_at });
      const h = s.scrollHeight;
      history((o) => [
        ...x.messages.filter((m) => !o.some((v) => v.id === m.id)),
        ...o,
      ]);
      hasMore(x.messages.length === 50);
      requestAnimationFrame(() => (s.scrollTop += s.scrollHeight - h));
    } catch {
      notify("Could not load history.");
    }
  }
  return (
    <div className="du-chat">
      <div className="du-tools">
        <Pace pace={r.pace} act={act} />
        <MissYou room={r} act={act} />
        <button
          className="du-chip"
          aria-pressed={ghost}
          aria-label="Ghost typing"
          onClick={() => {
            if (!r.typing) {
              notify("Enable typing in inbox privacy preferences first.");
              return;
            }
            if (
              !ghost &&
              !confirm(
                "Share your unsent text and edits live until you leave this chat?",
              )
            )
              return;
            broadcast("");
            enable(!ghost);
          }}
        >
          <Ghost size={19} />
        </button>
      </div>
      <div
        className="du-log"
        ref={scroll}
        onScroll={(e) => {
          const v = e.currentTarget;
          bottom.current = v.scrollHeight - v.scrollTop - v.clientHeight < 90;
        }}
        onClick={() => select("")}
      >
        {r.messages.length === 50 && more && (
          <button className="du-link" onClick={load}>
            Older messages
          </button>
        )}
        {!all.length && (
          <div className="du-empty">
            <Heart size={34} />
            <h2>Just you and {partner.name}</h2>
            <p>Send the first message or tap Miss you.</p>
          </div>
        )}
        {all.map((m, i) => {
          const mine = m.sender_id === uid,
            stamp = new Date(m.created_at),
            lost = failed.includes(m);
          return (
            <div key={m.id} className={"du-msg " + (mine ? "mine" : "")}>
              {(!i ||
                new Date(all[i - 1].created_at).toDateString() !==
                  stamp.toDateString()) && (
                <small>
                  {stamp.toLocaleDateString(undefined, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </small>
              )}
              <button
                className="du-bubble"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!m.pending) {
                    select(menu === m.id ? "" : m.id);
                    const el = e.currentTarget;
                    requestAnimationFrame(() =>
                      el.parentElement?.scrollIntoView({ block: "nearest" }),
                    );
                  }
                }}
              >
                {m.quote && <blockquote>{m.quote}</blockquote>}
                {m.body}
              </button>
              {m.reactions.length > 0 && (
                <span className="du-rx">{m.reactions.join(" ")}</span>
              )}
              <time>
                {stamp.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {mine &&
                  (lost
                    ? " · Failed"
                    : m.pending
                      ? " · Sending"
                      : partner.read &&
                          Date.parse(partner.read) >= stamp.getTime()
                        ? " · Read"
                        : " · Sent")}
              </time>
              {lost && (
                <button
                  onClick={() => {
                    retry((v) => v.filter((x) => x !== m));
                    void post(m, m.reply_to);
                  }}
                >
                  Retry
                </button>
              )}
              {menu === m.id && (
                <div className="du-rack">
                  {["❤️", "😂", "🥹", "🔥", "👍", "😘"].map((item) => (
                    <button
                      key={item}
                      onClick={async () => {
                        await act("react", { id: m.id, item });
                        if (older.includes(m)) {
                          const x = await request("state", {
                            before: new Date(stamp.getTime() + 1).toISOString(),
                          });
                          history((v) =>
                            v.map(
                              (o) => x.messages.find((a) => a.id === o.id) ?? o,
                            ),
                          );
                        }
                      }}
                    >
                      {item}
                    </button>
                  ))}
                  <button
                    aria-label="Reply"
                    onClick={() => {
                      quote(m);
                      input.current?.focus();
                    }}
                  >
                    <Reply size={19} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {draft && (
        <div className="du-draft">
          <Ghost size={16} /> {draft}
        </div>
      )}
      {reply && (
        <div className="du-row du-reply">
          <span>Replying to {reply.body.slice(0, 65)}</span>
          <button aria-label="Cancel reply" onClick={() => quote(undefined)}>
            <X />
          </button>
        </div>
      )}
      <div className="du-composer">
        <textarea
          ref={input}
          rows={1}
          maxLength={2000}
          placeholder={ghost ? "Sharing live drafts…" : "Message"}
          aria-label="Message"
          value={text}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          disabled={!text.trim()}
          aria-label="Send"
          onPointerDown={(e) => e.preventDefault()}
          onClick={submit}
        >
          <Send size={20} />
        </button>
      </div>
    </div>
  );
}
