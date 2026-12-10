"use client";

import { useState } from "react";
import { ArrowLeft, Check, CheckCircle2, Clock3, LogOut, MessageSquareWarning, ShieldAlert } from "lucide-react";
import { sendBanAppeal, type BanState } from "@/lib/accessLog";
import { Brand } from "./UI";

function dateText(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function BanGate({
  ban,
  username,
  email,
  onSignOut,
  onBack,
}: {
  ban: BanState;
  username: string;
  email: string;
  onSignOut?: () => void;
  onBack?: () => void;
}) {
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(!!ban.appealPending);
  const [error, setError] = useState("");
  const details = ban.ban;
  const permanent = details ? !details.expires_at : true;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await sendBanAppeal({ username, email, message: message.trim(), contact: contact.trim() });
      if (!result) throw new Error("The appeal could not be sent. Check your connection and try again.");
      if (!result.ok) throw new Error(result.error || "The appeal could not be sent.");
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The appeal could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ban-gate">
      <div className="ban-aurora" aria-hidden="true" />
      <section className="ban-card" aria-label="Account suspended">
        <header className="ban-head">
          <Brand small />
          <span className="ban-badge"><ShieldAlert size={13} aria-hidden="true" />Suspended</span>
        </header>
        <span className="ban-mark" aria-hidden="true"><ShieldAlert size={30} /></span>
        <h1>This account is paused</h1>
        <dl className="ban-facts">
          <div><dt>Reason</dt><dd>{details?.reason || "Not specified"}</dd></div>
          <div><dt>Since</dt><dd><Clock3 size={13} aria-hidden="true" />{dateText(details?.created_at) || "Recently"}</dd></div>
          <div><dt>Until</dt><dd>{permanent ? "Indefinite" : dateText(details?.expires_at)}</dd></div>
        </dl>

        {sent ? (
          <div className="ban-sent" role="status">
            <span className="ban-sent-mark"><CheckCircle2 size={24} aria-hidden="true" /></span>
            <div>
              <strong>Appeal received</strong>
              <small>An administrator will review it.</small>
            </div>
          </div>
        ) : (
          <form className="ban-form" onSubmit={submit}>
            <h2><MessageSquareWarning size={17} aria-hidden="true" />Appeal</h2>
            <label>
              <span>Your appeal</span>
              <textarea required minLength={8} maxLength={2000} rows={4} aria-label="Your appeal" value={message} disabled={busy}
                onChange={event => setMessage(event.target.value)}
               />
            </label>
            <label>
              <span>Contact</span>
              <input maxLength={160} aria-label="Contact" value={contact} disabled={busy}
                onChange={event => setContact(event.target.value)}
                />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="ban-actions">
              <button className="primary" disabled={busy || message.trim().length < 8}>
                {busy ? "Sending…" : <>Send appeal<Check size={17} aria-hidden="true" /></>}
              </button>
              {onSignOut && <button type="button" className="ban-quiet" onClick={onSignOut}><LogOut size={16} /> Sign out</button>}
            </div>
          </form>
        )}
        {!sent && onBack && <button type="button" className="ban-back" onClick={onBack}><ArrowLeft size={15} /> Back to sign in</button>}
      </section>
    </main>
  );
}
