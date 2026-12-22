import { Messages } from '@/components/chat/messages';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

export default async function BuyerMessages({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  return (
    <BuyerAccountShell title="Tin nhắn">
      <Messages selected={room} />
    </BuyerAccountShell>
  );
}
