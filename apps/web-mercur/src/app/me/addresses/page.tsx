import { redirect } from 'next/navigation';

export default function LegacyAddressesRedirectPage() {
  redirect('/account#addresses');
}
