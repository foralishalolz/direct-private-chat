# Deploying bitchat 2.64.0

Apply `supabase/migrations/20270102000100_keep_highlights.sql` as the owner of bkcho before publishing. It protects highlighted photos from the minute job and retains the installed expiry rules for other uploads. Existing memberships power COM. No account or routing change is required.

## Signed-in screens in 2.64.0

This update uses the existing schema. To check it locally, use a disposable database on 127.0.0.1, Chromium, a production build on localhost port 3000 and FFmpeg with libvpx. Run `npm run test:inside` to exercise pairing, clip access, profile export, tab restoration and a long call log. FFmpeg produces a short silent video for the test. The application itself does not need FFmpeg. Run `node tests/instants-and-drafts.mjs` on that disposable deployment for live draft acknowledgement, expanded preview, private restore and camera checks.

The release runs at the repository root on Node 22.13+ or 24.x. Use the Next.js framework preset with no static output override. Production functions run in Tokyo near the database. Keep Vercel preview deployments isolated from the production database.

Before deploying 2.62.0 apply `supabase/migrations/20261228220000_account_recovery.sql` to the existing private schema. Use `npm run test:auth` against a production build with a disposable local database and no email credentials. Existing accounts opt in under Password and security → Account recovery. A changed password invalidates previous recovery codes. Generate another in account recovery. A reset issues a new single-use code.

Email is optional and private. A saved address can identify an account together with its backup code. To enable email delivery, configure `RESEND_API_KEY` and `RECOVERY_FROM` for a verified sender in the production environment and redeploy. Users must verify the saved address in Account recovery before an email can reset a password. Codes sent by email expire after 15 minutes. Never log verification or backup codes. The email buttons stay hidden without a sender.

Keep APP_ORIGIN set to https://bitchwyat.xyz and ADMIN_ORIGIN to https://bitchwyat.vercel.app. Verify the admin URL and both host redirects after each release.

Build 2.50 copies ONNX Runtime Web from the locked npm dependency. The build downloads the U2Netp model from the rembg release on GitHub and verifies its SHA-256 before serving it at /cutout-v1/u2netp.onnx. An offline build can use a matching file already at that path. Serve the versioned assets on the same origin, with .mjs as JavaScript and .wasm as application/wasm. npm run test:cutouts covers local editing and transparent saves against a disposable database. No external service receives the uploaded photo for background removal.

For 2.50, deploy the versioned WebP atlases in public/expressions with the app. No schema change is required. Use npm run test:expressions with a disposable local database and the production build at localhost port 3000 to check direct and group emoji, reactions, motion and search.

## Database and credentials

Group video uploads are marked with a group-scoped MIME tag and linked to a validated post in existing private tables. No schema change is required. Group file reads verify current membership, sender visibility and the committed post.


Version 2.44 uses the existing 2.42 schema. New and currently accessed profile pictures use the internal avatar media tag. The response strips that tag when serving the image. The storage cleanup job can continue to expire untagged images. Account settings hold sticker pack names and item references. Temporary foreground state uses self-addressed signaling records with the existing expiry. Live Mode consent lives in conversation data. Keys and unsent drafts stay out of persistent storage.

Run npm run test:continuity on a disposable local database to verify photo retention, search privacy, two-account Live Mode, burst delivery with a dropped response and pack sharing.

For 2.40, keep previous schema migrations and apply the group and explicit friendship migrations in order. The installer also creates the app status row on a fresh database. The group tables belong in the private bkcho schema with row level security and no direct client grants. The friendship migration disables automatic conversion of mutual conversations into friendships. It preserves existing relationships. The legacy follow table remains for backwards compatibility and account cleanup.

Use npm run test:follows on a disposable local database for explicit request handling, Live Mode, camera behaviour, group permissions and long-room startup. Keep the session-mode listener enabled for transient draft frames. Each app worker shares one listener. Projected message delivery depends on the network between clients, server and database.

For 2.39 apply supabase/migrations/20261215052000_profile_banners.sql as the bkcho owner after the earlier migrations and before switching traffic. It creates private banner storage and extends the scheduled expiry function. Include banner_media in backups. Keep the portrait assets build step and the same-origin WebAssembly permission for optional local portrait blur. Run npm run test:creative only on disposable loopback data.

For the 2.38 update, apply supabase/migrations/20261215045000_stickers.sql once as the bkcho owner before switching traffic. It adds a private sticker table. Back up this table with the rest of the app. Run npm run test:stickers against a disposable loopback database only.


Copy .env.example to .env for local use. Set DATABASE_URL to a TLS protected PostgreSQL connection for the owner of the bkcho tables. Use a direct connection or a session pool on port 5432 because live updates use LISTEN. On Vercel the application routes normal queries on a Supabase pooler hostname to port 6543, preserving the session endpoint for a single listener per active worker. Other database hosts retain their configured port. Set BITCHAT_SCHEMA=bkcho. The installer refuses partial schemas and transaction pooling. The runtime always uses bkcho. No browser database key is needed.

