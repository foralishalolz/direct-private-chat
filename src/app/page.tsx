import { redirect } from 'next/navigation';
import { account, opsHost } from '@/server/access';
import { mailAvailable } from '@/server/recovery';
import { bootstrap } from '@/server/live';
import SignedIn from '@/ui/SignedIn';
import '@/ui/welcome.css';
import Welcome from '@/ui/Welcome';

export const dynamic = 'force-dynamic';
const requestTime = () => Date.now();
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if ((process.env.VERCEL || process.env.ADMIN_ORIGIN) && (await opsHost()))
    redirect(process.env.APP_ORIGIN || 'https://bitchwyat.xyz');
  const a = await account(true);
  if (a) return <SignedIn instant={requestTime()} initial={await bootstrap(a)} />;
  const { auth, issue, entered } = await searchParams;
  return (
    <Welcome
      mail={mailAvailable()}
      mode={entered === '1' ? 'login' : auth === 'register' || auth === 'login' || auth === 'forgot' ? auth : undefined}
      issue={entered === '1' ? 'cookies' : typeof issue === 'string' ? issue : undefined}
    />
  );
}
