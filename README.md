# bitchat 2.62.0 · BkCho

A mobile-first Next.js, React and PostgreSQL messaging app. See [deployment and testing](DEPLOYMENT.md). Supabase account owners sign in using their original credentials. Matching handles stay separate and newer duplicates gain a .new suffix. Direct conversations show recent messages in the inbox. Scroll up for earlier messages or search by name and message. Use search to find older conversations.

## What’s new

- Direct /login, /signup and /forgot-password pages, an interactive welcome gallery, dark and pearl themes, and one-time recovery codes. Set up or rotate a code under Settings → Password and security → Account recovery.

- Sign In and Create Account now work while the rest of the app is loading. The welcome page loads separately from the chat interface.

- Sign-in accepts password-manager autofill and distinguishes temporary service failures from incorrect credentials. Long chats skip unchanged history on sync, and Retry now can interrupt a stalled text request.

- Plain is the default chat theme, with matching solid light and dark surfaces across the welcome screen, sign-in and desktop welcome. Earlier Classic theme settings automatically use Plain. Other selected themes are preserved.
- Default avatars vary within a coordinated violet and plum palette.
- Find 32 new illustrated couple expressions in Faces, Love and search, with shared sticker placement and no automatic motion.

- In Instants, tap the sun for screen light. Choose White or Warm and Fill or Max. Max uses a smaller preview and a full screen of light as you take the shot. Set your device brightness manually for more light.
- Hold an emoji or sticker in React or the chat keyboard, drag directly into the chat and release. Hold a placed sticker to move it, pinch to resize or drag it to the temporary trash target. Several independent placements can share a message. Everyone in the chat sees them without a name label. Group placements use the built-in library.
- Pinned conversations show unread incoming previews only. Default avatars have a consistent colour for each account.

- Slide between destinations on the navigation bar or rail. Tap the active tab to return to the top.
- Profile has a single Settings button, a friends list, and tabs for Moments, Highlights and Saved. Choose Edit Profile for music and banners. Use the star on a Moment to keep it in Highlights.
- Open Settings → Privacy for read receipts, typing status and visibility controls. In-app sounds, banners and previews are under Notifications.
- The Plain chat theme uses the same solid background as the app with violet bubbles and swipe-for-time. Previews use the same wallpaper. Selected photos and shared themes stay intact.

- Choose Friends in a call to message a contact or start a second line. Two lines are separate connections to you. Calls and search inside Phone use friends and existing conversations, excluding blocked and spam contacts.
- Tap Video on a connected one-to-one call and wait for the other person to join with their camera. Stop video leaves the voice connection open. Speaker uses audio output selection where supported. Otherwise select the output on the device.
- Both people must opt in to live captions. Each device transcribes its own microphone using the browser’s speech service, which may process audio online. Choose Type only for manual captions. Captions are sent through the call’s data channel and never stored by BitChat. Muting pauses capture. Closing the panel, minimizing, holding or sharing ends the caption session.
- Open Instants inside a chat. Duo takes two shots in sequence, switching cameras on supported phones. Auto takes the second shot after the next lens is ready. Manual lets you time each shot. Use Swap to change the main photo and Move to reposition the inset. While viewing an Instant, tap Reply with selfie to review and send a separate view-once reaction. The two-minute clock never sends anything. Review and send the combined image as one view-once Instant. Photo and Video also support review and retake. The separate Duo camera in Moments creates a regular photo post with an explicit audience and Share action.
- Pinned previews, refreshed symbols and a Heartbeat screen effect. Hold Send and choose Send with effect to preview it.

- Violet light and dark themes, a new desktop welcome screen and more compact controls across phones and tablets.
- Visible Live Mode chats temporarily listen for encrypted drafts over short HTTPS requests if the event stream drops or the handshake stalls. Your own unsent text can survive a refresh in the current tab. Restored text stays private until you tap Share, send it, or clear it and type a new message. Incoming previews and temporary keys stay in memory. Sharing still requires both participants to opt in. Test against a disposable local database with `npm run test:live-backup` and `npm run test:live-recovery`.
- Temporary send failures retry quietly. Queued messages show a retry action in the conversation.

