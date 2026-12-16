'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Minus, Plus, ShoppingBag, Store, Trash2 } from 'lucide-react';
import {
  formatVnd,
  getCartItemLineTotal,
  getCartItemUnitPrice,
  getCartSubtotal,
} from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

export default function CartPage() {
  const {
    user,
    isAuthLoading,
    carts,
    isMutatingCart,
    updateCartItemQuantity,
    removeCartItem,
  } = useStorefront();

  const grandTotal = carts.reduce((sum, cart) => sum + getCartSubtotal(cart), 0);

  return (
    <main id="main-content" className="mercur-container py-8">
      <h1 className="text-[30px] font-extrabold tracking-[-0.03em] text-[#111827]">
        Giỏ hàng của bạn
      </h1>

      {isAuthLoading ? (
        <div className="mt-8 rounded-2xl bg-[#F8F9FB] p-10 text-center text-[14px] text-[#6B7280]">
          Đang đồng bộ giỏ hàng từ CoVie...
        </div>
      ) : !user ? (
        <div className="mt-8 rounded-[22px] bg-[#F8F9FB] px-6 py-16 text-center">
          <ShoppingBag className="mx-auto mb-4 h-12 w-12 text-[#9CA3AF]" />
          <h2 className="text-[20px] font-bold text-[#111827]">Vui lòng đăng nhập để xem giỏ hàng</h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-[#6B7280]">
            Giỏ hàng CoVie được lưu theo từng cửa hàng và địa điểm phục vụ của tài khoản bạn.
          </p>
          <Link
            href="/login?next=/cart"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#111827] px-7 text-[14px] font-semibold text-white hover:bg-[#1F2937]"
          >
            <span>Đăng nhập ngay</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : carts.length === 0 ? (
        <div className="mt-8 rounded-[22px] bg-[#F8F9FB] px-6 py-16 text-center">
          <ShoppingBag className="mx-auto mb-4 h-12 w-12 text-[#9CA3AF]" />
          <h2 className="text-[20px] font-bold text-[#111827]">Chưa có sản phẩm nào trong giỏ</h2>
          <p className="mt-2 text-[14px] text-[#6B7280]">
            Khám phá hàng hóa và dịch vụ gần bạn ngay hôm nay.
          </p>
          <Link
            href="/categories"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-7 text-[14px] font-semibold text-white hover:bg-[#065F46]"
          >
            <span>Khám phá sản phẩm</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {carts.map((cart) => (
              <div key={cart.id} className="rounded-[22px] border border-[#E5E7EB] bg-white p-6">
                <div className="mb-4 flex items-center justify-between border-b border-[#F3F4F6] pb-3">
                  <div className="flex items-center gap-2.5 text-[15px] font-bold text-[#111827]">
                    <Store className="h-5 w-5 text-[#059669]" />
                    <span>{cart.merchantName || 'Cửa hàng CoVie'}</span>
                  </div>
                  {cart.locationName && (
                    <span className="text-[12px] text-[#6B7280]">{cart.locationName}</span>
                  )}
                </div>

                <ul className="divide-y divide-[#F3F4F6]">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-[15px] font-bold text-[#111827]">
                          {item.itemName || 'Sản phẩm'}
                        </h3>
                        {item.variantName && (
                          <p className="text-[13px] text-[#6B7280]">{item.variantName}</p>
                        )}
                        <p className="mt-1 text-[13px] text-[#4B5563]">
                          Đơn giá: {formatVnd(getCartItemUnitPrice(item))}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        {cart.cartType === 'SERVICE' ? (
                          <span className="rounded-full bg-[#F3F4F8] px-3 py-1.5 text-[12px] font-medium text-[#4B5563]">
                            1 gói
                          </span>
                        ) : (
                          <div className="inline-flex h-10 items-center rounded-full border border-[#E5E7EB] bg-[#F8F9FB]">
                            <button
                              type="button"
                              disabled={isMutatingCart || item.quantity <= 1}
                              onClick={() =>
                                updateCartItemQuantity(cart.id, item.id, item.quantity - 1, cart.version)
                              }
                              aria-label={`Giảm số lượng ${item.itemName || 'món'}`}
                              className="flex h-10 w-10 items-center justify-center text-[#111827] disabled:opacity-35"
                            >
                              <Minus className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <span className="w-8 text-center text-[14px] font-bold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={isMutatingCart}
                              onClick={() =>
                                updateCartItemQuantity(cart.id, item.id, item.quantity + 1, cart.version)
                              }
                              aria-label={`Tăng số lượng ${item.itemName || 'món'}`}
                              className="flex h-10 w-10 items-center justify-center text-[#111827] disabled:opacity-35"
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}

                        <div className="min-w-[100px] text-right text-[16px] font-extrabold tabular-nums text-[#111827]">
                          {formatVnd(getCartItemLineTotal(item))}
                        </div>

                        <button
                          type="button"
                          disabled={isMutatingCart}
                          onClick={() => removeCartItem(cart.id, item.id, cart.version)}
                          aria-label="Xóa khỏi giỏ"
                          className="rounded-full p-2 text-[#9CA3AF] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <aside className="rounded-[22px] border border-[#E5E7EB] bg-[#F8F9FB] p-6 lg:sticky lg:top-[136px] lg:col-span-4">
            <h2 className="text-[18px] font-bold text-[#111827]">Tóm tắt đơn hàng</h2>
            <div className="mt-4 space-y-2.5 text-[14px]">
              <div className="flex justify-between text-[#4B5563]">
                <span>Số giỏ cửa hàng</span>
                <span className="font-semibold text-[#111827]">{carts.length}</span>
              </div>
              <div className="flex justify-between text-[#4B5563]">
                <span>Phí giao hàng</span>
                <span className="text-[#6B7280]">Tính tại bước thanh toán</span>
              </div>
              <div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-[17px] font-extrabold text-[#111827]">
                <span>Tạm tính</span>
                <span>{formatVnd(grandTotal)}</span>
              </div>
            </div>

            <Link
              href="/checkout"
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#047857] text-[15px] font-semibold text-white transition-colors hover:bg-[#065F46]"
            >
              <span>Tiến hành thanh toán</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </aside>
        </div>
      )}
    </main>
  );
}
