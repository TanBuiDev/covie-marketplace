import { redirect } from 'next/navigation';

export default function LegacyNeedsNewRedirect() {
  redirect('/needs?create=1');
}
