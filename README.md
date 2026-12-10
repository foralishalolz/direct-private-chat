# BitchAt 2.31

Next.js, TypeScript, Tailwind, Supabase and locally bundled Three.js. This branch connects to the existing BitchAt Supabase project using its public browser key. Private storage and database access are enforced by row-level security. No administrator key is included.

## Version 2.31 — named administrators

The console now signs administrators in as themselves instead of relying only on
a shared password. `private.admin_users` lists the BitchAt accounts allowed in;
`@soeren` is seeded as `owner`, and the **Admin log** tab shows every
administrator, their role and when they last opened the console. A signed-in
allowlisted account goes straight into `/admin/`; the local access token is
verified by `admin-api`, exchanged for the usual 12-hour console token, and never
stored. The `ADMIN_PASSWORD` break-glass path remains for recovery, and every
session and audit row now records the real actor instead of an anonymous
`admin`. See `docs/admin-console.md` for granting and revoking access.

## Version 2.30 — operations console

`/admin/` is a password-protected console for the site operator: every stored
message and audio call, login history with IP, city, device, OS and browser,
active sessions, failed login attempts, suspensions, ban appeals, a security
feed, and an audit trail of admin actions. Accounts can be suspended for a
reason and a duration; a suspended person sees a dedicated suspension screen
with an appeal form, and the admin is alerted with the network and device of
every blocked sign-in attempt.

The console is a static page; all privileged work happens in two Supabase Edge
Functions, `admin-api` and `access-log`, using the service role. Only SHA-256
hashes of 12-hour admin tokens are stored, eight wrong passwords from one
network block sign-in for 15 minutes, and the new `private` tables are closed to
`anon` and `authenticated`. Chat writes from an already-issued token for a
suspended account are rejected by a database trigger, not only by the UI.

A final `professional.css` layer tightens typography, buttons, fields and glass
rhythm across the app, and adds phone, data-saver and reduced-motion paint cuts.
See `docs/admin-console.md` for the data model, the function contract, setup and
verification boundaries.

## Version 2.29 — couple-themed 3D worlds

Three original procedural 3D multiplayer worlds are now inside **Play → 3D together**: Promise Orbits, Moonlit Garden and Starlight Rally. They were adapted from MIT-licensed open-source 3D multiplayer ideas on GitHub, not copied from a CDN or shipped as external assets. Three.js is bundled from npm into the static export; live positions use a bounded Supabase Realtime broadcast topic, while round creation, collection and scoring are server-authoritative RPCs. A WebGL-free heart-list fallback, touch controls, reduced-motion handling and partner activity pings are included. See `docs/couple-3d-games.md` for the research table, license notes, schema and verification boundaries.

## Version 2.28 — native glass, real calls and iOS text effects

This is the full UI/feature remake, not a patch. The mature call subsystem is now part of this branch: private `call:<conversation>` WebRTC signaling, buffered ICE, caller-only renegotiation, Cloudflare TURN relay, ringing/connected/missed states, high-urgency call push, missed-call push, a full-screen iOS-style call sheet, and call-history cards. The ink-only chat sketch and shared board are included. The supplied Apple Messages and call-screen references are preserved under `design/references/`.

The final `native-polish.css` layer gives every page a consistent system-font glass treatment, native emoji typography, spring press feedback, reduced-motion/transparency support, and correct keyboard-aware mobile scroll geometry. The lower-chat/scroll bug is fixed by using `--app-height` with `--app-offset`, explicit flexible scroll panes, and resetting the tucked-away tab dock when returning to the inbox.

The composer now has one canonical tool per job, plus a real iOS-style text-effects tray (Big, Small, Shake, Ripple, Bloom, Explode). Effects are a strict enum, stored in `public.messages.text_effect`, preserved by the offline outbox, and constrained in SQL. See `docs/ios-native-polish.md` for design and verification notes. The additive text-effect and 3D-game migrations are already applied to the connected project; a new installation should use `supabase/schema.sql` or run the local migrations in order. Do not replay them blindly against the existing remote database, whose migration history uses different timestamps.

