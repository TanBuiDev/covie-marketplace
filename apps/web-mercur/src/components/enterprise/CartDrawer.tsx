'use client';

import React from 'react';
import Link from 'next/link';
import { Minus, Plus, RefreshCw, ShoppingBag, Store, Trash2 } from 'lucide-react';
import {
  formatVnd,
  getCartItemLineTotal,
  getCartSubtotal,
} from '@/lib/covie-api';
import { AccessibleDialog } from './AccessibleDialog';
import { useStorefront } from './StorefrontContext';

export function CartDrawer() {
  const {
    user,
    isAuthLoading,
    carts,
    isCartOpen,
    isMutatingCart,
    cartError,
    closeCart,
    refreshCarts,
    updateCartItemQuantity,
    removeCartItem,
  } = useStorefront();

  const grandTotal = carts.reduce((sum, cart) => sum + getCartSubtotal(cart), 0);

  const footer =
    user && carts.length > 0 ? (
      <>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[14px] font-medium text-[#4B5563]">Tạm tính</span>
          <span className="text-[18px] font-bold tabular-nums text-[#111827]">
            {formatVnd(grandTotal)}
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href="/checkout"
            onClick={closeCart}
            className="flex h-11 w-full items-center justify-center rounded-full bg-[#F5A600] text-[14px] font-semibold text-[#111827] transition-colors duration-150 hover:bg-[#E09600]"
          >
            Tiến hành thanh toán
          </Link>
          <Link
            href="/cart"
            onClick={closeCart}
            className="flex h-10 w-full items-center justify-center rounded-full border border-[#D1D5DB] bg-white text-[13px] font-semibold text-[#111827] transition-colors duration-150 hover:bg-[#F3F4F6]"
          >
            Xem chi tiết giỏ hàng
          </Link>
        </div>
      </>
    ) : undefined;

  return (
    <AccessibleDialog
      open={isCartOpen}
      onClose={closeCart}
      title="Giỏ hàng của bạn"
      icon={<ShoppingBag className="h-5 w-5 text-[#111827]" aria-hidden="true" />}
      testId="enterprise-cart-drawer"
      footer={footer}
    >
      {cartError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
        >
          <span>{cartError}</span>
          <button
            type="button"
            onClick={() => void refreshCarts()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-100"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      )}

      {isAuthLoading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-24 animate-pulse rounded-2xl bg-[#F3F4F8]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#F3F4F8]" />
        </div>
      ) : !user ? (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-[#F8F9FB] px-6 py-12 text-center">
          <ShoppingBag className="mb-3 h-10 w-10 text-[#9CA3AF]" aria-hidden="true" />
          <h3 className="text-[16px] font-bold text-[#111827]">Đăng nhập để quản lý giỏ hàng</h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#6B7280]">
            Giỏ hàng được lưu theo tài khoản CoVie để giữ tồn kho và tính phí giao hàng chính xác theo khu vực.
          </p>
          <Link
            href="/login?next=/cart"
            onClick={closeCart}
            className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-[#111827] px-6 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#1F2937]"
          >
            Đăng nhập ngay
          </Link>
        </div>
      ) : carts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-[#F8F9FB] px-6 py-12 text-center">
          <ShoppingBag className="mb-3 h-10 w-10 text-[#9CA3AF]" aria-hidden="true" />
          <h3 className="text-[16px] font-bold text-[#111827]">Giỏ hàng đang trống</h3>
          <p className="mt-1.5 text-[13px] text-[#6B7280]">
            Khám phá thực phẩm tươi, đồ thanh lý và dịch vụ uy tín gần khu vực của bạn.
          </p>
          <Link
            href="/categories"
            onClick={closeCart}
            className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-[#F5A600] px-6 text-[14px] font-semibold text-[#111827] transition-colors duration-150 hover:bg-[#E09600]"
          >
            Khám phá sản phẩm
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {carts.map((cart) => (
            <div key={cart.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#F3F4F6] pb-2.5 text-[13px] font-semibold text-[#111827]">
                <span className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
                  <span>{cart.merchantName || (cart.cartType === 'SERVICE' ? 'Giỏ dịch vụ CoVie' : 'Giỏ cửa hàng CoVie')}</span>
                </span>
                {cart.cartType && (
                  <span className="rounded-md bg-[#F3F4F8] px-2 py-0.5 text-[11px] font-semibold text-[#4B5563]">
                    {cart.cartType === 'SERVICE' ? 'Dịch vụ' : 'Sản phẩm'}
                  </span>
                )}
              </div>
              <ul className="divide-y divide-[#F3F4F6]">
                {cart.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[#111827]">
                        {item.itemName || 'Sản phẩm'}
                      </p>
                      {item.variantName && (
                        <p className="text-[12px] text-[#6B7280]">{item.variantName}</p>
                      )}
                      <p className="mt-1 text-[14px] font-bold tabular-nums text-[#111827]">
                        {formatVnd(getCartItemLineTotal(item))}
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        {cart.cartType === 'SERVICE' ? (
                          <span className="rounded-full bg-[#F3F4F8] px-3 py-1 text-[12px] font-medium text-[#4B5563]">
                            Số lượng: 1 gói
                          </span>
                        ) : (
                          <div className="inline-flex h-8 items-center rounded-full border border-[#E5E7EB] bg-[#F8F9FB]">
                            <button
                              type="button"
                              disabled={isMutatingCart || item.quantity <= 1}
                              onClick={() =>
                                updateCartItemQuantity(cart.id, item.id, item.quantity - 1, cart.version)
                              }
                              aria-label={`Giảm số lượng ${item.itemName || 'món'}`}
                              className="flex h-8 w-8 items-center justify-center text-[#111827] disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="w-6 text-center text-[13px] font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={isMutatingCart}
                              onClick={() =>
                                updateCartItemQuantity(cart.id, item.id, item.quantity + 1, cart.version)
                              }
                              aria-label={`Tăng số lượng ${item.itemName || 'món'}`}
                              className="flex h-8 w-8 items-center justify-center text-[#111827] disabled:opacity-35"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={isMutatingCart}
                          onClick={() => removeCartItem(cart.id, item.id, cart.version)}
                          aria-label={`Xóa ${item.itemName || 'món'} khỏi giỏ`}
                          className="rounded-full p-1.5 text-[#9CA3AF] transition-colors duration-150 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </AccessibleDialog>
  );
}
