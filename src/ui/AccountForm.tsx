import { useState, type ReactNode } from 'react';
import { Sheet } from './Sheet';

export type AccountMode = 'login' | 'register';
type Credentials = {
  op: AccountMode;
  profile: { name: string; username: string; pic: string; bio: string };
  username: string;
  password: string;
};

export function AccountForm({
  mode,
  close,
  authenticate,
  navigationForm,
  initialError = '',
  bio = '',
  help,
}: {
  mode: AccountMode;
  close: () => void;
  authenticate: (data: Credentials) => Promise<void>;
  navigationForm?: string;
  initialError?: string;
  bio?: string;
  help?: ReactNode;
}) {
  const [view, show] = useState(mode),
    [loading, wait] = useState(false),
    [error, fail] = useState(initialError);
  const login = view === 'login';
  async function submit(form: HTMLFormElement) {
    if (loading) return;
    // Password managers can populate the DOM without firing React change events.
    const fields = new FormData(form);
    const password = String(fields.get('password') ?? '');
    const username = String(fields.get('username') ?? '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    if (!/^[a-z0-9_][a-z0-9_.]{2,23}$/.test(username)) {
      fail('Choose a username of 3 to 24 letters, digits, periods or underscores.');
      return;
    }
    if (view === 'register' && password.length < 10) {
      fail('Use 10 or more characters for your password.');
      return;
    }
    wait(true);
    fail('');
    try {
      await authenticate({
        op: view,
        profile: { name: String(fields.get('name') ?? '').trim(), username, pic: '', bio },
        username,
        password,
      });
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Sheet
      title={login ? 'Sign In' : 'Create Account'}
      close={close}
      className="identity-sheet"
      inlineCloseForm={navigationForm}
    >
      <form
        className="form-block"
        action="/api/enter"
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
      >
        <input type="hidden" name="op" value={view} />
        {!login ? (
          <label>
            Name
            <input required maxLength={40} placeholder="Your name" name="name" autoComplete="name" />
          </label>
        ) : (
          <img className="auth-mark" src="/app-192.png" alt="bitchat" width="54" height="54" />
        )}
        <label>
          Username
          <input
            type="text"
            required
            autoCapitalize="none"
            maxLength={25}
            name="username"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            placeholder="@username"
          />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            key={view}
            name="password"
            autoComplete={login ? 'current-password' : 'new-password'}
            placeholder={login ? 'Password' : 'At least 10 characters'}
            minLength={login ? undefined : 10}
            maxLength={128}
          />
        </label>
        {help}
        {error && (
          <p role="alert" className="helper danger">
            {error}
          </p>
        )}
        {!login && (
          <p className="helper">
            Your name and username are searchable. Staff can review chats for moderation. Access is logged.
          </p>
        )}
        <button className="primary" disabled={loading}>
          {loading ? 'Saving…' : login ? 'Sign In' : 'Create Account'}
        </button>
        <button
          type={navigationForm ? 'submit' : 'button'}
          form={navigationForm}
          name="auth"
          value={login ? 'register' : 'login'}
          className="blue auth-switch"
          disabled={loading}
          onClick={(event) => {
            event.preventDefault();
            show(login ? 'register' : 'login');
            fail('');
          }}
        >
          {login ? 'Create an account' : 'Already a member? Sign in'}
        </button>
      </form>
    </Sheet>
  );
}
