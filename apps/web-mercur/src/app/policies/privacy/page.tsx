import Link from 'next/link';

export const metadata = {
  title: 'Chính sách bảo mật',
};

export default function PrivacyPolicyPage() {
  return (
    <main id="main-content" className="mercur-container py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">Chính sách bảo mật</span>
      </nav>

      <article className="max-w-[780px] space-y-6 text-[15px] leading-relaxed text-[#555C54]">
        <div>
          <h1 className="text-[32px] font-bold tracking-[-0.025em] text-[#252824] sm:text-[36px]">
            Chính sách bảo mật
          </h1>
          <p className="mt-2 text-[13px] text-[#555C54]">Cập nhật lần cuối: 16/12/2026</p>
        </div>

        <p>
          CoVie tôn trọng quyền riêng tư của cư dân và chỉ thu thập dữ liệu tối thiểu cần thiết để hiển thị đúng sản phẩm trong bán kính phục vụ, xử lý đơn hàng và hỗ trợ giao nhận an toàn.
        </p>

        <section>
          <h2 className="text-[20px] font-bold text-[#252824]">1. Dữ liệu vị trí và địa chỉ giao nhận</h2>
          <p className="mt-2">
            Vị trí khu vực chỉ dùng để lọc cửa hàng có thể phục vụ và ước tính khoảng cách. Địa chỉ chi tiết và số điện thoại nhận hàng chỉ được chia sẻ với đúng cửa hàng thực hiện đơn của bạn.
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-bold text-[#252824]">2. Bảo vệ phiên đăng nhập</h2>
          <p className="mt-2">
            Thông tin đăng nhập được bảo vệ bằng cơ chế xác thực phiên an toàn và mã hóa mật khẩu một chiều. Bạn có thể quản lý hồ sơ cá nhân, địa chỉ đã lưu và đăng xuất bất kỳ lúc nào tại{' '}
            <Link href="/account" className="font-semibold text-[#047857] underline underline-offset-2">
              Tài khoản cá nhân
            </Link>
            .
          </p>
        </section>
      </article>
    </main>
  );
}
