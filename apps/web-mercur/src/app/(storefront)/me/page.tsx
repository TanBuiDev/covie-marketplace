import { redirect } from 'next/navigation';

export default function LegacyMePageRedirect() {
  redirect('/account');
}
