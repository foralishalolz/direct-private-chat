import AccountRoute from '@/ui/AccountRoute';

export const metadata = { title: 'Create Account', alternates: { canonical: '/signup' } };
export default function Page() {
  return <AccountRoute mode="register" />;
}
