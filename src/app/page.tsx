import { redirect } from 'next/navigation';
import { account, opsHost } from '@/server/access';
import { bootstrap } from '@/server/live';
import App from '@/ui/App';

export const dynamic = 'force-dynamic';
const requestTime = () => Date.now();
export default async function Home() {
  if (
    process.env.ADMIN_ORIGIN &&
    process.env.APP_ORIGIN &&
    new URL(process.env.ADMIN_ORIGIN).host !== new URL(process.env.APP_ORIGIN).host &&
    (await opsHost())
  )
    redirect('/admin');
  const a = await account(true);
  return <App instant={requestTime()} initial={a ? await bootstrap(a) : undefined} />;
}
