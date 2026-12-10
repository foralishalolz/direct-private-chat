# Admin console (2.30)

`/admin/` is a password-protected operations console for a single site operator.
It is a static page in the export; every privileged read and write happens inside
the `admin-api` Edge Function with the service role key, so nothing private is
reachable with the browser's publishable key.

## What the operator can see

| Tab | Source | Contents |
| --- | --- | --- |
| Overview | `admin_overview()` | Accounts, messages, calls, live sessions, sign-ins today, failed logins in 24h, open appeals, unread alerts, 14-day message and sign-in charts, country mix, security feed, recent sign-ins |
| Messages | `public.messages` | Every stored message, newest first, with author, conversation, members, media kind and text; paginated by cursor |
| Calls | `public.calls` | Audio calls with caller, callee, status, answered/ended time and duration |
| Login history | `private.security_logins` | Every success, failure and blocked attempt with IP, ISP, country/region/city, device, OS, browser and session |
| Sessions | `private.user_sessions` | Signed-in devices, first seen, last heartbeat, network and an `active` flag (seen in the last 10 minutes) |
| Accounts | `admin_users()` | Search, join date, last sign-in, message/call counts, status and the suspend/restore action |
| Suspensions | `private.bans` | Every ban, reason, duration, who lifted it and how many appeals it received |
| Appeals | `private.ban_appeals` | The suspended person's own words, contact, network, device, and approve/reject with a note |
| Security | `private.security_alerts` | Suspended sign-in attempts, new appeals and other account events, unread badge and desktop notifications |
| Admin log | `private.admin_audit` | Every console action, attributed with time and IP |

The console polls the current tab every 20 seconds, shows a live/syncing dot,
pauses polling while the document is hidden, and asks for browser notification
permission only when the operator presses **Desktop alerts**.

## What the operator can do

- **Suspend** an account with a reason (minimum 3 characters) and an optional
  duration (1, 7, 30, 90 days or indefinite). Suspension writes an active row to
  `private.bans`, revokes live sessions, and sets the Supabase Auth
  `ban_duration` so the account cannot obtain a new token.
- **Restore** an account. The ban is marked lifted, an audit entry is written,
  and the Auth ban is cleared.
- **Resolve an appeal**: approve restores the account and records the note;
  reject records the decision without restoring.
- **Mark all alerts read** and open the raw account, session or login record.

Every action is written to `admin_audit` with the actor (the admin session id),
target, detail, IP and user agent.

## Sign-in and sessions

- `POST /functions/v1/admin-api` with `{ "action": "login", "password": "…" }`.
- The password is compared to the `ADMIN_PASSWORD` secret. Eight failures from
  one network block in 15 minutes trigger a temporary lockout
  (`admin_login_guard`), which is itself logged.
- A correct password returns a 64-character hex token, valid 12 hours. Only the
  SHA-256 hash is stored in `private.admin_sessions`; the raw token lives in
  `sessionStorage` under `bitchat-admin-token` and is sent as `x-admin-token`.
- The console validates the token with `status` on load, drops to the password
  screen on any `401`, and can revoke the session with **Sign out**.
- `verify_jwt` is off for the function because the console is a static export
  without a Supabase session; the function performs its own token check and
  CORS handling.

## Suspended accounts and appeals

1. A banned account that opens the app, or tries to sign in, is stopped by
   `access-log` before any chat data loads. `AuthScreen` and `app/page.tsx` ask
   `checkBan` first and render `BanGate`.
2. `BanGate` shows the reason category, the suspension date and the length, and
   offers a textarea (minimum 8 characters) plus an optional contact field.
3. The attempt is stored in `private.security_logins` with `outcome = "blocked"`
   and a `banned_login` security alert is created for the admin. The alert
   carries IP, city/country and device, so the notification answers *who, from
   where, when*.
4. `access_appeal` stores one pending appeal per ban, allows at most three per
   day per account, and returns `{"ok": true}`. The gate switches to
   **Appeal received** without a reload.
5. Approving the appeal in **Appeals** restores the account; rejecting keeps the
   ban and records the decision note.

## Data model (private schema)

`security_logins`, `user_sessions`, `ip_geo`, `bans`, `ban_appeals`,
`security_alerts`, `admin_audit`, `admin_sessions`, `admin_attempts`, and
`access_geo_cache`. RLS is enabled and all grants are revoked from `anon` and
`authenticated`; only `service_role` (the Edge Functions) can read them.
`public.access_ban_status`, `access_login_attempt`, `access_session`,
`access_appeal`, `access_geo_cache` and `access_geo_save` are the narrow
`security definer` entry points used by the public `access-log` function.
`private.guard_banned()` also blocks chat writes from a still-valid token on
messages, reactions, calls, journals, stories, shared activity, drawing,
couple 3D, arcade and listening tables.

## Setup for a new project

1. Start from the base schema (`supabase/schema.sql`) and then apply
   `supabase/migrations/20261127090000_admin_console.sql` on top of it; the
   console tables and functions are not part of the older base dump.
2. `supabase secrets set ADMIN_PASSWORD='…'` — long, unique, never committed.
3. Deploy both functions with JWT verification off:

   ```sh
   supabase functions deploy access-log --no-verify-jwt
   supabase functions deploy admin-api --no-verify-jwt
   ```

4. Add the optional TURN relay secret used by calls if this is a new project.
5. Open `https://<domain>/admin/` and sign in. The page is `noindex` and adds a
   `no-referrer` policy.

Rotating the password: set the secret again and redeploy, then revoke consoles
in the database with
`update private.admin_sessions set revoked_at = now() where revoked_at is null;`.

## Geolocation limits

The functions have no browser location permission. Coordinates come from the
request's `x-forwarded-for` / `cf-connecting-ip` header, looked up through
`ipapi.co` and cached in `private.access_geo_cache` for seven days. City-level
accuracy is typical, VPN and carrier NAT make it approximate, and private or
loopback addresses resolve to "Unknown location". The console labels the source
as an inferred network location rather than a device GPS fix.

## Verification

`tests/browser/admin.spec.ts` covers: wrong password error, successful sign-in,
overview stats, message search results, suspending an account with a reason
(the API call is asserted), approving a ban appeal, and the banned-account path
from `BanGate` through sending an appeal. The rest of the suite runs with the
`access-log` route mocked to `{ banned: false }`.

Browser tests mock the network. Confirm live behaviour — real password, real
ban, real appeal — against the deployed project before calling a release
production-tested.
