import { redirect } from 'next/navigation';

export default function MeFollowingRedirectPage() {
  redirect('/account/following');
}
