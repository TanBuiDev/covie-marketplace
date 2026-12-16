import Link from 'next/link';

export function EnterpriseFooter() {
  return (
    <footer className="mt-20 border-t border-[#ECEEF2] bg-[#F8F9FB]">
      <div className="mercur-container py-14">
        <div className="mb-10 flex items-center gap-2.5">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M3 4.5L11.2 12L3 19.5V4.5Z" fill="#111827" />
            <path d="M21 4.5L12.8 12L21 19.5V4.5Z" fill="#111827" />
            <circle cx="12" cy="12" r="2.2" fill="#4F46E5" />
          </svg>
          <span className="text-[19px] font-bold tracking-[-0.04em] text-[#111827]">covie</span>
        </div>

        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div>
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.08em] text-[#374151]">
              MUA SẮM
            </h3>
            <ul className="space-y-3 text-[14px] text-[#4B5563]">
              <li>
                <Link href="/categories?type=PRODUCT" className="transition-colors duration-150 hover:text-[#111827]">
                  Thực phẩm &amp; Sản phẩm
                </Link>
              </li>
              <li>
                <Link href="/categories?type=SERVICE" className="transition-colors duration-150 hover:text-[#111827]">
                  Dịch vụ tại nhà
                </Link>
              </li>
              <li>
                <Link href="/categories?listingKind=RESALE" className="transition-colors duration-150 hover:text-[#111827]">
                  Đồ thanh lý chọn lọc
                </Link>
              </li>
              <li>
                <Link href="/needs" className="transition-colors duration-150 hover:text-[#111827]">
                  Đăng nhu cầu tìm mua
                </Link>
              </li>
              <li>
                <Link href="/categories" className="transition-colors duration-150 hover:text-[#111827]">
                  Tất cả danh mục
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.08em] text-[#374151]">
              HỖ TRỢ KHÁCH HÀNG
            </h3>
            <ul className="space-y-3 text-[14px] text-[#4B5563]">
              <li>
                <Link href="/orders" className="transition-colors duration-150 hover:text-[#111827]">
                  Theo dõi đơn hàng
                </Link>
              </li>
              <li>
                <Link href="/cart" className="transition-colors duration-150 hover:text-[#111827]">
                  Giỏ hàng của tôi
                </Link>
              </li>
              <li>
                <Link href="/account#addresses" className="transition-colors duration-150 hover:text-[#111827]">
                  Quản lý địa chỉ giao nhận
                </Link>
              </li>
              <li>
                <Link href="/needs" className="transition-colors duration-150 hover:text-[#111827]">
                  Báo giá từ cửa hàng gần bạn
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.08em] text-[#374151]">
              VỀ COVIE
            </h3>
            <ul className="space-y-3 text-[14px] text-[#4B5563]">
              <li>
                <Link href="/sellers/33333333-3333-4333-8333-333333333333" className="transition-colors duration-150 hover:text-[#111827]">
                  Cửa hàng tiêu biểu
                </Link>
              </li>
              <li>
                <Link href="/partner" className="transition-colors duration-150 hover:text-[#111827]">
                  Trở thành đối tác bán hàng
                </Link>
              </li>
              <li>
                <Link href="/policies/verification" className="transition-colors duration-150 hover:text-[#111827]">
                  Tiêu chuẩn xác minh cửa hàng
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.08em] text-[#374151]">
              PHÁP LÝ &amp; AN TOÀN
            </h3>
            <ul className="space-y-3 text-[14px] text-[#4B5563]">
              <li>
                <Link href="/policies/terms" className="transition-colors duration-150 hover:text-[#111827]">
                  Điều khoản sử dụng
                </Link>
              </li>
              <li>
                <Link href="/policies/privacy" className="transition-colors duration-150 hover:text-[#111827]">
                  Chính sách bảo mật
                </Link>
              </li>
              <li>
                <Link href="/policies/returns" className="transition-colors duration-150 hover:text-[#111827]">
                  Đổi trả &amp; Bảo vệ người mua
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#E5E7EB] pt-6 text-[13px] text-[#6B7280] sm:flex-row sm:items-center">
          <span>© 2026 CoVie Marketplace</span>
          <span>Thương mại khu dân cư tin cậy · TP. Hồ Chí Minh</span>
        </div>
      </div>
    </footer>
  );
}
