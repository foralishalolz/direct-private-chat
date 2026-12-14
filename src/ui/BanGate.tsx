'use client';
import { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { Lock } from '@/lib/model';
import { request } from './api';
import './gate.css';

export default function BanGate({
  lock,
  logout,
  preview = false,
  remove,
}: {
  lock: Lock;
  logout: () => void;
  preview?: boolean;
  remove?: () => void;
}) {
  const [text, set] = useState(''),
    [filed, submit] = useState(!!lock.appeal),
    [sending, wait] = useState(false),
    [error, fail] = useState('');
  async function send() {
    if (text.trim().length < 10 || filed || sending) return;
    wait(true);
    fail('');
    try {
      if (!preview) await request('session', { op: 'appeal', text: text.trim() });
      submit(true);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="gate scroll full">
      <div className="gate-body">
        <div className="gate-symbol">
          <ShieldAlert size={35} strokeWidth={2.1} />
        </div>
        <h1>{lock.banned ? 'Account banned' : 'Account suspended'}</h1>
        <p>
          {lock.banned
            ? 'This account has been permanently disabled. You can request a review of this decision.'
            : 'Access to bitchat is paused. Your messages and profile are unavailable during this suspension.'}
        </p>
        <dl>
          <dt>Reason</dt>
          <dd>{lock.reason}</dd>
          <dt>{lock.banned ? 'Duration' : 'Access resumes'}</dt>
          <dd suppressHydrationWarning>
            {lock.until
              ? new Date(lock.until).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
              : lock.banned
                ? 'Permanent'
                : 'Pending review'}
          </dd>
          <dt>Reference</dt>
          <dd>BC-{lock.reference}</dd>
        </dl>
        {filed ? (
          <div className="gate-done">
            <CheckCircle2 />
            <div>
              <b>Appeal submitted</b>
              <p>Your appeal is now in the review queue.</p>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <h3>Request a review</h3>
            <p>If you believe there’s been a mistake, include any details that may help our team.</p>
            <textarea
              aria-label="Appeal"
              required
              minLength={10}
              maxLength={1500}
              placeholder="Explain what happened"
              rows={4}
              value={text}
              onChange={(e) => set(e.target.value)}
            />
            {error && <p className="danger">{error}</p>}
            <button className="primary" disabled={sending || text.trim().length < 10}>
              {sending ? 'Submitting…' : 'Submit Appeal'}
            </button>
          </form>
        )}
        {remove && (
          <button className="gate-delete" onClick={remove}>
            Delete Account
          </button>
        )}
        <button className="gate-logout" onClick={logout}>
          {preview ? 'Return to console' : 'Sign Out'}
        </button>
      </div>
    </div>
  );
}
