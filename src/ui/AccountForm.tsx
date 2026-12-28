import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  AtSign,
  Check,
  CircleAlert,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  UserRound,
} from 'lucide-react';
import { request } from './api';
import './access.css';
import { Sheet } from './Sheet';
import type { View } from './Welcome';

export type AccountMode = 'login' | 'register';
type Credentials = {
  op: AccountMode;
  profile: { name: string; username: string; pic: string; bio: string };
  username: string;
  password: string;
  email?: string;
};
const normalize = (value: string) => value.trim().replace(/^@/, '').toLowerCase();
const handle = /^[a-z0-9_][a-z0-9_.]{2,23}$/;
function message(e: unknown) {
  return e instanceof Error && e.name !== 'TimeoutError' && e.name !== 'TypeError'
    ? e.message
    : 'Couldn’t connect. Try again.';
}

export function CodeCard({ code, done, action }: { code: string; done: () => void; action: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, select] = useState(false);
  const id = useId();
  return (
    <section className="code-card">
      <KeyRound size={30} aria-hidden />
      <label htmlFor={id}>One-time recovery code</label>
      <input id={id} readOnly value={code} spellCheck={false} onClick={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
          } catch {
            const el = document.getElementById(id) as HTMLInputElement;
            el.focus();
            el.select();
            select(true);
          }
        }}
      >
        {copied ? <Check size={18} /> : <Copy size={18} />}
        {copied ? 'Copied' : manual ? 'Code selected' : 'Copy code'}
      </button>
      <button type="button" className="primary" onClick={done}>
        {action}
      </button>
    </section>
  );
}

