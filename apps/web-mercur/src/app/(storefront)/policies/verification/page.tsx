import Link from 'next/link';
import { BadgeCheck, Clock, ShieldCheck, Store } from 'lucide-react';

export const metadata = {
  title: 'Tiêu chuẩn xác minh cửa hàng',
};

export default function VerificationPolicyPage() {
  return (
    <main id="main-content" className="mercur-container py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">Tiêu chuẩn xác minh cửa hàng</span>
      </nav>

      <article className="max-w-[820px]">
        <h1 className="text-[32px] font-bold tracking-[-0.025em] text-[#252824] sm:text-[36px]">
          Tiêu chuẩn xác minh cửa hàng trên CoVie
        </h1>
        <p className="mt-2 text-[13px] text-[#555C54]">Cập nhật lần cuối: 16/12/2026</p>

        <p className="mt-6 text-[15px] leading-relaxed text-[#555C54]">
          Mỗi cửa hàng và nhà cung cấp dịch vụ hiển thị nhãn đối tác xác minh đều trải qua bước kiểm tra thông tin địa điểm thực tế, phương thức liên hệ công khai và được theo dõi chỉ số hoàn tất đơn hàng theo thời gian thực.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[
            {
              icon: Store,
              title: 'Địa chỉ hoạt động rõ ràng',
              body: 'Xác thực chi nhánh, tòa nhà hoặc khu vực phục vụ thực tế để người mua biết chính xác nguồn giao hàng.',
            },
            {
              icon: BadgeCheck,
              title: 'Chỉ số hoàn tất minh bạch',
              body: 'Hiển thị trực tiếp tỷ lệ đơn hoàn tất thành công và tổng số đơn đã phục vụ trên hồ sơ cửa hàng.',
            },
            {
              icon: Clock,
              title: 'Cam kết thời gian chuẩn bị',
              body: 'Công khai thời gian chuẩn bị hàng hoặc khung giờ tiếp nhận dịch vụ ngay trên trang chi tiết.',
            },
            {
              icon: ShieldCheck,
              title: 'Đánh giá từ đơn hàng thật',
              body: 'Nhãn "Đã mua hàng" chỉ cấp cho tài khoản thực sự hoàn tất giao dịch với cửa hàng đó.',
            },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-5">
              <Icon className="h-6 w-6 text-[#047857]" strokeWidth={1.75} />
              <h2 className="mt-3 text-[16px] font-bold text-[#252824]">{title}</h2>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#555C54]">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-8">
          <Link
            href="/categories"
            className="covie-btn-primary inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46] active:bg-[#064E3B]"
          >
            Khám phá cửa hàng đã xác minh →
          </Link>
        </div>
      </article>
    </main>
  );
}
