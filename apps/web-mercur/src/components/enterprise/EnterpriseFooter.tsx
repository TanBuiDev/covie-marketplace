import React from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function EnterpriseFooter() {
  return (
    <footer className="mt-16 border-t border-[#DEDAD1] bg-[#F3EFE7]">
      <div className="mercur-container py-14">
        <div className="mb-10 flex flex-col justify-between gap-4 border-b border-[#DEDAD1] pb-8 sm:flex-row sm:items-center">
          <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex flex-col items-start py-1">
            <BrandLogo variant="full" size="md" decorative />
            <span className="mt-1.5 text-[12px] font-medium text-[#555C54]">
              Chợ Việt quanh bạn
            </span>
          </Link>
          <p className="max-w-md text-[13px] leading-relaxed text-[#555C54]">
            Chợ Việt hiện đại — khám phá sản phẩm tươi sạch, đồ thanh lý chọn lọc và
            dịch vụ tận nơi cùng các cửa hàng địa phương quanh bạn.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div>
            <h3 className="mb-4 text-[13px] font-semibold text-[#252824]">
              Mua sắm quanh bạn
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#555C54]">
              <li>
                <Link href="/categories" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Tất cả mặt hàng
                </Link>
              </li>
              <li>
                <Link href="/categories?type=PRODUCT" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Thực phẩm &amp; Hàng hóa
                </Link>
              </li>
              <li>
                <Link href="/categories?type=SERVICE" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Dịch vụ tận nơi
                </Link>
              </li>
              <li>
                <Link href="/categories?listingKind=RESALE" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Đồ thanh lý chọn lọc
                </Link>
              </li>
              <li>
                <Link href="/needs" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Đăng nhu cầu tìm mua
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[13px] font-semibold text-[#252824]">
              Hỗ trợ khách hàng
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#555C54]">
              <li>
                <Link href="/orders" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Theo dõi đơn hàng
                </Link>
              </li>
              <li>
                <Link href="/cart" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Giỏ hàng của bạn
                </Link>
              </li>
              <li>
                <Link href="/account" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Tài khoản &amp; Sổ địa chỉ
                </Link>
              </li>
              <li>
                <Link href="/policies/returns" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Đổi trả &amp; Bảo vệ người mua
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[13px] font-semibold text-[#252824]">
              Dành cho đối tác
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#555C54]">
              <li>
                <Link href="/partner" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Mở gian hàng trên CoVie
                </Link>
              </li>
              <li>
                <Link href="/seller" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Kênh người bán
                </Link>
              </li>
              <li>
                <Link href="/policies/verification" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Tiêu chuẩn xác minh cửa hàng
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Đăng nhập tài khoản
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[13px] font-semibold text-[#252824]">
              Pháp lý &amp; An toàn
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#555C54]">
              <li>
                <Link href="/policies/terms" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Điều khoản sử dụng
                </Link>
              </li>
              <li>
                <Link href="/policies/privacy" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Chính sách bảo mật
                </Link>
              </li>
              <li>
                <Link href="/policies/returns" className="transition-colors hover:text-[#047857] hover:underline underline-offset-4">
                  Quy trình giải quyết tranh chấp
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[#DEDAD1] pt-6 text-[12px] text-[#555C54] sm:flex-row">
          <p>© {new Date().getFullYear()} CoVie — Chợ Việt quanh bạn. Bảo lưu mọi quyền.</p>
          <p id="catalog-data-disclosure">Bản trải nghiệm CoVie · Tồn kho và đánh giá có dữ liệu mô phỏng. Không thực hiện giao dịch thật.</p>
        </div>
      </div>
    </footer>
  );
}