The stale `public/sw.js` was removed. `public/sw-template.js` is the source of truth and `npm run build` generates the production `out/sw.js` with call and missed-call notification actions.

## Run

Node.js 22 or later:

```sh
git clone --branch bitchat-production --single-branch https://github.com/foralishalolz/direct-private-chat.git bitchat-production
cd bitchat-production
npm ci
npm run dev
```

## Check

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npx playwright test
npm start
```

## Deploy

This source tree includes the full Supabase schema, migrations, Edge Functions, Vercel configuration, and GitHub checks. Deploy from the current working branch; do not assume the dashboard production branch is the source of the latest UI. Version 2.29 is live from commit `361c267` at `https://bitchwyat.vercel.app` (Vercel production deployment `dpl_GSKbwKobVZvswo5Xg9oJu5LNYghY`, READY/PROMOTED). See `docs/couple-3d-games.md` for the verified deployment record and `docs/ios-native-polish.md` for the 2.28 baseline.

In Vercel, import `foralishalolz/direct-private-chat`, set the production branch to `bitchat-production`, and use the repository root. Framework preset: **Other**. Install: `npm ci --no-fund`. Build: `npm run build`. Output: `out`. The app uses Next.js to generate static files; Vercel serves that export directly. The committed `vercel.json` explicitly sets `framework: null` (Other), overriding the dashboard preset. Using the Next.js adapter together with an `out` output override makes it look for `out/routes-manifest.json`, which is not part of a static export. The committed settings also preserve the generated service worker and browser security headers. The Vercel connection must be authorized for the team owning the project; source files cannot grant that access.

Public connection settings are already in `lib/config.ts`; `.env.example` contains matching values for an optional `.env.local`. No administrator key belongs in the frontend. Database schema and Edge Functions in this repository are already installed on the connected project; do not rerun migrations to deploy the frontend. New database installations must use their own project URL and publishable key and configure the Edge Function secrets before accepting users.

`npm run build` also produces a portable `out/` directory. Serve that directory over HTTPS on a static host with directory-index routing. `/login/`, `/manifest.webmanifest`, `/sw.js`, and `/release.json` must be reachable. The app's Supabase authentication and private chat storage remain the same across frontend hosts. Browser sessions and offline caches belong to each origin, so a new address requires signing in again.

GitHub checks use the committed lockfile and attach the compiled website and browser test screenshots. The `Published website check` workflow runs when a release is published on the production branch, waits for Vercel to serve that version, and checks the public login, account creation, icons, and offline shell. It can also be run manually.

Use the login screen's Create account tab. Usernames use 3–24 lowercase letters, numbers or underscores; new passwords use 10–128 characters. Registration is rate limited and confirms internal username email addresses on the server. Settings accepts the configured server-side Pro PIN. Account recovery requires the project administrator because internal username addresses cannot receive email.

## Data behavior

Text remains in Supabase. IndexedDB stores up to 240 recent text messages per cached conversation, within a 40-entry/8 MB cache, for seven days. The outbox holds at most 100 messages and uses stable UUIDs to avoid duplicate sends. Logging out clears that user's local data. One-view photos, capsule payloads, and media blobs are excluded from offline snapshots. This is access-controlled messaging, not end-to-end encryption.

Media expires after 24 hours; capsule media expires 24 hours after unlock. A job every 15 minutes dispatches cleanup to an authenticated Edge Function, removes bytes through the Storage API, then nulls message media references. Failed deletions remain queued for retry. Active profile photos are retained. New one-view photos grant one claim per recipient, including group members. A sender can explicitly enable replay and saving for Pro viewers; it is off by default and the same 24-hour expiry still applies. Upgrading to Pro cannot reopen a strict one-view photo. Legacy photos keep their original claim behavior; a recipient can still take a screenshot or use another camera. Pro edited/deleted message history and unexpired deleted media remain visible to authorized Pro conversation members; delete-for-everyone does not erase that archive. Private journals never feed shared statistics. Couple prompts require both participants to enable Couple mode.

## Verification boundaries

GitHub Actions runs type checks, offline-storage/data tests, a production build, dependency checks, and desktop/mobile browser tests. Browser tests mock network responses and do not establish that every live Supabase integration works. Live end-to-end checks and the actual Vercel URL must be verified before describing a release as production-tested.