- Select a sticker or emoji image, tap Remove background and refine the result with Erase or Restore. Compare with the original using the eye button. Use cutout prepares a transparent PNG and Save uploads the selected version. For animated files and videos, a cutout uses one frame. Multiple photos and ZIP imports offer optional automatic cutouts of still images. Files with no detectable subject are skipped in this mode.

- Open Emoji in a direct or group chat to browse the full set of faces, hand gestures and hearts. Search by expression or mood. Send a single face or use it as a reaction. The original 48 expressions, 225 combinations of Davis Uche’s Fun Emoji, 40 couples and 40 charms use stable joined pairs. Other apps can show the two component emoji. The glossy and pastel faces are shared across platforms. See [artwork notes](scripts/emoji-artwork.md) and [credits](public/expressions/credits.txt).

- The full composer, quick replies and group messages save unsent text in tab-scoped session storage per account and conversation. Private chat, Vanish text and camera captures stay out of draft storage. Sending, clearing the text or signing out clears the saved draft. Browser storage must be available for refresh recovery.
- Regular direct text, sticker, pack and uploaded attachment references are recorded in an account-scoped local outbox until the server acknowledges each stable ID. Temporary failures retry automatically, including after reopening the browser. Vanish, view-once messages and unsent drafts are never stored here. If browser storage is disabled or full, keep the app open. Permanent failures remain visible for manual retry.
- Personal and contact profiles have a compact glass identity card, friendship controls, profile sharing, and a modern song player. Banner editing supports color, title, artist, clip length, caption, zoom and image position. New image banners keep their normalized original for the owner to reframe; viewers receive only the selected crop. Previously cropped images cannot recover discarded pixels.

- Desktop and tablet use a denser conversation workspace. The header control switches between a sidebar and full screen. Messages offers All, Unread and Groups views. Group creation lives in the Groups view. Long press or right-click a conversation to open its themed mini-conversation. Scroll up for more history, double-tap or double-click a message to reply, and hold or right-click a message to react. Opening a preview alone does not mark messages read.
- Choose Videos from the chat attachment menu, or the film button inside a group. Send up to 12 MP4, WebM or MOV files (20 MB each). Playback depends on the browser's codec support. Regular videos can be saved locally after viewing.
- Group chats have collections for pins, polls, links and videos, searchable member lists, pinning in the inbox, mention suggestions and quick emoji. Group videos remain accessible only to authorized members and the uploader. Mentions insert names into ordinary text.
- In a connected call, Share supports YouTube, Instagram Reels, Vimeo and direct HTTPS video file links. Direct files synchronize host play, pause and position. Embeds have separate controls. For other websites or synchronized playback of an embed, open the website and share a browser tab with its audio when supported. Screen-sharing adapts to the network.


- Live Mode now shows a full draft in the conversation. Send a heartbeat, hug or kiss from the Live bar. These quick reactions disappear after a few seconds.
- Open Emoji → Stickers → New pack, choose up to 24 stickers, enter a name and tap Create pack. Edit your collection or send it in the current chat or share it with another friend. Recipients can save an independent copy in one transaction.
- Single emoji animate briefly when you open the conversation. Custom emoji stay in place. Phone lists friends and people you have talked to. Search Messages by name or username for other accounts.
- The app batches rapid text messages in independent conversation queues. A database commit acknowledgement confirms sending even if the HTTP response is interrupted. Regular pending messages retry automatically, with manual retry available.

