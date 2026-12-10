"use client";

import { useState } from "react";
import { ArrowLeft, CheckCircle2, LogOut, MessageSquareWarning, ShieldAlert } from "lucide-react";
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
      <div className="ban-gate-glow" aria-hidden="true" />
      <section className="ban-card" aria-label="Account suspended">
        <header className="ban-head">
          <Brand small />
          <span className="ban-badge"><ShieldAlert size={14} aria-hidden="true" /> Account suspended</span>
        </header>
        <h1>This account is paused</h1>
        <p className="ban-lead">
          @{username} can no longer sign in or send messages. This is a moderation decision, not a device problem.
        </p>
        <dl className="ban-facts">
          <div><dt>Reason</dt><dd>{details?.reason || "Not specified"}</dd></div>
          <div><dt>Suspended on</dt><dd>{dateText(details?.created_at) || "Recently"}</dd></div>
          <div><dt>Length</dt><dd>{permanent ? "Indefinite" : `Until ${dateText(details?.expires_at)}`}</dd></div>
        </dl>

        {sent ? (
          <div className="ban-sent" role="status">
            <CheckCircle2 size={22} aria-hidden="true" />
            <div>
              <strong>Appeal received</strong>
              <p>An administrator will review it. You can sign in again once the suspension is lifted.</p>
            </div>
          </div>
        ) : (
          <form className="ban-form" onSubmit={submit}>
            <h2><MessageSquareWarning size={17} aria-hidden="true" /> Write an appeal</h2>
            <p>Explain what happened in your own words. Be specific and respectful — it goes straight to the moderator.</p>
            <label>
              <span>Your appeal</span>
              <textarea required minLength={8} maxLength={2000} rows={5} value={message} disabled={busy}
                onChange={event => setMessage(event.target.value)}
                placeholder="I think this was a mistake because…" />
            </label>
            <label>
              <span>Contact (optional)</span>
              <input maxLength={160} value={contact} disabled={busy}
                onChange={event => setContact(event.target.value)}
                placeholder="Email or Instagram handle" />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="ban-actions">
              <button className="primary" disabled={busy || message.trim().length < 8}>
                {busy ? "Sending…" : "Send appeal"}
              </button>
              {onSignOut && <button type="button" className="ban-quiet" onClick={onSignOut}><LogOut size={16} /> Sign out</button>}
            </div>
          </form>
        )}
        {!sent && onBack && <button type="button" className="ban-back" onClick={onBack}><ArrowLeft size={15} /> Back to sign in</button>}
        <p className="ban-note">Appeals are limited to three per day. Suspensions apply to the whole account, not one conversation.</p>
      </section>
    </main>
  );
}
