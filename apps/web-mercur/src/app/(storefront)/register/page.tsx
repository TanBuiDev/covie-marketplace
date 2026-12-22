import { redirect } from 'next/navigation';
import { safeReturnTo } from '@/lib/auth/return-to';

export default async function RegisterRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawReturn =
    (typeof params.returnTo === 'string' ? params.returnTo : undefined) ??
    (typeof params.next === 'string' ? params.next : undefined);
  const destination = safeReturnTo(rawReturn);
  if (destination !== '/') {
    redirect(`/login?returnTo=${encodeURIComponent(destination)}`);
  }
  redirect('/login');
}