- On a connected one-to-one call, tap Share. Choose a screen, window or tab in the browser prompt. Include tab audio when offered. Sharing starts for the other person only after they join. Either person can stop the share without ending the call. Some mobile browsers can only receive shares.
- Paste a YouTube video, Short or Instagram Reel link under Share to invite the other person. Joining opens both players. Each player has independent controls. Share a tab for synchronized playback. Embedding depends on the provider and video permissions. The link goes through the call data channel without being added to chat history.
- Send a single emoji as still artwork. Uploaded video stickers respect motion settings. Upload from Emoji or Stickers. Hold or right-click a received sticker or uploaded emoji to save it to your account. Polls are available in groups only.
- Recent regular chat photos and voice notes save in your browser as they arrive while the app is active. Availability depends on browser storage. View-once media, Instants, profile photos and disappearing messages stay outside this cache. Use Settings → Device and media → Clear local media to remove local copies. Clearing site storage can erase your only remaining copy after a server photo expires.

- Hold a conversation or right-click it to preview recent messages and manage the chat. View-once content and hidden messages stay concealed. Tap the name to open the chat. Use Contact Info → Chat options → Set nickname to save a personal nickname. The contact profile shows this nickname only when one is set. Profiles without an image banner have no reserved cover space.
- Desktop chats open alongside the inbox. Use the header control to expand to full screen. Pins follow the latest message. Unsolicited incoming conversations go to Spam until you reply or move them to Messages.
- Mini chat and the inbox use the same text receipts as the conversation. Sent confirms server acceptance. Delivered confirms that a device acknowledged receipt. Read requires an open, visible chat or an explicit mark-as-read, subject to privacy preferences.
- In Stickers, import images or a ZIP of up to 500 assets, then choose Select stickers to send a set. Select multiple images under Photos to review the selection, remove items or add a caption.

- Tap the radio icon beside Back in a direct conversation to invite the other person to Live Mode. Start with an empty composer. Both people must agree. You can see one another’s edits and deletions for up to 5,000 characters while both chats are open. Draft sharing pauses in the background. The agreement persists until either person taps End or blocks the other person. Treat anything you share as visible to the other person, who can capture it.
- The two tabs negotiate temporary endpoint-scoped keys for live previews. Each draft is a replaceable, acknowledged revision; incomplete or lost updates are retried without retaining plaintext on the server. Pause sharing locally without ending mutual consent. A disconnected stream reconciles the latest draft when the peer connection resumes. The server relays encrypted preview frames without storing them in message history. The initial exchange depends on the server. Sent messages follow the existing storage and access rules.
- Under Messages, choose New group to invite friends. Members can see earlier messages after joining. Each group supports up to 50 members including pending invitations. Choose a title, icon and description. Tap a message to reply, react, edit or delete. Use the chart icon to create polls. Admins can pin messages, remove people and switch to announcements only. Owners can appoint admins or transfer ownership. The last active member leaving deletes the group.
- Search by name or @username and choose Add friend. Check incoming requests under Notifications or by tapping the friend count on Profile. You can accept, decline, cancel or remove. The earlier one-way relationships remain inactive and grant no permissions.
- Tap Aa for eight additional fonts and five styles. Live Draw and the photo editor add watercolor, airbrush, calligraphy, spray, crayon, pearl, fire, dots, sparkle and double lines. Add now contains Photos, Live Draw and Chat options.
- Long chats load a recent window with unread messages and invitations first. Older messages sync in the background. Unchanged rooms stay in browser memory during refresh. New messages and typing activity use the live connection, with periodic reconciliation after network interruptions.


- Open Instants from the camera beside the message field. Select a webcam, switch the grid on, or set a three or five second timer. Flash controls the rear torch on supported devices. The sun button lights the edges and controls in white, with a brief boost before each still. For stronger light, raise the device brightness. Video recording stops manually or after 15 seconds. Review the capture before sending. Audio is optional. Camera input comes from the browser and cannot prove a capture is authentic. Only the recipient can fetch the file, once. Leaving closes it. Screenshots and recording are still possible. Unopened Instants expire after 24 hours.
- Use Add → Photos to pick one or more photos. Set the quality, add stickers, draw, adjust text and add a caption. Use photo returns to the composer. The arrow sends immediately. AI portrait blur uses MediaPipe locally and requires a compatible browser. The model loads only on demand.
- Live Draw includes paper mode, filled shapes, opacity and a collapsible toolbar. XP and levels stay in Love Space.
- Open Edit Profile → Music and banners to arrange up to eight covers, music clips, links and prompts. Covers use a 1200 × 400 crop and clips last up to 30 seconds. Default visibility follows account privacy. Choose a different audience under Settings → Privacy → Profile banner privacy. Attached banners remain available until removed. The cleanup job removes inactive files older than a day.
- Password and security shows the account, previous change date where recorded and a visibility toggle for each field. Updating the password signs out other devices.

