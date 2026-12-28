import AccountRoute from '@/ui/AccountRoute';

export const metadata = { title: 'Sign In', alternates: { canonical: '/login' } };
export default function Page() {
  return <AccountRoute mode="login" />;
}
