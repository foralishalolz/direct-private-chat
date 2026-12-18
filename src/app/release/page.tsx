import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft, ArrowUpRight, ChevronDown, Download, ShieldCheck } from 'lucide-react';
import './guide.css';

export const metadata: Metadata = {
  title: 'bitchat 2.50.0 · BkCho release guide',
  robots: { index: false, follow: false },
};
const launch = [
  {
    title: 'Prepare the server',
    body: 'Install Node 22.13+ or 24.x. Use a private .env file for local settings. Keep credentials out of Git.',
    steps: 'npm ci',
  },
  {
    title: 'Prepare PostgreSQL',
    body: 'Use a direct or session-mode database URL with BITCHAT_SCHEMA=bkcho. The installer preserves unrelated tables.',
    steps: 'npm run db:install',
  },
  {
    title: 'Verify the app',
    body: 'Run the API and browser suites on a disposable local database. See DEPLOYMENT.md for details.',
    steps: 'npm test\nnpm run typecheck\nnpm run lint\nnpm run build',
  },
  {
    title: 'Deploy from the repository root',
    body: 'Use the Next.js preset with server functions, configure production environment variables and check /api/health after deploying.',
    steps: '',
  },
];
export default function ReleasePage() {
  return (
    <main className="release-doc">
      <div className="release-inner">
        <header>
          <Link href="/">
            <ArrowLeft size={17} />
            bitchat
          </Link>
          <a href="https://github.com/foralishalolz/direct-private-chat" target="_blank" rel="noreferrer">
            GitHub repository <ArrowUpRight size={16} />
          </a>
        </header>
        <div className="release-title">
          <img src="/app-192.png" alt="" />
          <p>RELEASE GUIDE</p>
          <h1>
            bitchat 2.50.0 <span>BkCho</span>
          </h1>
          <p>
            Turn a photo into a transparent sticker or emoji. Send one of 32 new expressions or hold a message and choose React. Find playful expressions alongside regular faces in direct and group chats. Regular texts survive temporary interruptions and reloads in a local outbox. Personal and contact profiles
            now have optional glass banners and friendship controls. Double-tap a preview message to reply, or hold it
            to add a reaction. Create groups from the Groups view and manage personal nicknames in Chat options.
          </p>
          <div className="release-download">
            <a href="https://github.com/foralishalolz/direct-private-chat/archive/refs/heads/main.zip">
              <Download size={18} /> Download source ZIP
            </a>
          </div>
        </div>
        <aside>
          <ShieldCheck size={23} />
          <div>
            <b>Returning members</b>
            <p>
              Sign in using your original username and password. Scroll up to read older conversations or search for a
              message. If you also registered the same handle in the newer app, use the .new suffix for that separate
              account.
            </p>
          </div>
        </aside>
        <h2>Deployment</h2>
        <div className="release-steps">
          {launch.map(({ title, body, steps }, i) => (
            <details open={i === 0} key={title}>
              <summary>
                <span>{i + 1}</span>
                {title}
                <ChevronDown size={19} />
              </summary>
              <div>
                <p>{body}</p>
                {steps && (
                  <pre>
                    <code>{steps}</code>
                  </pre>
                )}
              </div>
            </details>
          ))}
        </div>
        <footer>
          See <b>DEPLOYMENT.md</b> in the release for the full environment checklist, hosting limits and rollback
          procedure. <a href="/expressions/credits.txt">Emoji artwork licenses</a> · <a href="/media/cutout-license.txt">Cutout licenses</a>
        </footer>
      </div>
    </main>
  );
}