- Open Emoji to browse the Love collection and skin tones. Tap a sent emoji to replay a burst. The Emoji and Stickers tabs save original images and looping videos up to 20 MB per item. Transparent uploads keep their alpha channel where the device supports the format. Video plays muted but the original may contain audio or metadata. Upload only files you want recipients to have.
- Hold or right-click a message to react. Tap the same reaction again to remove it, or select a different emoji to replace it. Choose Emoji in Live Draw for a trail or tap to stamp a sticker.
- Removing an item from your library keeps sent copies available. Recipients can save copies. Blocked accounts and unrelated users cannot fetch private originals. Sticker data is stored on the server, separate from expiring photos.


- Search this conversation directly beside the Call button. Use Profile → Settings → Message defaults to preview and save a font, text style and bubble or screen effect. Tap Aa for a one-message override. Only regular chat texts inherit the defaults.
- Edit Profile includes individual editors for the name, username, pronouns, bio, banner and up to three web links. Use the picture controls for a photo or initials avatar. The current profile photo stays until you change or remove it. Replaced images return to ordinary expiry.
- Profile photo privacy applies to other users in search, chat, friend lists, live drawing and direct media reads. Everyone is the existing default. Contacts are accepted BitChat friends. Partner visibility checks for an active match. Custom viewers can include non-friends. Changing visibility cannot recall copies someone already saved or override separate posts. Existing authorized moderation access remains in place.
- Choose a Close Friends list in Settings → Privacy, then select that audience for a story or Moment. Only selected, current friends can view it. Archive shows archived conversations. Your activity shows recent interactions, saved Moments and likes.
- One-time text, photo captions and voice recordings use recipient-only media. The server releases each attachment once, clears its bytes and keeps content out of message previews. One-time content can still be captured by a recipient. It is not end-to-end encrypted.



- Use Search chats and people to start a conversation. Pinned chats show profile pictures, unread previews and story rings when available.
- Use Show conversations for a split view on wider screens and Full screen chat to hide the inbox. Pinned chats remain at the top. People without a profile photo have initials.
- Tap the purple send button to send text, a photo or a recorded voice note immediately. Press and hold for delivery options, including scheduling, view once or listen once, and effects. On desktop you can also right-click or use Alt+Enter on the send button. Desktop Enter sends immediately and Shift+Enter adds a line. View-once and vanishing photos are immediate only.
- Open Chat options → Chat theme & wallpaper for a preview. Matched partners can choose Apply for both. A personal override stays local to the account for that conversation.
- In-app banners use the sender’s profile, a preview setting and an optional original chime. Browser audio may require a tap first.

- The Plain theme uses violet and charcoal message bubbles, a centered contact photo and a glass toolbar. The default appearance is purple and black. Both modes keep purple accents. Profile → Dark Mode changes the appearance without replacing custom chat wallpapers. Drag a message left or hold it to check the time. Search opens the original message. Double-tap or swipe to reply. Tap the contact’s name or +, then Chat options, for selection, saved messages, scheduling, private chat and notes. Tap the contact profile to open Love Space.
- Existing friends stay connected. New friendships require an accepted request. Private accounts require a friendship before new messages. Visibility starts at friends for new Moments. Public accounts can include mutual friends and make individual stories public.
- Private chat requires both people online with the same unique passphrase. Exchange a long random phrase outside the app. Web Crypto derives a key using PBKDF2-SHA256 with 600,000 iterations and the ordered account IDs. AES-GCM protects individual live messages with independent 96-bit nonces. Leaving or hiding the app clears the local view. The service can see routing metadata. This feature has no offline history, forward secrecy or screenshot prevention.
- Quick notes and shared checklists sync on save. Scheduled messages and surprise capsules stay with the sender until delivery. A server job checks due items each minute.
- Regular image uploads expire after 24 hours. Saved stickers and custom emoji have a separate lifetime. Pending scheduled images remain until delivery and then receive their own 24-hour window. Regular photos and voice notes use account-specific IndexedDB entries. Save a separate copy before clearing browser data. Vanish and view-once images bypass that cache. Backups and the original legacy project are outside the scheduled cleanup.