## Live release verification

The 2.4 release passed 79 live assertions on 2026-09-29, including regular-user edit/delete permissions, reaction inserts/changes/removal between mobile and desktop browsers, retained-history access rules, privacy settings, Storage uploads and offline delivery. It also passed 21 unit tests, 42 desktop/mobile browser checks, the production build, and the dependency audit with zero known vulnerabilities. Browser checks cover optimistic reactions and failed-request rollback, editing/deletion by a regular user, loading history while the realtime handshake is pending, and no message/reaction refetch while typing.

- [Live Supabase verification](https://github.com/foralishalolz/direct-private-chat/actions/runs/36514545115)
- [Build, browser and data verification](https://github.com/foralishalolz/direct-private-chat/actions/runs/36514545081)


The 2.2 live Supabase check passed 55 assertions, including two real browser sessions exchanging messages, reconnecting an offline outbox, actual Storage uploads, one-view consumption, server-enforced capsules, Pro authorization, and privacy boundaries. The test run also covered individual group instant views, replay consent, read-through boundaries, group invite revocation, ownership transfer, and per-user chat clearing. Test accounts and uploaded test media are removed after verification; existing chats are retained. The live workflow is manual because it creates disposable accounts in the connected project. Its QA_CLEANUP output identifies the exact test accounts and objects for an administrator to remove; normal CI uses isolated mocked data.

The 2.2 CI run also passed 19 unit tests, 32 desktop/mobile browser checks, the production build, and the dependency audit (zero known vulnerabilities).

## Version 2.8

Next.js is pinned to 16.4.6, including the cross-client response injection and cache-disclosure security fixes for 16.3.8. The lockfile is regenerated and production dependencies are checked by CI. The application exports static files and does not expose an ImageResponse endpoint. Seventeen live, rolled-back SQL checks verify shared treat polls, idempotent creation, authenticated choices, expiry, and outsider rejection; see `supabase/tests/couple_moments.sql`.

The interface uses a system-font glass design with rounded panels, a floating mobile navigation dock, safe-area-aware chat controls, keyboard-aware viewport sizing, and swipe-down bottom sheets. Sheets isolate and trap focus inside the active dialog. Animations are short and limited to opacity/transform; reduced-motion and reduced-transparency preferences are respected. Data saver disables expensive backdrop effects, reduces image resolution and compression size, and limits offscreen media loading. Emoji rendering follows the device's native font.

Kiss/hug requests include a reply action that preserves the text draft. Muahh, ILY, and food gifts remain readable, exportable messages. Both people must enable couple mode to open Us. Sweet match uses the existing authenticated poll/vote functions for shared treat choices; matching choices award bounded, account-scoped local cosmetic stamps. No camera/microphone privacy override or explicit sexual content is included.

Slow sends remain visible immediately in the existing bounded IndexedDB outbox. New drafts drain immediately after an in-flight send finishes, with stable UUID retries and account-level ordering. Inbox previews update locally instead of waiting for a full HTTP snapshot; delayed responses retain newer previews, read markers, and archive choices. Realtime HTTP reconciliation and local cache writes are coalesced. Older iOS browsers without AbortSignal.any keep request cancellation and deadlines. Rapid sticker saves use a transaction-scoped monotonic timestamp so FIFO eviction remains deterministic even within one millisecond.

The inbox bell opens notification settings directly. Permission is requested only by tapping Message alerts; the existing Supabase Web Push queue and service worker handle background delivery. The browser checks cover opt-in, failure rollback, slow sends, modal gestures, reduced motion, data saver, couple matching, and permission boundaries. Physical-device notification delivery still requires supported OS/browser settings; mobile browser simulation does not verify the phone's notification center.

## Version 2.12

Calling, pinned messages, saved messages and a faster native shell.

**Calls.** One-to-one audio calls over WebRTC. The media path is peer to peer (DTLS-SRTP) and nothing is recorded or stored. Signaling never goes client to client: `call_signal()` relays each offer/answer/ICE frame into the private `call:<conversation>` broadcast topic, and only a member of that conversation can read it. Call state itself lives in `public.calls` (ringing → active → ended/declined/missed/failed) with `start_call`, `answer_call`, `end_call` and `call_history`. A ringing call moves 90 seconds of silence to *missed*; a second call in the same chat is refused while one is ringing or active. Candidates that arrive before the callee answers are buffered and replayed, and a duplicate `ready` cannot produce a second offer.

**Reaching a locked phone.** Ringing calls reuse the existing push queue with a `kind` column, separate call subscriptions per endpoint, a high-urgency 45-second payload and `Answer`/`Decline` actions. The service worker posts `bitchat-open-call`; a cold launch opens `/?call=…&chat=…&account=…&accept=1|decline=1`. The call payload carries ids only — no names, text or media.

**Relay.** The `turn-credentials` Supabase Edge Function authenticates a current call participant, applies a per-user issuance limit, and requests short-lived credentials from Cloudflare using server-only `CLOUDFLARE_TURN_TOKEN_ID` and `CLOUDFLARE_TURN_API_TOKEN` secrets. Public STUN is also included. If issuance fails, the call visibly warns and attempts a direct connection. Profile → *Call relay* is an optional per-device override; its credentials stay on that device. Never place long-lived relay tokens in `NEXT_PUBLIC_*` variables.

**Pins and saved messages.** Any message can be pinned (25 per conversation) with a pinned bar, paging and jump-to-message. *Save* keeps a message in `Saved` on this device only (IndexedDB, 300 newest, searchable, removable) — no new table, no upload.

**Fixes and feel.** The emoji/tool tray now closes on every dismissal path (outside tap, Escape, send, switching tools, reply bar, focusing the field) instead of only via its own toggle. `formatDuration(NaN)` no longer renders `NaN:NaN`. Motion uses spring curves with edge-swipe back, pull-to-refresh, rail tuck-away on phones, and haptics on send, save and call actions.

**Verification.** `npm run typecheck`, `npm test` (50 tests), `npm run build`, and the migration applied to the connected project. Relayed calls between two real phones on mobile data are **not** covered by CI and still need a manual check with a configured relay.

## Version 2.10

The app was audited end to end and polished for a native feel without touching the button-critical design: aurora depth on the shell, inbox, auth card, thread header, composer surface, bubbles, modals and the empty state, a subtler selected-chat accent edge, and a rounded unread pill. Everything that drives buttons — the search bar, rail, composer (send/voice), filters, dropdowns, empty CTA — is unchanged from the verified 2.9 design. The PWA launch identity follows the new theme color. An end-to-end bug audit of auth, messages, inbox, realtime, outbox and offline storage confirmed the interactive paths; no logic was changed. No push/realtime behavior is altered.

## Version 2.9

The cleaned-up release builds on the 2.8 line without changing the database schema, Edge Functions, Web Push backend, or the Vercel static-export deployment model.

- Next.js bumped from 16.3.8 to 16.4.6 (critical advisory GHSA-rhh4-g77r-r9qj and related fixes); CI audit gate now passes with zero known vulnerabilities. Lockfile regenerated.
- New native-feel affordances: a Profile → Install app option (browser install when available and iPhone share-sheet guidance) and a live app-icon unread badge that mirrors the inbox unread count and clears when the tab is visible or the count is zero. Both are guarded no-ops where the platform does not support them.
- The direct-private-chat Vercel project now carries explicit NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (plain, browser-safe) matching the committed config fallback; the empty URL variable was replaced rather than left dangling.
- CI now runs the full BitchAt verification suite on this release branch as well.
- Behavior, privacy boundaries, push delivery, realtime/outbox semantics and data retention of 2.8 are unchanged; the only intentional code changes are the two additive surfaces above.

## Version 2.7

The Affection tray sends kisses, hugs, love, and I-miss-you messages without discarding a typed draft or reply. Each is a normal readable message, so realtime delivery, offline retries, search, export, reactions, editing, and deletion use the existing chat paths. The thread also has an I miss you shortcut. Both participants must enable Couple mode for the romantic bubble styling and Pick our date game. Effects are brief and respect reduced-motion preferences.

Swipe a message right to reply. Horizontal movement uses animation-frame DOM updates without rerendering the message list; vertical gestures retain native scrolling. Short, cancelled, and vertical gestures cannot select a reply, and controls inside a message keep their normal behavior. Reply remains available in the message menu. The composer focuses on the reply gesture and preserves its draft.

Strict instant photos close and clear their canvas pixels on a subsequent screen touch, a delivered keyboard event, focus loss, backgrounding, printing, or close. Late image decoding cannot restore wiped pixels. Browser pages cannot reliably observe phone power/volume buttons or prevent operating-system screenshots; these dismissal measures are not screenshot protection. Pro replay and saving still require the sender's explicit choice.

Notifications now use real Web Push, including when no app tab is open on a supported device. Enable Message alerts in Profile → Notifications; iPhone requires a supported Home Screen installation. Permission is requested only after a tap. Registration is scoped to the signed-in account, and disabling alerts or signing out unsubscribes the device and clears its local notification owner. The service worker shows only a generic New message alert and validates the intended account before opening a conversation.

The live `20260930082838_private_web_push_delivery` migration and `push-notifications` Edge Function implement a private, coalescing delivery queue with recipient membership, blocking, archive, clearing, read-marker, and expiry checks. VAPID keys and the worker secret stay in Supabase Vault. Queue errors do not interrupt message inserts. Deliveries use bounded leases, retries, timeouts, and invalid-endpoint removal; a one-minute cron recovers queued work. Physical-device delivery depends on browser support, notification permission, and the device's operating-system settings. The service worker caches app assets only and retains one previous shell's immutable chunks so an update does not force a reload or discard an open draft.

## Version 2.6

Inbox rows reveal Archive and Delete when swiped left. Right-click or focus a row and press Left Arrow for the same actions; Escape or Right Arrow closes them. Vertical movement keeps native list scrolling and cannot delete a chat. Only one row is revealed at a time. Deletion still requires confirmation and clears only the caller's history. The Archived tab exposes saved conversations; swiping one reveals Unarchive. Archive state is stored per authenticated account, stays archived when new messages arrive, and synchronizes across devices. Archiving preserves all text, queued sends, and the other participants' inboxes. Failed archive requests leave the row intact. Existing media retention and privacy rules are unchanged.

Sticker previews and received stickers now have a visible Save action. Saved collections remain private to the account on that browser. One-view canvas pixels are cleared synchronously on focus loss, page hiding, and close; delayed decoding cannot redraw a dismissed photo. Print layouts omit the viewer. These measures do not block operating-system screenshots or recipient-controlled capture. Camera and microphone use always require a visible, intentional action. Pro cannot override privacy, blocking, or strict one-view permissions.

## Version 2.5

The composer owns its draft and emoji state separately from the chat screen. Keystrokes no longer rerender the thread, textarea sizing is batched with animation frames, and a delayed send cannot clear newer draft text. IME composition is preserved; desktop Enter sends, Shift+Enter inserts a line, and touch keyboards retain multiline input. The voice note icon is smaller while retaining a 44-pixel touch target. Emoji controls work on mobile.

New group and Join group are visible in the inbox. Each chat has a Delete chat action with confirmation; Delete chat and Leave group also appear directly in the thread menu. Deletion clears only the caller's messages and queued sends. Group exit remains enforced by the database.

Stickers can be created, saved, reused, and removed locally, including received stickers that are still available on the server. Photo stickers are cropped to a 512 × 512 square. IndexedDB keeps separate collections per account, with content deduplication, 60 stickers/16 MB per account, 512 KB per sticker, and a 32 MB device budget. Collections survive logout; private text caches are still cleared. They are device-local and clearing browser storage removes them.

Instant cameras offer hardware torch when supported and screen flash otherwise. Leaving the app stops the camera; returning requires a Resume camera tap. Streams are stopped on close and camera switches. Strict instant viewers render bytes to canvas with no image URL or link in the DOM, clear their pixels on close, and close on backgrounding. Ordinary photos remain inline. No browser can guarantee prevention of OS screenshots, external recording, or capture by a recipient who controls their device. Strict instants remain one-view for Pro; replay/save requires the sender's explicit choice.

Version 2.5 introduced opt-in, generic alerts while an app tab remained running. Version 2.7 replaces the background-tab delivery path with the Web Push backend described above; visible in-app alerts continue to use Realtime.

The connected project's Pro password was rotated on 2026-09-30. Its plaintext is never included in application source, database migrations, or client bundles. New database installs seed an unusable random password until an administrator configures their own hash. Live Pro QA requires the private `BITCHAT_QA_PRO_CODE` environment variable (or GitHub Actions secret); it fails before creating test accounts if the variable is missing. Existing Pro accounts remain Pro. Pro access does not override other people's blocking/privacy settings, strict one-view consent, or camera/microphone permissions.

## Version 2.4

Every conversation member can edit and delete their own sent messages. Database policies enforce authorship and membership for both regular and Pro accounts; editing another person's message is never allowed. Edited/deleted history remains restricted to Pro members of that conversation, and strict one-view photos are excluded from archives.

Each delivered message has a reaction icon with 24 emoji choices. Reactions appear optimistically, can be changed or removed, and roll back if the server rejects the action. Each person has one reaction per message. An authenticated, idempotent database function derives the reacting user from their session and uses narrow column permissions. Realtime inserts/updates are filtered to the conversation; deletes affect only known messages. Pagination fetches reactions only for newly loaded messages, and a successful local reaction reconciles only its message. Reconnects refresh the loaded window.

Opening a chat starts its HTTP snapshot after local hydration without waiting for the realtime handshake. Subscription catch-up still reconciles changes that arrive during loading. The message list is memoized separately from the composer, so typing does not rerender history or refetch messages/reactions. Private media still loads only near the viewport; existing offline and 24-hour media retention limits are unchanged.

## Version 2.3

Profile → Privacy controls online status, last-active time, typing, and read receipts separately. Preferences are enforced by Supabase for every viewer, including Pro members. Hidden receipts are removed from public conversation/member records; a private read marker keeps the owner's unread count accurate. Reenabling receipts shares the saved read position. Turning off both activity settings deletes the stored activity state. Activity heartbeats run only in visible tabs; tab sessions expire after 75 seconds and status refreshes at most every 30 seconds. Last-active time is approximate after a browser closes without delivering its final request.

Each privacy switch is saved separately under a database lock. Monotonic revisions prevent delayed HTTP responses or realtime events from restoring older settings, including changes made on another device.

Typing broadcasts are emitted by an authenticated database function, with the sender derived from the session and a per-conversation throttle. Client broadcasts cannot impersonate a sender. Typing expires after a few seconds and clears when a message arrives. Reconnecting and changing privacy settings cannot reorder a tab's activity updates. Pro members can edit or delete their own messages through the message menu or long press; recipients receive silent realtime updates. All action icons use the same rounded Lucide styling and accessible names.

## Version 2.2

Group owners and Pro members can rename a group, create a seven-day invite code, or revoke it. Members can leave; ownership passes to a remaining member. Groups accept up to 32 members through invitations. Delete chat clears only the caller’s history and hides the conversation until a new message arrives; it never erases another member’s copy. Read receipts advance only through a displayed message. Pro history begins when the corresponding migration is installed; earlier versions cannot be reconstructed. Media downloads are available only while the server still retains the bytes.

For the existing connected database, the 20260928 migrations are already applied. For a new Supabase project, use the complete schema and deploy the included Edge Functions. No secret key belongs in Vercel’s public environment variables.

## Security review

The new public tables have RLS enabled. Private payload/history tables intentionally have no client policies or table grants. The authenticated SECURITY DEFINER RPCs use an empty search path and check the caller's conversation membership and, where required, ownership or Pro status. The database linter flags those RPCs for review; their elevated execution is intentional. See [function review guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

The connected project's leaked-password protection setting is currently disabled. Review [Supabase password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) before a wider public launch. This setting is separate from the app's minimum password length and registration rate limit.

### 2.13: shared activities and audio calls

The emoji drawer includes skin-tone variants and flags. A partner opening the games, makeout or drawing panel signals the other online session, which opens the matching panel. Delivery uses Supabase Realtime with an eight-second polling fallback; it requires both users to be signed in, and is not a background push notification. The drawing board allows either participant to draw, erase, undo and clear. Stroke-level server patches preserve concurrent edits to different strokes; conflicting edits to the same stroke are last-write-wins. Older clients still use whole-board saves, so both participants should refresh after an update.

Calls use browser WebRTC with audio only. A TURN relay remains optional but is strongly recommended for restrictive networks; the built-in Cloudflare relay is used automatically unless Profile → Call relay has an override. Connection speed, audio quality and the ability to select a speaker depend on the network, browser, hardware and relay. No two-device call or drawing session is covered by the automated tests; verify on your own phones before relying on them.

### 2.15: Feels and more shared games

Feels messages can be edited before sending. The play screen includes memory, future, guess, emoji and after-dark prompt rounds using the same shared-answer game flow. After-dark prompts are intended for consenting adults; either person can end a round. Makeout taps are sent in serial batches instead of dropping taps above the RPC batch limit. As before, activity popups require an online session, and audio calls still depend on browser support and network conditions; configure a TURN relay for better connectivity on restrictive networks.

### 2.16: A shared little world

The Play sheet includes a shared pet for direct chats: either member can adopt, feed, play with, cuddle, or rename it. Opening the pet also opens it for the other person when they are online; the pet and counters are stored per conversation. The shared names list can hold baby-name ideas, pet names, or other future ideas; either member may add or remove names. Both features use member-only database policies and fall back to periodic refresh if realtime updates are missed. They do not represent actual pregnancies or medical advice.

The mobile shell now uses the visible viewport without desktop padding, with a simpler inbox and a more compact audio-only call screen. Calls still require a configured TURN service for the best chance of connecting on restrictive networks; the current release uses a server-issued Cloudflare relay.

### 2.17: Live play and listening

Couple-specific pet, future-name, makeout and Us surfaces require both partners to enable couple mode. Existing chat history is not deleted; preset relationship-message suggestions are no longer presented. Regular calls, drawing and play remain available in direct chats.

Live games include Four in a Row, a cooperative Garden and Tap Race. They use server-validated turns, and the race starts when both players are ready; its winner is the first tap received by the server, so network latency matters. Starting a game opens it for the other online participant. Shared drawing refreshes more frequently if realtime is interrupted. Instant photos can be decorated with an emoji and your own caption before sending.

Listen together works with audio files or voice notes already sent in the direct chat (within the existing 24-hour media lifetime), not Spotify or other streaming catalogues. Both people must tap Join; either can play or pause for both. Playback is approximate and depends on network latency, device clocks, format support and browser autoplay restrictions. Minimise an audio call to use the listening or game sheet during the call; headphones can reduce echo. A TURN service is still recommended for calls behind restrictive networks.

## 2.18 notes

- Signed-in users can post text and photo stories visible to other signed-in users for 24 hours, except across blocks. Stories are not end-to-end encrypted. Authors can delete their own; signed photo URLs last up to a minute and the existing cleanup worker removes expired or deleted media. This first version does not support video, replies or story audience settings.
- The private journal is reachable from profile and the chat menu; it supports editing, deletion, mood selection and searching loaded entries. It is not shared with the chat. Load older entries to include them in the local search.
- The couple-only pet has shared, non-decaying level progress and a sparkle-catching mini-game. The pet artwork uses a layered, animated 3D-style scene, not a real 3D model. Starlines is a new two-person, turn-based game.
- Listening uses audio uploaded in the chat, not Spotify or YouTube. Both people must join and playback can drift with latency or device clock skew. Catalog integrations and native streaming synchronization are not implemented.
- Audio-call notification actions wait for the matching ring, candidates are replayed on retry, and stalled connections time out. Web audio routing is browser/OS controlled. TURN remains optional and must be configured separately. Real two-device tests are still needed.

## 2.19 notes

The messages-first home has a single story strip and a cleaner glass layout. In a mutually enabled couple chat, Reels opens a shared link collection. Either Pro member can add HTTPS links, and both members can browse or remove them. Each viewer controls their own playback; viewing is not synchronized. Open an embed intentionally, scroll the site where supported, and use the side arrows or swipe the side controls to change links. Sites may refuse embedding, sign-in or playback; use the external-link button when that happens. Third-party websites can see your IP when you load them. Only open links you trust, and don't paste private tokens or credentials. Embedded pages are sandboxed; no proxy bypasses the site's restrictions.

## 2.20 notes

People discovery no longer suggests profiles; search requires at least three characters. Chat attachments include a dedicated video picker (MP4, WebM and MOV, subject to browser codec support; 25 MB limit), and normal chat photos and videos can be opened in a full-screen viewer. Paste a public HTTPS Instagram reel, video or site link into chat; Pro members of a mutually enabled couple can add it to their shared sites from the message, or paste it directly into Reels. Partners browse independently. Embeds prevent pop-up windows and modal dialogs, but cannot remove ads inside third-party pages or guarantee sites will embed or function in the sandbox. Use the open-original button if a provider blocks embedding. A pasted link is shared as a link, not a downloaded copy, and the source controls its visibility and availability.

## 2.21 notes

The inbox has a more restrained iOS-inspired layout, and installation guidance opens only when requested in Profile. The attachment menu has a Link action that inserts a validated HTTPS link into the draft before sending. Draw together uses a full-screen shared canvas; completed and in-progress strokes are periodically saved, and either member can erase or undo. An offline or interrupted save may need retrying. In a direct chat, Music can upload audio, start a shared session, and let each person join; play/pause state is shared with periodic resynchronization. Browser autoplay, network conditions and device clock differences can affect playback, and audio stops locally when the panel closes. Chat audio is limited to 25 MB and 24 hours. Spotify and YouTube links can be shared, but their playback is not synchronized; provider embeds may restrict playback or display ads.

## 2.22 notes

The mobile login and messages home have been refreshed with a cleaner social-app layout, consistent touch targets and aligned controls. Existing account and inbox behavior is unchanged.

## 2.23 notes

Audio calls obtain short-lived Cloudflare TURN credentials through the authenticated, rate-limited `turn-credentials` Edge Function; a custom relay remains an optional device override. Signaling attempts an ICE restart after network changes, and the call can be minimized while navigating. The in-call listening drawer uses the existing shared uploaded-audio timeline (including play, pause and seek) and local voice/music volume controls. Synchronization is approximate, not beat-exact; direct stream URLs and transmission of mixed music over WebRTC are not implemented. Browser/OS audio routing and volume control support vary. The Cloudflare service and real two-phone calls still require live verification; local WebRTC tests do not establish mobile-carrier TURN reliability.

## Messaging design

The iOS-inspired home, chat, archive and motion decisions are documented in [docs/ios-messaging-redesign.md](docs/ios-messaging-redesign.md).

## Calling diagnostics

Audio calls wait for their private signaling subscription before negotiating. The authenticated `/api/turn-credentials/` endpoint is a same-origin Vercel rewrite to the Supabase Edge Function (the static local server proxies it too). Both GET with a `callId` query and POST with `{"callId":"…"}` require a signed-in participant in a current call. The server issues rate-limited Cloudflare TURN credentials; long-lived TURN keys and tokens remain only in Supabase secrets. Google STUN is retained even when TURN is present. A valid, explicitly saved custom TURN server overrides automatic TURN on that device.

The call pill reports relay fetching, signaling/connection and the selected path where browser statistics expose it. Reconnection renegotiates ICE with the caller as offerer. If a crashed tab leaves a call marked active, the explicit **End previous call** action can end it for both participants before redialing. Closing a page stops local tracks immediately and sends a best-effort end request; browser or network failure may still interrupt that request.

Uploaded music is played separately on each device, with synchronized play/pause/seek over shared state, independent local volume and voice ducking. It is not mixed into a WebRTC track, and timing is approximate. Notification acceptance opens the ringing screen; tap Accept there to grant microphone access in a page gesture. iOS autoplay and output selection vary by browser; users may need to tap to enable audio or use device controls. A successful local browser WebRTC test does not establish mobile-carrier TURN reachability; validate relay issuance and two physical devices on Wi-Fi and cellular before relying on calls.
