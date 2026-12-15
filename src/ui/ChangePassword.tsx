import { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { useApp } from './store';
import { Sheet, Avatar } from './UI';
import './profile-cards.css';
function PasswordField({
  name,
  label,
  value,
  change,
}: {
  name: string;
  label: string;
  value: string;
  change: (v: string) => void;
}) {
  const [shown, show] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className={'key-input ' + (value ? 'has-value' : '')}>
      <label>
        <span>{label}</span>
        <input
          type={shown ? 'text' : 'password'}
          name={name}
          required
          autoComplete={name === 'current' ? 'current-password' : 'new-password'}
          minLength={name === 'current' ? 1 : 10}
          maxLength={128}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {!!value && (
        <button type="button" aria-label={(shown ? 'Hide ' : 'Show ') + label} onClick={() => show(!shown)}>
          <Icon size={20} />
        </button>
      )}
    </div>
  );
}
export function ChangePassword({ back, close }: { back: () => void; close: () => void }) {
  const { user, auth, toast } = useApp();
  const [current, old] = useState(''),
    [next, choose] = useState(''),
    [confirm, retype] = useState(''),
    [busy, wait] = useState(false),
    [issue, fail] = useState('');
  const problem =
    next && current === next
      ? 'Choose a different password.'
      : confirm && next !== confirm
        ? 'The new passwords don’t match.'
        : '';
  const last = user.passwordChangedAt
    ? new Date(user.passwordChangedAt).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';
  return (
    <Sheet title="Change password" close={close} back={back} large className="glass-page change-key">
      <form
        className="key-form"
        onChange={() => fail('')}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || problem) return;
          wait(true);
          fail('');
          try {
            await auth({ op: 'password', current, password: next });
            back();
            toast('Password updated');
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <p>Use this password to sign in to BitChat. Choose at least 10 characters.</p>
        <details>
          <summary>How to create a strong password</summary>
          <p>Use a unique passphrase made of several unrelated words, or generate one in your password manager.</p>
        </details>
        <div className="key-account">
          <KeyRound size={23} />
          <div>
            <b>{user.name}</b>
            <small>@{user.username}</small>
          </div>
          <Avatar person={user} size={46} />
        </div>
        <PasswordField label="Current password" name="current" value={current} change={old} />
        {last && <small>Last changed {last}</small>}
        <PasswordField label="New password" name="next" value={next} change={choose} />
        <PasswordField label="Retype new password" name="confirm" value={confirm} change={retype} />
        {(issue || problem) && (
          <p className="danger" role="alert">
            {issue || problem}
          </p>
        )}
        <details>
          <summary>Forgot your password?</summary>
          <p>
            Check your saved passwords for this site. Stay signed in while you look. BitChat requires your current
            password to change it.
          </p>
        </details>
        <p className="device-hint">
          <ShieldCheck size={20} />
          Changing your password signs you out on all other devices.
        </p>
        <button className="silk-primary" disabled={busy || !!problem || !current || !confirm || next.length < 10}>
          {busy ? 'Updating…' : 'Change password'}
        </button>
      </form>
    </Sheet>
  );
}
