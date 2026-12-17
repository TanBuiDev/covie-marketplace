import Link from 'next/link';

export const metadata = {
  title: 'Điều khoản sử dụng',
};

export default function TermsPolicyPage() {
  return (
    <main id="main-content" className="mercur-container py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">Điều khoản sử dụng</span>
      </nav>

      <article className="max-w-[780px] space-y-6 text-[15px] leading-relaxed text-[#555C54]">
        <div>
          <h1 className="text-[32px] font-bold tracking-[-0.025em] text-[#252824] sm:text-[36px]">
            Điều khoản sử dụng
          </h1>
          <p className="mt-2 text-[13px] text-[#555C54]">Cập nhật lần cuối: 16/12/2026</p>
        </div>

        <p>
          Khi truy cập và giao dịch trên CoVie Marketplace, người mua và đối tác bán hàng đồng ý tuân thủ các quy định minh bạch về giá niêm yết, khu vực phục vụ, xác nhận đơn hàng và bảo mật tài khoản.
        </p>

        <section>
          <h2 className="text-[20px] font-bold text-[#252824]">1. Vai trò nền tảng và cửa hàng</h2>
          <p className="mt-2">
            CoVie cung cấp hạ tầng tìm kiếm, đặt hàng, đăng nhu cầu và theo dõi giao nhận theo khu vực dân cư. Mỗi mặt hàng và gói dịch vụ hiển thị rõ tên cửa hàng cung cấp, chi nhánh phục vụ và mức giá trước khi bạn xác nhận đặt đơn.
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-bold text-[#252824]">2. Đặt hàng, thanh toán và hủy đơn</h2>
          <p className="mt-2">
            Đơn hàng có hiệu lực sau khi hoàn tất bước xác nhận báo giá và tạo đơn trên hệ thống. Người mua có thể kiểm tra trạng thái đơn và gửi yêu cầu hỗ trợ tại mục{' '}
            <Link href="/orders" className="font-semibold text-[#047857] underline underline-offset-2">
              Đơn hàng của tôi
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="text-[20px] font-bold text-[#252824]">3. Quy tắc ứng xử cộng đồng</h2>
          <p className="mt-2">
            Nghiêm cấm đăng tải thông tin sai lệch về tình trạng sản phẩm, giả mạo đánh giá hoặc lạm dụng kênh liên hệ. Các vi phạm được tiếp nhận và xử lý qua quy trình kiểm duyệt của CoVie.
          </p>
        </section>
      </article>
    </main>
  );
}