export function PasswordInput({
  label,
  create = false,
  name = 'password',
  autoComplete,
  problem,
  watch,
  active = true,
}: {
  label: string;
  create?: boolean;
  name?: string;
  autoComplete?: string;
  problem?: string;
  watch?: (v: string) => void;
  active?: boolean;
}) {
  const [shown, toggle] = useState(false);
  const [value, set] = useState('');
  const id = useId();
  const repeated = /^(.)\1+$|^(.{1,4})\2{2,}$/i.test(value);
  const predictable = /^(password|qwerty|123456|abcdefgh|letmein|bitchat)/i.test(value);
  const strength = !value
    ? 0
    : value.length < 10 || repeated || predictable
      ? 1
      : Math.min(
          4,
          2 + Number(value.length >= 14) + Number(value.length >= 18 || (/[^a-z0-9]/i.test(value) && /\d/.test(value))),
        );
  return (
    <div className="access-group">
      <label htmlFor={id}>{label}</label>
      <div className="access-box" data-invalid={!!problem}>
        <LockKeyhole aria-hidden size={19} />
        <input
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          required
          autoComplete={autoComplete || (create ? 'new-password' : 'current-password')}
          minLength={create ? 10 : undefined}
          maxLength={128}
          aria-invalid={!!problem}
          aria-describedby={problem ? id + '-err' : undefined}
          onChange={(event) => {
            const v = event.target.value;
            if (create) set(v);
            watch?.(v);
          }}
        />
        {active && (
          <button
            type="button"
            aria-label={(shown ? 'Hide ' : 'Show ') + label.toLowerCase()}
            aria-pressed={shown}
            onClick={() => toggle(!shown)}
          >
            {shown ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
      </div>
      {problem && (
        <small className="field-error" id={id + '-err'}>
          {problem}
        </small>
      )}
      {create && value && (
        <div className="strength" data-rank={strength} aria-live="polite">
          {[1, 2, 3, 4].map((i) => (
            <i data-lit={i <= strength} key={i} />
          ))}
          <span>{['', value.length < 10 ? 'Too short' : 'Weak', 'Fair', 'Good', 'Strong'][strength]}</span>
        </div>
      )}
    </div>
  );
}

export function AccountForm({
  mode,
  close,
  authenticate,
  navigationForm,
  initialError = '',
  bio = '',
  help,
  navigate,
  mail,
  enterApp,
}: {
  mode: View;
  close: () => void;
  authenticate: (data: Credentials) => Promise<string | void>;
  navigationForm?: string;
  initialError?: string;
  bio?: string;
  help?: ReactNode;
  navigate?: (view: View) => void;
  mail?: boolean;
  enterApp?: () => void;
}) {
  const [view, show] = useState(mode);
  const [loading, wait] = useState(false);
  const [error, fail] = useState(initialError);
  const [issues, errors] = useState<Record<string, string>>({});
  const [username, setName] = useState('');
  const [availability, status] = useState<{ name: string; available: boolean }>();
  const [backup, save] = useState('');
  const [sent, mark] = useState(false);
  const [active, enable] = useState(false);
  const forgot = view === 'forgot',
    register = view === 'register',
    login = view === 'login';
  const name = normalize(username);
  const available = register && availability?.name === name ? availability.available : undefined;
  const title = backup ? 'Save your code' : forgot ? 'Reset password' : login ? 'Sign In' : 'Create Account';
  useEffect(() => {
    const f = requestAnimationFrame(() => enable(true));
    return () => cancelAnimationFrame(f);
  }, []);
  useEffect(() => {
    if (!register || !handle.test(name)) return;
    const task = new AbortController();
    const timer = setTimeout(() => {
      void request<{ available: boolean }>('availability', { username: name }, task.signal)
        .then((r) => {
          if (!task.signal.aborted) status({ name, available: r.available });
        })
        .catch(() => {
          /* The unique index makes the final decision at signup. */
        });
    }, 380);
    return () => {
      clearTimeout(timer);
      task.abort();
    };
  }, [name, register]);
  const go = (next: View) => {
    fail('');
    errors({});
    mark(false);
    save('');
    if (navigate) navigate(next);
    else show(next);
  };
  async function submit(form: HTMLFormElement) {
    if (loading) return;
    const fields = new FormData(form);
    const field = (key: string) => String(fields.get(key) ?? '');
    const username = normalize(field('username')),
      password = field('password'),
      email = field('email').trim(),
      code = field('code').trim();
    const invalid: Record<string, string> = {};
    if (register && !field('name').trim()) invalid.name = 'Enter your name.';
    if (!handle.test(username) && !(forgot && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(username)))
      invalid.username = forgot
        ? 'Enter your username or email.'
        : 'Use 3 to 24 letters, numbers, dots or underscores.';
    if (register && email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) invalid.email = 'Enter a valid email address.';
    if (forgot && !code) invalid.code = 'Enter a recovery code.';
    if (!password || (!login && password.length < 10))
      invalid.password = login ? 'Enter your password.' : 'Use at least 10 characters.';
    errors(invalid);
    fail('');
    if (Object.keys(invalid).length) {
      (form.elements.namedItem(Object.keys(invalid)[0]) as HTMLInputElement)?.focus();
      return;
    }
    wait(true);
    try {
      if (forgot) {
        const result = await request<{ code: string }>('recovery', {
          op: 'reset',
          identifier: username,
          password,
          code,
        });
        save(result.code);
      } else {
        const result = await authenticate({
          op: view,
          profile: { name: field('name').trim(), username, pic: '', bio },
          username,
          password,
          ...(email ? { email } : {}),
        });
        if (result) save(result);
      }
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }

  function field(key: string, label: string, icon: ReactNode, autoComplete: string, limit: number) {
    const problem = issues[key] || (key === 'username' && available === false ? 'Username taken' : undefined);
    const positive = key === 'username' && available && !problem;
    return (
      <div className="access-group">
        <label htmlFor={'entry-' + key}>
          {label}
          {key === 'email' && <span>Optional</span>}
          {positive && (
            <span className="available" role="status">
              <Check size={14} />
              Available
            </span>
          )}
        </label>
        <div className="access-box" data-invalid={!!problem}>
          {icon}
          <input
            name={key}
            id={'entry-' + key}
            type={key === 'email' ? 'email' : 'text'}
            autoComplete={autoComplete}
            required={key !== 'email'}
            spellCheck={false}
            autoCapitalize={key === 'name' ? 'words' : 'none'}
            autoCorrect="off"
            aria-invalid={!!problem}
            aria-describedby={problem ? 'issue-' + key : undefined}
            maxLength={limit}
            onChange={(e) => {
              if (key === 'username') {
                setName(e.target.value);
                mark(false);
              }
            }}
          />
        </div>
        {problem && (
          <small className="field-error" role="alert" id={'issue-' + key}>
            {problem}
          </small>
        )}
      </div>
    );
  }
  return (
    <Sheet
      title={title}
      close={
        backup
          ? () => {
              if (forgot) go('login');
              else enterApp?.();
            }
          : close
      }
      locked={loading}
      className="identity-sheet entry-dialog"
      inlineCloseForm={navigationForm}
    >
      {backup ? (
        <CodeCard
          code={backup}
          action={forgot ? 'Sign In' : 'Continue'}
          done={() => {
            if (forgot) go('login');
            else enterApp?.();
          }}
        />
      ) : (
        <form
          key={view}
          className="form-block access-form"
          action={forgot ? '/api/recovery' : '/api/enter'}
          method="post"
          noValidate
          onInput={(e) => {
            const key = (e.target as HTMLInputElement).name;
            fail('');
            if (issues[key]) errors({ ...issues, [key]: '' });
          }}
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          <input type="hidden" name="op" value={forgot ? 'reset' : view} />
          <img className="auth-mark" src="/app-192.png" alt="bitchat" width="55" height="55" />
          {register && field('name', 'Name', <UserRound size={19} />, 'name', 40)}
          {field(
            'username',
            forgot ? 'Username or email' : 'Username',
            <AtSign size={19} />,
            'username',
            forgot ? 254 : 25,
          )}
          {register && field('email', 'Email', <Mail size={19} />, 'email', 254)}
          {forgot && mail && active && (
            <button
              type="button"
              className="access-link"
              disabled={sent || loading}
              onClick={async () => {
                if (!handle.test(name)) {
                  fail('Enter your username.');
                  return;
                }
                wait(true);
                fail('');
                try {
                  await request('recovery', { op: 'send', username: name });
                  mark(true);
                } catch (e) {
                  fail(message(e));
                } finally {
                  wait(false);
                }
              }}
            >
              {sent ? 'Check your verified inbox' : 'Email a reset code'}
            </button>
          )}
          {forgot && field('code', 'Recovery code', <KeyRound size={19} />, 'one-time-code', 64)}
          <PasswordInput
            label={forgot ? 'New password' : 'Password'}
            active={active}
            create={!login}
            problem={issues.password}
          />
          {login && (
            <a
              className="access-link"
              href="/forgot-password"
              onClick={(e) => {
                if (navigate) {
                  e.preventDefault();
                  go('forgot');
                }
              }}
            >
              Forgot password?
            </a>
          )}
          {help}
          {error && (
            <p className="field-error" role="alert">
              <CircleAlert size={16} />
              {error}
            </p>
          )}
          <button type="submit" className="primary" disabled={loading} aria-busy={loading}>
            {loading ? (
              <>
                <LoaderCircle size={18} />
                Please wait
              </>
            ) : (
              title
            )}
          </button>
          <button
            type={navigationForm ? 'submit' : 'button'}
            form={navigationForm}
            formAction={navigationForm ? (login ? '/signup' : '/login') : undefined}
            className="auth-switch"
            disabled={loading}
            onClick={(e) => {
              e.preventDefault();
              go(login ? 'register' : 'login');
            }}
          >
            {login ? 'Create an account' : forgot ? 'Back to sign in' : 'Already a member? Sign in'}
          </button>
        </form>
      )}
    </Sheet>
  );
}
