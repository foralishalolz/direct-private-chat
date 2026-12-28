import { redirect } from 'next/navigation';
import { account, opsHost } from '@/server/access';
import { mailAvailable } from '@/server/recovery';
import Welcome, { type View } from './Welcome';
import './welcome.css';

export default async function AccountRoute({ mode }: { mode: View }) {
  if ((process.env.VERCEL || process.env.ADMIN_ORIGIN) && (await opsHost()))
    redirect(
      new URL(
        '/' + (mode === 'register' ? 'signup' : mode === 'forgot' ? 'forgot-password' : 'login'),
        process.env.APP_ORIGIN || 'https://bitchwyat.xyz',
      ).href,
    );
  if (await account(true)) redirect('/');
  return <Welcome mode={mode} mail={mailAvailable()} />;
}
