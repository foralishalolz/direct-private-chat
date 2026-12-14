import { useState } from "react";
import {
  AtSign,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Heart,
  LogOut,
} from "lucide-react";
import { db, endpoint } from "@/lib/supabase";
import { usernameEmail, errorText } from "@/lib/types";
import { checkBan, recordLoginAttempt } from "@/lib/accessLog";
import World from "./World";
import type { Action, Room } from "./api";
export function Brand() {
  return (
    <div className="du-logo">
      <span>
        <Heart fill="currentColor" size={20} />
      </span>
      Together
    </div>
  );
}
export default function Pairing({
  uid,
  room,
  act,
  logout,
  notify,
}: {
  uid?: string;
  room?: Room;
  act?: Action;
  logout?: () => void;
  notify?: (s: string) => void;
}) {
  const [join, mode] = useState(false),
    [user, name] = useState(""),
    [pass, pwd] = useState(""),
    [visible, show] = useState(false),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [code, enter] = useState("");
  async function auth() {
    wait(true);
    error("");
    try {
      const email = usernameEmail(user),
        username = email.split("@")[0];
      if ((await checkBan(username))?.banned) throw Error("Account suspended.");
      if (join) await endpoint("register", { username, password: pass }, false);
      const result = await db().auth.signInWithPassword({
        email,
        password: pass,
      });
      if (result.error) throw result.error;
      void recordLoginAttempt({ username, email, outcome: "success" });
    } catch (e) {
      error(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="du-welcome">
      <aside>
        <Brand />
        <World />
      </aside>
      <div className="du-form">
        {uid ? (
          <>
            <h1>{room?.id ? "Invite your person" : "Just the two of you"}</h1>
            <p>
              {room?.id
                ? "Share this one-time code privately. It expires in 15 minutes."
                : "Create a private space or enter the code your partner shared."}
            </p>
            {room?.code && (
              <button
                className="du-code"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(room.code!);
                    notify?.("Invite copied");
                  } catch {
                    notify?.("Select the code to copy it");
                  }
                }}
              >
                {room.code}
                <Copy size={19} />
              </button>
            )}
            <button
              className="du-main"
              disabled={busy}
              onClick={async () => {
                wait(true);
                await act?.("invite");
                wait(false);
              }}
            >
              {room?.id ? "Generate a new code" : "Create our space"}
            </button>
            {room?.id ? (
              <button
                className="du-link"
                onClick={() => void act?.("leave", { space: room.id })}
              >
                Cancel invitation
              </button>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  wait(true);
                  await act?.("join", { code });
                  wait(false);
                }}
              >
                <div className="du-divide">or</div>
                <label className="du-input">
                  <KeyRound />
                  <input
                    required
                    autoComplete="off"
                    value={code}
                    maxLength={12}
                    minLength={12}
                    onChange={(e) =>
                      enter(
                        e.target.value.toUpperCase().replace(/[^A-F0-9]/g, ""),
                      )
                    }
                    placeholder="Partner’s invite code"
                    aria-label="Partner’s invite code"
                  />
                </label>
                <button
                  className="du-secondary"
                  disabled={busy || code.length !== 12}
                >
                  Join partner
                </button>
              </form>
            )}
            <button className="du-link" onClick={logout}>
              <LogOut size={16} />
              Sign out
            </button>
          </>
        ) : (
          <>
            <h1>{join ? "Make it yours" : "Welcome back"}</h1>
            <p>
              {join
                ? "One account for you. One for your person."
                : "Sign in with your BitchAt account."}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void auth();
              }}
            >
              <label className="du-input">
                <AtSign />
                <input
                  required
                  value={user}
                  onChange={(e) => name(e.target.value)}
                  placeholder="Username"
                  autoCapitalize="none"
                  autoComplete="username"
                  spellCheck={false}
                  aria-label="Username"
                  maxLength={25}
                />
              </label>
              <label className="du-input">
                <KeyRound />
                <input
                  type={visible ? "text" : "password"}
                  value={pass}
                  onChange={(e) => pwd(e.target.value)}
                  minLength={join ? 10 : 1}
                  maxLength={128}
                  required
                  autoComplete={join ? "new-password" : "current-password"}
                  aria-label="Password"
                  placeholder={join ? "Password (10+ characters)" : "Password"}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </label>
              {err && (
                <div className="du-error" role="alert">
                  {err}
                </div>
              )}
              <button className="du-main" disabled={busy}>
                {busy ? "One moment…" : join ? "Create account" : "Sign in"}
              </button>
            </form>
            <div className="du-switch">
              {join ? "Already have an account?" : "New to Together?"}{" "}
              <button
                onClick={() => {
                  mode(!join);
                  error("");
                }}
                disabled={busy}
              >
                {join ? "Sign in" : "Create account"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
