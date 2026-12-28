import AccountRoute from '@/ui/AccountRoute';

export const metadata = { title: 'Reset password', alternates: { canonical: '/forgot-password' } };
export default function Page() {
  return <AccountRoute mode="forgot" />;
}
