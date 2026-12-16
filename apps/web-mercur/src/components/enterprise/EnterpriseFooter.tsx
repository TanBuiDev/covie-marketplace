import React from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function EnterpriseFooter() {
  return (
    <footer className="mt-16 border-t border-[#E2E8F0] bg-[#F8FAFC]">
      <div className="mercur-container py-14">
        <div className="mb-10 flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-8 sm:flex-row sm:items-center">
          <Link href="/" aria-label="CoVie — Trang chủ" className="inline-flex flex-col items-start py-1">
            <BrandLogo variant="full" size="md" decorative />
            <span className="mt-1.5 text-[12px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Chợ Việt quanh bạn
            </span>
          </Link>
          <p className="max-w-md text-[13px] leading-relaxed text-[#475569]">
            Chợ Việt hiện đại — khám phá và giao dịch sản phẩm tươi sạch, đồ thanh lý chọn lọc và
            dịch vụ tận nơi cùng các cửa hàng địa phương đã xác minh quanh bạn.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div>
            <h3 className="mb-4 text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
              Mua sắm quanh bạn
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#475569]">
              <li>
                <Link href="/categories" className="transition-colors hover:text-[#047857]">
                  Tất cả mặt hàng
                </Link>
              </li>
              <li>
                <Link href="/categories?type=PRODUCT" className="transition-colors hover:text-[#047857]">
                  Thực phẩm &amp; Hàng hóa
                </Link>
              </li>
              <li>
                <Link href="/categories?type=SERVICE" className="transition-colors hover:text-[#047857]">
                  Dịch vụ tận nơi
                </Link>
              </li>
              <li>
                <Link href="/categories?listingKind=RESALE" className="transition-colors hover:text-[#047857]">
                  Đồ thanh lý chọn lọc
                </Link>
              </li>
              <li>
                <Link href="/needs" className="transition-colors hover:text-[#047857]">
                  Đăng nhu cầu tìm mua
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
              Hỗ trợ khách hàng
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#475569]">
              <li>
                <Link href="/orders" className="transition-colors hover:text-[#047857]">
                  Theo dõi đơn hàng
                </Link>
              </li>
              <li>
                <Link href="/cart" className="transition-colors hover:text-[#047857]">
                  Giỏ hàng của bạn
                </Link>
              </li>
              <li>
                <Link href="/account" className="transition-colors hover:text-[#047857]">
                  Tài khoản &amp; Sổ địa chỉ
                </Link>
              </li>
              <li>
                <Link href="/policies/returns" className="transition-colors hover:text-[#047857]">
                  Đổi trả &amp; Bảo vệ người mua
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
              Dành cho đối tác
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#475569]">
              <li>
                <Link href="/partner" className="transition-colors hover:text-[#047857]">
                  Mở gian hàng trên CoVie
                </Link>
              </li>
              <li>
                <Link href="/seller" className="transition-colors hover:text-[#047857]">
                  Kênh người bán
                </Link>
              </li>
              <li>
                <Link href="/policies/verification" className="transition-colors hover:text-[#047857]">
                  Tiêu chuẩn xác minh cửa hàng
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-[#047857]">
                  Đăng nhập tài khoản
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
              Pháp lý &amp; An toàn
            </h3>
            <ul className="space-y-2.5 text-[14px] text-[#475569]">
              <li>
                <Link href="/policies/terms" className="transition-colors hover:text-[#047857]">
                  Điều khoản sử dụng
                </Link>
              </li>
              <li>
                <Link href="/policies/privacy" className="transition-colors hover:text-[#047857]">
                  Chính sách bảo mật
                </Link>
              </li>
              <li>
                <Link href="/policies/returns" className="transition-colors hover:text-[#047857]">
                  Quy trình giải quyết tranh chấp
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[#E2E8F0] pt-6 text-[12px] text-[#475569] sm:flex-row">
          <p>© {new Date().getFullYear()} CoVie — Chợ Việt quanh bạn. Bảo lưu mọi quyền.</p>
          <p>Kết nối giao thương địa phương an toàn, minh bạch và gần gũi.</p>
        </div>
      </div>
    </footer>
  );
}
