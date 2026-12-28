import { useEffect, useState } from 'react';
import { Check, KeyRound, LoaderCircle, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from './store';
import { Sheet } from './Sheet';
import { request } from './api';
import { CodeCard, PasswordInput } from './AccountForm';
import './profile-cards.css';

type Manage = { back: () => void; close: () => void };
type Options = { email: string; verified: boolean; saved: boolean; mail: boolean };

function RecoverySettings({ back, close }: Manage) {
  const [options, set] = useState<Options>();
  const [issue, fail] = useState('');
  const [busy, wait] = useState(false);
  const [backup, save] = useState('');
  const [confirm, verify] = useState(false);
  const [retry, again] = useState(0);
  const [email, edit] = useState('');
  useEffect(() => {
    const task = new AbortController();
    void request<Options>('recovery', { op: 'options' }, task.signal)
      .then((r) => {
        set(r);
        edit(r.email);
      })
      .catch(() => {
        if (!task.signal.aborted) fail('Couldn’t load recovery settings.');
      });
    return () => task.abort();
  }, [retry]);
  async function submit(op: 'configure' | 'verify' | 'confirm', form?: HTMLFormElement) {
    if (busy) return;
    const fields = form ? new FormData(form) : null;
    wait(true);
    fail('');
    try {
      const next = await request<Options & { code?: string }>('recovery', {
        op,
        email,
        current: fields?.get('current'),
        code: fields?.get('code'),
      });
      if (op === 'confirm') {
        verify(true);
        return;
      }
      set({ saved: next.saved, mail: next.mail, verified: next.verified, email: next.email });
      edit(next.email);
      verify(false);
      save(next.code || '');
    } catch (err) {
      fail((err as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title="Account recovery" className="access-settings" close={close} locked={busy} back={back}>
      {!options ? (
        <div className="access-form">
          {issue ? (
            <>
              <div className="field-error" role="alert">
                {issue}
              </div>
              <button
                className="secondary"
                onClick={() => {
                  fail('');
                  again((v) => v + 1);
                }}
              >
                Retry
              </button>
            </>
          ) : (
            <LoaderCircle role="status" aria-label="Loading" />
          )}
        </div>
      ) : backup ? (
        <CodeCard code={backup} done={() => save('')} action="Done" />
      ) : (
        <form
          key={confirm ? 'verify' : 'configure'}
          className="access-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit(confirm ? 'verify' : 'configure', e.currentTarget);
          }}
        >
          {confirm ? (
            <div className="access-group">
              <label htmlFor="verify-email">Email verification code</label>
              <div className="access-box">
                <KeyRound size={19} />
                <input name="code" id="verify-email" required autoComplete="one-time-code" maxLength={64} />
              </div>
            </div>
          ) : (
            <>
              <div className="access-group">
                <label htmlFor="backup-email">
                  Email
                  {options.verified && options.email === email ? (
                    <span className="available">
                      <Check size={14} />
                      Verified
                    </span>
                  ) : (
                    <span>Optional</span>
                  )}
                </label>
                <div className="access-box">
                  <Mail size={19} />
                  <input
                    type="email"
                    name="email"
                    id="backup-email"
                    autoComplete="email"
                    maxLength={254}
                    value={email}
                    onChange={(e) => edit(e.target.value)}
                  />
                </div>
              </div>
              {options.mail && email && options.email === email && !options.verified && (
                <button type="button" className="auth-switch" disabled={busy} onClick={() => void submit('confirm')}>
                  Verify email
                </button>
              )}
              <PasswordInput name="current" label="Current password" />
            </>
          )}
          {issue && (
            <div className="field-error" role="alert">
              {issue}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? 'Saving…'
              : confirm
                ? 'Verify'
                : options.saved
                  ? 'Save & replace recovery code'
                  : 'Save & create recovery code'}
          </button>
          {confirm && (
            <button
              type="button"
              className="auth-switch"
              onClick={() => {
                fail('');
                verify(false);
              }}
            >
              Cancel
            </button>
          )}
        </form>
      )}
    </Sheet>
  );
}

export function ChangePassword({ back, close }: Manage) {
  const { auth, toast } = useApp();
  const [busy, wait] = useState(false);
  const [issue, fail] = useState('');
  const [recovery, open] = useState(false);
  if (recovery) return <RecoverySettings close={close} back={() => open(false)} />;
  return (
    <Sheet title="Password and security" close={close} back={back} locked={busy} className="access-settings">
      <form
        className="access-form"
        noValidate
        onInput={() => fail('')}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = new FormData(e.currentTarget);
          const current = String(form.get('current') ?? ''),
            next = String(form.get('next') ?? '');
          if (!current) return fail('Enter your current password.');
          if (next.length < 10) return fail('Use at least 10 characters.');
          if (current === next) return fail('Choose a different password.');
          if (form.get('confirm') !== next) return fail('Passwords don’t match.');
          wait(true);
          try {
            await auth({ op: 'password', current, password: next });
            back();
            toast('Password updated');
          } catch (err) {
            fail((err as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <button
          type="button"
          className="secondary"
          onClick={() => {
            fail('');
            open(true);
          }}
        >
          <ShieldCheck size={20} />
          Account recovery
        </button>
        <PasswordInput name="current" label="Current password" />
        <PasswordInput name="next" label="New password" create />
        <PasswordInput name="confirm" label="Retype new password" autoComplete="new-password" />
        {issue && (
          <div className="field-error" role="alert">
            {issue}
          </div>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Updating…' : 'Change password'}
        </button>
      </form>
    </Sheet>
  );
}
