'use client';

import { useSearchParams } from 'next/navigation';
import { Messages } from '@/components/chat/messages';
import { useSeller } from '@/components/seller-core/seller-context';

export default function SellerMessages() {
  const { activeMerchant } = useSeller();
  const selected = useSearchParams().get('room') || undefined;
  return <Messages key={activeMerchant.id} merchant={activeMerchant.id} selected={selected} />;
}
