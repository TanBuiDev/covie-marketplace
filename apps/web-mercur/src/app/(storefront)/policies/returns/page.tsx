import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { fetchPublicStorefrontCms } from '@/lib/covie-server-api';
import { PublicSupportFaqs } from '@/components/policies/PublicSupportFaqs';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Đổi trả & Bảo vệ người mua',
};

export default async function ReturnsPolicyPage() {
  const cms = await fetchPublicStorefrontCms();
  const returnsNote = cms?.blocks?.find((b) => b.slotKey === 'POLICY_RETURNS_NOTE' && b.enabled);

  return (
    <main id="main-content" className="mercur-container py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[#555C54]">
        <Link href="/" className="hover:text-[#252824]">
          Trang chủ
        </Link>
        <span>›</span>
        <span className="font-medium text-[#252824]">Đổi trả &amp; Bảo vệ người mua</span>
      </nav>

      <article className="max-w-[780px]">
        <h1 className="text-[32px] font-bold tracking-[-0.025em] text-[#252824] sm:text-[36px]">
          Đổi trả &amp; Bảo vệ người mua
        </h1>
        <p className="mt-2 text-[13px] text-[#555C54]">Cập nhật lần cuối: 16/12/2026</p>

        <p className="mt-6 text-[15px] leading-relaxed text-[#555C54]">
          Chính sách đổi trả và hỗ trợ sự cố trên CoVie bảo vệ quyền lợi người mua khi sản phẩm giao đến không đúng mô tả, thiếu số lượng hoặc dịch vụ không đạt cam kết. Mọi yêu cầu được khởi tạo trực tiếp từ đơn hàng của bạn và xử lý minh bạch cùng cửa hàng phụ trách.
        </p>

        <h2 className="mt-9 text-[22px] font-bold tracking-[-0.02em] text-[#252824]">
          Quy trình đổi trả &amp; khiếu nại
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[#555C54]">
          Người mua có quyền kiểm tra ngoại quan khi nhận hàng. Nếu phát hiện sai khác, vui lòng gửi yêu cầu từ trang{' '}
          <Link href="/orders" className="font-semibold text-[#047857] underline underline-offset-2">
            Đơn hàng của tôi
          </Link>{' '}
          trong khung thời gian áp dụng cho từng nhóm hàng hóa bên dưới.
        </p>

        {/* Warm Callout synced with CMS block POLICY_RETURNS_NOTE */}
        <div
          data-testid="cms-policy-returns-note"
          className="mt-6 flex gap-3.5 rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-5"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#704800]" />
          <div>
            <h3 className="text-[14px] font-bold text-[#704800]" data-testid="cms-policy-returns-note-title">
              {returnsNote?.title || 'Lưu ý về thời hạn xác nhận và bằng chứng kiểm nhận'}
            </h3>
            <p className="mt-1 text-[14px] leading-relaxed text-[#555C54]" data-testid="cms-policy-returns-note-subtitle">
              {returnsNote?.subtitle ||
                'Với thực phẩm tươi sống và đồ ăn chế biến trong ngày, vui lòng báo sự cố trong vòng 2 giờ kể từ thời điểm giao nhận kèm ảnh chụp thực tế để cửa hàng hoàn tiền hoặc đổi mới ngay lập tức.'}
            </p>
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-[#DEDAD1]">
          <table className="w-full border-collapse text-left text-[14px]">
            <thead className="bg-[#FAF8F4] text-[#555C54]">
              <tr>
                <th className="border-b border-[#DEDAD1] px-4 py-3 font-semibold">Nhóm mặt hàng</th>
                <th className="border-b border-[#DEDAD1] px-4 py-3 font-semibold">Thời hạn báo lỗi</th>
                <th className="border-b border-[#DEDAD1] px-4 py-3 font-semibold">Điều kiện áp dụng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F6] text-[#555C54]">
              <tr>
                <td className="px-4 py-3.5 font-medium text-[#252824]">Thực phẩm tươi &amp; đồ ăn</td>
                <td className="px-4 py-3.5">Trong 2 giờ sau nhận</td>
                <td className="px-4 py-3.5">Hỏng, sai món hoặc thiếu định lượng</td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium text-[#252824]">Tạp hóa &amp; đồ gia dụng</td>
                <td className="px-4 py-3.5">Trong 7 ngày</td>
                <td className="px-4 py-3.5">Còn nguyên tem/nhãn hoặc lỗi sản xuất</td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium text-[#252824]">Đồ thanh lý chọn lọc</td>
                <td className="px-4 py-3.5">Trong 48 giờ sau nhận</td>
                <td className="px-4 py-3.5">Sai lệch rõ rệt so với mô tả tình trạng</td>
              </tr>
              <tr>
                <td className="px-4 py-3.5 font-medium text-[#252824]">Dịch vụ tận nơi</td>
                <td className="px-4 py-3.5">Trong 24 giờ sau thực hiện</td>
                <td className="px-4 py-3.5">Chưa hoàn tất đúng hạng mục gói đã đặt</td>
              </tr>
            </tbody>
          </table>
        </div>

        <PublicSupportFaqs />
      </article>
    </main>
  );
}
