import Link from 'next/link';

import { Install } from '@/components/pwa/runtime';

export default function InstallPage() {
  return (
    <main
      id="main-content"
      className="mx-auto max-w-xl space-y-5 px-4 py-10"
    >
      <Install />
      <h1 className="text-xl font-bold">Nhận thông báo từ CoVie</h1>
      <p>
        Đăng nhập để chọn thông báo đơn hàng, tin nhắn, báo giá và lịch hẹn. Bạn có thể tắt bất cứ lúc nào.
      </p>
      <Link
        href="/me/notifications"
        className="inline-flex min-h-11 items-center rounded-full bg-emerald-700 px-5 font-semibold text-white"
      >
        Cài đặt thông báo
      </Link>
    </main>
  );
}
