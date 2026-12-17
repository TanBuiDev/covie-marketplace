import Link from 'next/link';
import { ArrowRight, CheckCircle2, MapPin, Store, TrendingUp } from 'lucide-react';

export const metadata = {
  title: 'Trở thành đối tác bán hàng',
};

export default function PartnerPage() {
  return (
    <main id="main-content" className="mercur-container py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">Trở thành đối tác bán hàng</span>
      </nav>

      <section className="max-w-[820px]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]">
          <Store className="h-3.5 w-3.5" />
          CoVie Seller Onboarding
        </span>
        <h1 className="covie-type-campaign mt-3 text-[#252824]">
          Mở gian hàng và phục vụ cư dân quanh khu vực của bạn
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#555C54]">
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
            <div key={title} className="rounded-2xl bg-[#F1EEE8] p-5">
              <Icon className="h-5 w-5 text-[#047857]" />
              <h2 className="mt-3 text-[15px] font-bold text-[#252824]">{title}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#555C54]">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/login?next=/account"
            className="covie-btn-primary inline-flex h-12 items-center gap-2 rounded-full bg-[#047857] px-7 text-[14px] font-semibold text-white transition-colors hover:bg-[#065F46] active:bg-[#064E3B]"
          >
            <span>Đăng nhập để bắt đầu mở gian hàng</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/policies/verification"
            className="inline-flex h-12 items-center rounded-full border border-[#797F75] bg-white px-6 text-[14px] font-semibold text-[#252824] hover:bg-[#FAF8F4]"
          >
            Xem tiêu chuẩn xác minh
          </Link>
        </div>
      </section>
    </main>
  );
}