Before updating an existing 2.35 server, apply supabase/migrations/20261214221500_follow_requests.sql once as the bkcho owner. It adds a private follows table and index. Existing friendship and chat data stay in place. Run npm ci and npm run db:install on a new database. The installer applies the SQL under supabase/migrations, checks the tables and ensures access controls and indexes are in place. Use the SQL installer as the migration source of truth. Do not reset an existing Supabase project. The restore migration runs once when the previous app schemas are present. It preserves original IDs, enforces membership, blocks and clearing cutoffs, and excludes instant messages. Set LEGACY_SUPABASE_URL and LEGACY_SUPABASE_KEY to the matching project URL and publishable API key on the server. Supabase verifies the original credentials. The app checks the returned subject against the imported ID. Never supply a service-role key. Older group history is read-only. Test the migration on a fresh local instance with tests/history.mjs using the loopback mock service specified in that test.

Set APP_ORIGIN to the full HTTPS site origin without a trailing slash. ADMIN_ORIGIN can be the same origin for /admin or a dedicated hostname serving this project. Set a strong unique ADMIN_PASSWORD only on the server. Without it the staff console is unavailable. Keep staff credentials, database URLs, push signing keys and relay secrets outside source control.

## Imported logins and delivery checks

On an HTTP 402 from the legacy Auth gateway, the app can verify a linked, confirmed password account in PostgreSQL. The server role needs access to the existing Auth subject and factor records and the installed pgcrypto extension. The health endpoint checks these permissions without reading any users. The fallback issues only an app session. It never creates Supabase tokens or restores media. Resolve the provider restriction separately for those services. Keep TLS enabled and avoid logging query parameters. Existing rate limits apply.

Run `node tests/imported-signin.mjs` on a disposable local database with the server and test configured for `LEGACY_SUPABASE_URL=http://127.0.0.1:3812` and a dummy key. Run `node tests/long-chat.mjs` to exercise 4,000 previous messages, retries and receipt privacy.

## Optional services

For a new origin generate keys once with node scripts/setup-push.mjs followed by the HTTPS origin as an argument. Set VAPID_SUBJECT, VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY together. Reuse the existing pair on upgrades. Push requires browser permission and platform support. Check pushConfigured at /api/health and use Send Test Notification on the target device. Test direct messages, group messages, calls and missed calls with the receiving app closed. On iPhone, launch from the Home Screen. In-app audio uses local assets. Background audio follows browser and OS settings. STUN_URL is optional. For restrictive networks, set TURN_URLS and TURN_SECRET for a coturn REST relay. Public Instagram embeds depend on provider availability and privacy settings.

## Verification and rollback

Run npm test, npm run typecheck, npm run lint and npm run build. Start the local production server with npm start. Use a disposable local database for npm run test:api, npm run test:browser, npm run test:crystal, npm run test:follows, npm run test:preferences and npm run test:voice. Install Chromium with npx playwright install chromium or set CHROMIUM_PATH. Browser tests include simulated push delivery. Call signaling tests do not measure audio quality. Check microphone and push delivery on physical devices before relying on them.

After deploying, check /api/health, /release, /admin and the main app on the production domain. Confirm the stylesheet is served as CSS and verify session persistence after reloading. For rollback, restore the prior Vercel production deployment and its original framework settings. Preserve both database schemas. The preceding Git commit retains the old application.

## Scheduling and retention

Enable pg_cron and pg_net before installing the live_tools migration. The bkcho-minute job runs every minute and calls the production /api/tick endpoint only when plans are due. Each database has its own generated signing token in bkcho.job_key. Change the production URL in that job for other sites. Keep this token in the private schema. On a development database with neither extension, run npm run test:tools to exercise the worker directly. Use disposable local data for the test suite. The test:history fixture uses a loopback Supabase Auth stub and requires LEGACY_SUPABASE_URL=http://127.0.0.1:3812 and a placeholder LEGACY_SUPABASE_KEY on the local Next.js server.

The app checks media age on read. Cleanup removes expired media bytes, resets expiring uploaded avatars, and removes posts linked to expired images. It does not delete external storage or backups. Blocking cancels outstanding pair deliveries. Use the staff console to monitor reports and revoke sessions.


## Call and camera verification

Run npm run test:voice, npm run test:follows and npm run test:creative against a disposable database and a local server. The voice suite uses WebRTC, simulated camera and microphone inputs, a simulated speech recognizer and a local screen fixture. Before a store release, test two physical devices over different networks with TURN configured, microphone denial, system audio routing, reconnection during a call, front and rear camera ordering, flash and backgrounding. Speech availability, language accuracy and audio routing depend on the browser and device.