- Open Play Together from Profile for six live board games. Pick Chess, Ludo, Four in a Row, Tic Tac Toe, Reversi or Dots & Boxes. Two players can also share one phone. One resumable match for each game per direct contact.
- A notification center with opt-in Web Push for messages, calls, games and partner updates. Device subscriptions are tied to active sessions. Under Profile → Settings → Notifications, allow notifications on each device. Select Name and message, Name only or Hide details. This choice applies across devices. Existing subscriptions keep details hidden until changed. View-once, Vanish mode and Invisible Ink always use labels. The system selects the background sound. App appearance is under Profile. Individual chat backgrounds are under Chat options.
- 3,953 Unicode emoji and variants with skin tone selection. BkCho motion, tap feedback, updated icons and game artwork.
- Love Space adds Same Wave, a one-minute mutual heartbeat and affection experience called Make Love, and animated miss-you responses. These experiences are limited to matched partners; either person can end a moment.
- Pets can chase toys and stars, earn daily gifts and grow into new artwork. Timed games show both partners’ high scores. Missed days do not cost pet growth or progress toward the next gift.
- Valid sessions renew on use. Registered members must sign back in after real expiration or revocation.

## Running

Use Node 22.13+ or 24.x, run `npm ci`, and set the server environment from .env.example. Run `npm run db:install` then `npm run dev`. Microphone and camera access require HTTPS or localhost.

Choose Sign In or Create Account from Home. Search Messages by name or @username. Tap the friend count on Profile for friends and requests. The Find People shortcut is available only during the first sign-up session for up to one day, before a conversation, call or accepted request. Existing accounts skip the shortcut. Open Profile → Settings for password changes, notifications and account deletion. Privacy groups blocking, read receipts and typing visibility. New credentials use scrypt. Changing an imported account’s password switches this app to scrypt and invalidates its other app sessions. It does not rewrite the original Supabase Auth records. Deletion removes the app account and its imported records. Original source records stay in the previous schemas. A migration ledger prevents reimport on restart.

## Deployment

- Use a PostgreSQL session connection and BITCHAT_SCHEMA=bkcho. The app uses a private schema with row-level security. APP_ORIGIN and ADMIN_ORIGIN may share a hostname. Set ADMIN_PASSWORD to enable staff access.
- `STUN_URL` can override the default STUN server. For restrictive networks set `TURN_URLS` (comma separated) and the coturn REST `TURN_SECRET`. Only short-lived grants are returned to signed-in call participants. Without TURN, connection success depends on the networks. Calls require the recipient to have the app open. Speaker routing remains device/browser dependent.
- Photos and voice notes are served by authenticated route handlers. Regular photos are resized client-side. Custom emoji and stickers keep their original data. Uploaded audio/video has a 20 MiB limit with uploads split into small requests. Messages are access controlled, **not end-to-end encrypted**. One-time opening does not prevent screenshots. Only visible posts from the last 24 hours and explicit Highlights are returned. Expired posts are swept on new publication; this is not a physical-erasure SLA.
- Live updates use one authenticated EventSource per signed-in client. Drizzle sends PostgreSQL notifications across processes; use a PostgreSQL connection that supports LISTEN (session pooling, not transaction pooling). Do not buffer `/api/live` at the reverse proxy. Active drawing is streamed as compact vector previews including the moving pen. Pointer release commits a normalized stroke to the room; a sticker stamp references a saved item and other brushes use vector data. Requests are limited to two in-flight previews per drawing client. On interruption, polling reconciles committed room data and the event stream reconnects.
- Shared audio/video playback corrects position drift after both users join. Public Instagram Reels use the provider's embed and each viewer controls playback; private or restricted posts may not play. Speech recognition depends on browser support.

