import Link from 'next/link';
import { ArrowRight, CheckCircle2, MapPin, Store, TrendingUp } from 'lucide-react';

export const metadata = {
  title: 'Trở thành đối tác bán hàng',
};

export default function PartnerPage() {
  return (
    <main id="main-content" className="mercur-container py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[#6B7280]">
        <Link href="/" className="hover:text-[#111827]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#111827]">Trở thành đối tác bán hàng</span>
      </nav>

      <section className="max-w-[820px]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-3 py-1 text-[12px] font-semibold text-[#4F46E5]">
          <Store className="h-3.5 w-3.5" />
          CoVie Seller Onboarding
        </span>
        <h1 className="mt-3 text-[32px] font-bold tracking-[-0.025em] text-[#111827] sm:text-[38px]">
          Mở gian hàng và phục vụ cư dân quanh khu vực của bạn
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#4B5563]">
          Tiếp cận khách hàng trong bán kính gần, quản lý sản phẩm, gói dịch vụ, tồn kho theo từng chi nhánh và phản hồi trực tiếp các yêu cầu tìm mua từ cư dân.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              icon: MapPin,
              title: 'Đúng khu vực phục vụ',
              desc: 'Thiết lập địa điểm chi nhánh, bán kính giao hàng và khung giờ mở cửa.',
            },
            {
              icon: TrendingUp,
              title: 'Báo giá nhu cầu trực tiếp',
              desc: 'Nhận thông báo khi cư dân gần bạn đăng nhu cầu phù hợp với danh mục của shop.',
            },
            {
              icon: CheckCircle2,
              title: 'Minh bạch uy tín',
              desc: 'Xây dựng điểm tin cậy từ tỷ lệ hoàn tất đơn và đánh giá thực tế.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl bg-[#F3F4F8] p-5">
              <Icon className="h-5 w-5 text-[#4F46E5]" />
              <h2 className="mt-3 text-[15px] font-bold text-[#111827]">{title}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563]">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/login?next=/account"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[#111827] px-7 text-[14px] font-semibold text-white transition-colors hover:bg-[#1F2937]"
          >
            <span>Đăng nhập để bắt đầu mở gian hàng</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/policies/verification"
            className="inline-flex h-12 items-center rounded-full border border-[#D1D5DB] bg-white px-6 text-[14px] font-semibold text-[#111827] hover:bg-[#F8F9FB]"
          >
            Xem tiêu chuẩn xác minh
          </Link>
        </div>
      </section>
    </main>
  );
}
