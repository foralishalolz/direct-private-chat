"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  MessageCircle,
  Gamepad2,
  Cat,
  StickyNote,
  Settings,
  LockKeyhole,
  Star,
  X,
  Volume2,
  VolumeX,
} from "lucide-react";
import { db } from "@/lib/supabase";
import { heartbeatSession } from "@/lib/accessLog";
import Chat from "@/features/together/Chat";
import Pairing, { Brand } from "@/features/together/Pairing";
import PrivacyLock, { pinKey } from "@/features/together/PrivacyLock";
import Notes from "@/features/together/Notes";
import { Pet, Games } from "@/features/together/Play";
import { useDuo } from "@/features/together/realtime";
import { feedback, chime } from "@/features/together/api";
import "./together.css";
const tabs = [
  { label: "Chat", I: MessageCircle },
  { label: "Games", I: Gamepad2 },
  { label: "Pet", I: Cat },
  { label: "Notes", I: StickyNote },
];
function Loading() {
  return (
    <div className="du-center">
      <Brand />
    </div>
  );
}
export default function Together() {
  const [uid, set] = useState<string>(),
    [lock, hide] = useState(false),
    [theme, skin] = useState("dusk"),
    [sound, audio] = useState(false);
  const [msg, toast] = useState(""),
    timer = useRef<number>(0);
  const notify = useCallback((s: string) => {
    toast(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => toast(""), 3000);
  }, []);
  useEffect(() => {
    document.title = "Together · BitchAt";
    skin(localStorage.getItem("duo-theme") || "dusk");
    const viewport = window.visualViewport,
      fit = () => {
        const el = document.querySelector<HTMLElement>(".du");
        if (el && viewport && viewport.scale === 1) {
          el.style.height = viewport.height + "px";
          el.style.top = viewport.offsetTop + "px";
        }
      };
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    let active: string | undefined;
    const { data } = db().auth.onAuthStateChange((event, s) => {
      const id = s?.user.id ?? "";
      if (active !== id) {
        active = id;
        hide(Boolean(id && localStorage.getItem(pinKey(id))));
        set(id);
      }
      if (s && ["INITIAL_SESSION", "SIGNED_IN"].includes(event))
        void heartbeatSession(s.access_token);
    });
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      data.subscription.unsubscribe();
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, []);
  useEffect(() => {
    const blur = () => {
        if (uid && document.hidden) {
          document.querySelector(".du")?.classList.add("du-hidden");
          toast("");
          hide(true);
        } else if (!document.hidden) {
          document.querySelector(".du")?.classList.remove("du-hidden");
        }
      },
      key = (e: KeyboardEvent) => {
        if (uid && e.key === "Escape") hide(true);
      };
    document.addEventListener("visibilitychange", blur);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("visibilitychange", blur);
      window.removeEventListener("keydown", key);
    };
  }, [uid]);
  const logout = async () => {
    const { error } = await db().auth.signOut({ scope: "local" });
    if (error) notify("Sign out failed. Try again when online.");
  };
  return (
    <main
      className={"du " + theme}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) {
          feedback();
          if (sound) chime();
        }
      }}
    >
      {uid === undefined ? (
        <Loading />
      ) : !uid ? (
        <Pairing />
      ) : lock ? (
        <PrivacyLock uid={uid} logout={logout} finished={() => hide(false)} />
      ) : (
        <Space
          key={uid}
          uid={uid}
          notify={notify}
          logout={logout}
          lock={() => hide(true)}
          theme={theme}
          choose={(v) => {
            skin(v);
            localStorage.setItem("duo-theme", v);
          }}
          sound={sound}
          toggle={() => audio(!sound)}
        />
      )}
      {msg && !lock && (
        <div role="status" className="du-toast">
          {msg}
        </div>
      )}
    </main>
  );
}
function Space({
  uid,
  notify,
  logout,
  lock,
  theme,
  choose,
  sound,
  toggle,
}: {
  uid: string;
  notify: (s: string) => void;
  logout: () => void;
  lock: () => void;
  theme: string;
  choose: (v: string) => void;
  sound: boolean;
  toggle: () => void;
}) {
  const [tab, go] = useState(0),
    [prefs, show] = useState(false),
    [setup, pin] = useState(false);
  const { room: r, error, act, live, draft, broadcast } = useDuo(uid, notify);
  const [unread, mark] = useState(false);
  const latest = r?.messages?.at(-1);
  useEffect(() => {
    if (tab === 0) mark(false);
    else if (latest && latest.sender_id !== uid) mark(true);
  }, [latest?.id, uid]);
  useEffect(() => {
    if (tab === 0) mark(false);
  }, [tab]);
  if (error)
    return (
      <div className="du-center">
        <div>
          <p>{error}</p>
          <button className="du-main" onClick={() => act("state")}>
            Retry
          </button>
          <button className="du-link" onClick={logout}>
            Sign out
          </button>
          {error === "Space unavailable." && (
            <button
              className="du-link"
              onClick={() =>
                confirm("Permanently delete this space for both people?") &&
                act("leave", { space: r?.id, both: true })
              }
            >
              Delete space
            </button>
          )}
        </div>
      </div>
    );
  if (!r) return <Loading />;
  if (!r.id || r.members.length !== 2)
    return (
      <Pairing uid={uid} room={r} act={act} notify={notify} logout={logout} />
    );
  if (setup)
    return (
      <PrivacyLock
        setup
        uid={uid}
        finished={() => {
          pin(false);
          notify("PIN saved on this device");
        }}
        cancel={() => pin(false)}
        logout={logout}
      />
    );
  const other = r.members.find((m) => m.id !== uid)!;
  return (
    <section className="du-app">
      <aside className="du-side">
        <Brand />
        <nav>
          {tabs.map(({ label, I }, i) => (
            <button
              data-update={
                (i === 0 && unread) ||
                (i === 1 &&
                  tab !== 1 &&
                  !!r.game &&
                  !r.winner &&
                  r.turn === r.seat)
              }
              aria-current={tab === i ? "page" : undefined}
              key={label}
              onClick={() => go(i)}
            >
              <I fill={tab === i ? "currentColor" : "none"} />
              {label}
            </button>
          ))}
        </nav>
        <a href="/">BitchAt inbox</a>
      </aside>
      <div className="du-panel">
        <header>
          <div className="du-avatar">{Array.from(other.name)[0]}</div>
          <div className="du-title">
            <b>{other.name}</b>
            <small>{live ? "Live sync" : "Reconnecting…"}</small>
          </div>
          <button
            className="du-chip du-balance"
            onClick={() => go(2)}
            aria-label={r.coins + " stars, open wardrobe"}
          >
            <Star size={16} fill="currentColor" />
            {r.coins}
          </button>
          <button className="du-circle" aria-label="Lock space" onClick={lock}>
            <LockKeyhole size={19} />
          </button>
          <button
            className="du-circle"
            aria-label="Settings"
            onClick={() => show(true)}
          >
            <Settings size={20} />
          </button>
        </header>
        {tab === 0 ? (
          <Chat
            room={r}
            uid={uid}
            act={act}
            notify={notify}
            live={live}
            draft={draft}
            broadcast={broadcast}
          />
        ) : tab === 1 ? (
          <Games room={r} act={act} />
        ) : tab === 2 ? (
          <Pet room={r} act={act} />
        ) : (
          <Notes room={r} act={act} />
        )}
      </div>
      {prefs && (
        <div className="du-overlay">
          <section className="du-sheet">
            <div className="du-row">
              <h2>Our space</h2>
              <button
                className="du-circle"
                aria-label="Close settings"
                onClick={() => show(false)}
              >
                <X />
              </button>
            </div>
            <p>
              {r.today} hearts today · {r.total} all time
            </p>
            <h3>Chat theme</h3>
            <div className="du-trio">
              {["dusk", "lagoon", "honey"].map((v) => (
                <button
                  key={v}
                  className={v}
                  aria-pressed={theme === v}
                  onClick={() => choose(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <button className="du-secondary" onClick={toggle}>
              {sound ? <Volume2 /> : <VolumeX />} Sounds {sound ? "on" : "off"}
            </button>
            <button className="du-secondary" onClick={() => pin(true)}>
              {localStorage.getItem(pinKey(uid)) ? "Change" : "Set"} device PIN
            </button>
            <p>
              The lock hides this screen on this device. Messages are not
              end-to-end encrypted.
            </p>
            <a className="du-link" href="/">
              Open BitchAt inbox
            </a>
            <button className="du-link" onClick={logout}>
              Sign out
            </button>
            <button
              className="du-link du-error"
              onClick={async () => {
                if (
                  confirm(
                    "Permanently delete the chat, notes, kitten and scores for both of you? This cannot be undone.",
                  )
                ) {
                  if (await act("leave", { space: r?.id, both: true })) {
                    show(false);
                    go(0);
                  }
                }
              }}
            >
              Delete shared space
            </button>
          </section>
        </div>
      )}
    </section>
  );
}