## Partners and moderation

- Send a Love Space Request from the profile or contact sheet. Only its recipient can accept. Requests appear in the chat and in the Requests tab of Find People. Unmatching destroys the shared space without deleting ordinary chats. Blocking ends a match, stops further direct contact and hides the associated conversation until unblocked.
- The pet, wardrobe, four rotating tasks, memories, shared goals, quizzes, and board games are scoped to the matched pair. Partners share progress, get bounded daily care bonuses and never lose pet growth due to inactivity. Daily boundaries use UTC. Each person’s quiz vote and daily answer stays hidden from the other until their own response. The arcade games are individual rounds with shared love XP.
- The separate staff console supports bans, timed suspension, scoped restrictions, access restoration, report decisions, appeals, session revocation and content removal. The console shows current Moments and call metadata, not call recordings or signaling data. Authorized text review requires a reason, is logged, and excludes vanished, view-once, unsent and cleared messages. The most recent operational records are shown; this is not an export of all historical records. The unconfigured isolated preview never uses real staff data.

## Code map and checks

- `src/lib`: shared models, empty account defaults, and deterministic room mutations.
- `src/server`, `src/db`, `src/app/api`: validation, session checks, transactional room changes, call signaling, media and operations.
- `src/ui`: app navigation, inbox, threads, canvas effects, social, voice, and couple activities. Three.js is loaded only when a world is opened.
- `src/app/admin`: separate console. `BanGate` is shared between the suspension guard and its preview.
- Run `npm test` for game and room rules. The API and browser checks are documented in DEPLOYMENT.md.

## Media

Patterned wallpaper tiles are generated with scripts/patterns.mjs and Lucide icons. Pet and arcade art adapts [Twemoji 14](https://github.com/twitter/twemoji/tree/v14.0.2) by Twitter and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), resized and composited on colored backgrounds. Inter and Noto Color Emoji are served locally by Fontsource.

## Additional licensing

- The new board-game modules have their own MIT terms in `src/lib/BOARD-LICENSE.txt`.
- Chess rules: [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause. See `public/media/chess-license.txt`. The boards, practice opponent and other game rules are original implementations, not copies of commercial games.
- Web Push server: [web-push](https://github.com/web-push-libs/web-push), MPL-2.0. See `public/media/push-license.txt`.
- The locally filtered emoji label and tone index uses the [Unicode emoji test data](https://unicode.org/Public/emoji/16.0/emoji-test.txt) under Unicode License v3 (`public/media/unicode-license.txt`). Native platform fonts are used when available, with licensed Noto fallback. No Apple emoji art is distributed.

- The picker includes Unicode 17 sequences and names from unicode-emoji-json. Native Apple Color Emoji is used on Apple devices. Other devices use original, glossy face artwork and [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) via LobeHub and a color font fallback. License notices are in public/media/fluent-license.txt and public/media/unicode-license.txt. npm run dev and npm run build create local sprite sheets and the picker catalog.
- On-device portrait blur uses the MediaPipe Selfie Segmentation package and model under Apache License 2.0. See [license](public/media/mediapipe-license.txt). The build copies the original browser runtime and model files from the locked package.


## Expression collections

The emoji keyboard in direct messages and group chats mixes expressive pairs and other emoji into the regular categories without automatic motion. Drafts and copied messages preserve joined Unicode pairs that fall back to the underlying glyphs in other apps. The 225 Fun faces are a remix of [Davis Uche’s Fun Emoji Set](https://www.figma.com/community/file/968125295144990435) via DiceBear under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See public/expressions/credits.txt and scripts/emoji-artwork.md. There are no bundled Apple artwork files. Run npm run test:expressions with a disposable local database and a local server to check sending, search, reactions and reduced motion.
