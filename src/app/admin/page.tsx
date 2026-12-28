import { redirect } from 'next/navigation';
import { opsHost, session } from '@/server/access';
import Console from './Console';
import './admin.css';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'bitchat · Operations', robots: { index: false, follow: false } };
const requestTime = () => Date.now();
export default async function AdminPage() {
  if (!(await opsHost())) redirect(new URL('/admin', process.env.VERCEL ? 'https://bitchwyat.vercel.app' : process.env.ADMIN_ORIGIN!).href);
  if (!process.env.ADMIN_PASSWORD) return <main>Operations unavailable</main>;
  return (
    <Console
      initialTime={requestTime()}
      home={process.env.APP_ORIGIN || '/'}
      signed={!!(await session(true))?.staff}
    />
  );
}
