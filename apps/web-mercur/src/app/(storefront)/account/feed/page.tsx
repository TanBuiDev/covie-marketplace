import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';
import { FollowedFeed } from '@/components/buyer/shopping';

export default function Feed() {
  return (
    <BuyerAccountShell
      title="Mới từ cửa hàng"
      subtitle="Sản phẩm và dịch vụ từ các cửa hàng bạn theo dõi, theo ngày tạo mới nhất."
    >
      <FollowedFeed />
    </BuyerAccountShell>
  );
}
