"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowRight, AtSign, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { db, endpoint } from "@/lib/supabase";
import { errorText, usernameEmail } from "@/lib/types";
import { checkBan, recordLoginAttempt, type BanState } from "@/lib/accessLog";
import { Brand, ErrorNote, IconButton, Spinner } from "./UI";
import BanGate from "./BanGate";

import GlassArt from './GlassArt'
type Mode = "login" | "register";

export default function AuthScreen({ initialError = "" }: { initialError?: string }) {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [ban, setBan] = useState<BanState | null>(null);
  const submitting = useRef(false);
  const loginTab = useRef<HTMLButtonElement>(null);
  const registerTab = useRef<HTMLButtonElement>(null);

  function choose(next: Mode) {
    if (submitting.current) return;
    setMode(next);
    setError("");
  }

  function tabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "login" : event.key === "End" ? "register" : mode === "login" ? "register" : "login";
    choose(next);
    (next === "login" ? loginTab : registerTab).current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const email = usernameEmail(username);
      // A suspended account is stopped before the password is even checked.
      const known = await checkBan(username);
      if (known?.banned) { setBan(known); return; }
      if (mode === "register") {
        await endpoint("register", { username: email.split("@")[0], password }, false);
      }
      const result = await db().auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      void recordLoginAttempt({ username: email.split("@")[0], email, outcome: "success" });
    } catch (cause) {
      const message = errorText(cause);
      setError(message);
      try {
        const email = usernameEmail(username);
        void recordLoginAttempt({ username: email.split("@")[0], email, outcome: "failed", reason: message });
      } catch { /* invalid username is already reported above */ }
      if (/suspend|banned/i.test(message)) {
        const blocked = await checkBan(username);
        if (blocked?.banned) setBan(blocked);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (ban) {
    return <BanGate ban={ban} username={username.replace(/^@/, "").trim().toLowerCase()} email={usernameEmail(username)}
      onBack={() => { setBan(null); setError(""); }} />;
  }

  return (
    <main className="auth-screen">
      <div className="gx-waves" aria-hidden="true"><i/><i/><i/></div><GlassArt/>
      <section className="auth-card" aria-label="BitchAt account">
        <h1>BitchAt<span>.</span></h1>
        <p className="auth-intro">Stay close, wherever you are.</p>
        <form onSubmit={submit} className="auth-form" aria-busy={busy}>
          <div className="auth-tabs" role="tablist" aria-label="Account">
            <button ref={loginTab} id="login-tab" type="button" role="tab" aria-selected={mode === "login"} aria-controls="auth-fields" tabIndex={mode === "login" ? 0 : -1} disabled={busy} onKeyDown={tabKey} onClick={() => choose("login")}>Log in</button>
            <button ref={registerTab} id="register-tab" type="button" role="tab" aria-selected={mode === "register"} aria-controls="auth-fields" tabIndex={mode === "register" ? 0 : -1} disabled={busy} onKeyDown={tabKey} onClick={() => choose("register")}>Create account</button>
          </div>
          <div id="auth-fields" className="auth-fields" role="tabpanel" aria-labelledby={mode === "login" ? "login-tab" : "register-tab"}>
            <label className="input-icon">
              <AtSign size={19} aria-hidden="true" />
              <input name="username" aria-label="Username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Username" required minLength={3} maxLength={25} pattern="@?[A-Za-z0-9_]{3,24}" disabled={busy} value={username} onChange={event => setUsername(event.target.value)} />
            </label>
            <label className="input-icon">
              <LockKeyhole size={19} aria-hidden="true" />
              <input name="password" aria-label="Password" autoComplete={mode === "login" ? "current-password" : "new-password"} type={show ? "text" : "password"} placeholder="Password" required minLength={mode === "register" ? 10 : 1} maxLength={128} disabled={busy} value={password} onChange={event => setPassword(event.target.value)} />
              <IconButton label={show ? "Hide password" : "Show password"} onClick={() => setShow(value => !value)}>{show ? <EyeOff size={19} /> : <Eye size={19} />}</IconButton>
            </label>
            <ErrorNote text={error} />
            <button className="primary auth-submit" disabled={busy} aria-label={mode === "login" ? "Log in" : "Create account"}>
              {busy ? <Spinner /> : <><span>{mode === "login" ? "Log in" : "Create account"}</span><ArrowRight size={19} /></>}
            </button>
          </div>
        </form>
        {mode==='register'&&<small className="gx-policy">Use 10 or more characters for your password. Staff can review stored chats, sign-ins and feature counts for moderation.</small>}
      </section>
    </main>
  );
}
