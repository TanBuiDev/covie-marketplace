'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardList, MapPin, Megaphone, Package } from 'lucide-react';
import { clientApi, CovieMerchantSummary } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

function SellerOverviewContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [counts, setCounts] = useState({
    orders: 0,
    catalog: 0,
    needs: 0,
    locations: 0,
    loading: true,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<{ items?: unknown[] }>(`/merchants/${merchant.id}/orders?limit=20`),
      clientApi<unknown[] | { items?: unknown[] }>(`/merchants/${merchant.id}/catalog-items`),
      clientApi<{ items?: unknown[] }>(`/merchants/${merchant.id}/need-requests?limit=20`),
      clientApi<unknown[] | { items?: unknown[] }>(`/merchants/${merchant.id}/locations`),
    ]).then(([oRes, cRes, nRes, lRes]) => {
      if (!active) return;
      const catList = Array.isArray(cRes.data) ? cRes.data : cRes.data?.items || [];
      const locList = Array.isArray(lRes.data) ? lRes.data : lRes.data?.items || [];
      setCounts({
        orders: oRes.data?.items?.length || 0,
        catalog: catList.length,
        needs: nRes.data?.items?.length || 0,
        locations: locList.length,
        loading: false,
      });
    });
    return () => {
      active = false;
    };
  }, [merchant.id]);

  const cards = [
    {
      label: 'Đơn hàng gần đây',
      value: counts.orders,
      href: '/seller/orders',
      icon: <ClipboardList className="h-5 w-5 text-[#059669]" />,
    },
    {
      label: 'Nhu cầu quanh bạn',
      value: counts.needs,
      href: '/seller/needs',
      icon: <Megaphone className="h-5 w-5 text-[#059669]" />,
    },
    {
      label: 'Mặt hàng đang quản lý',
      value: counts.catalog,
      href: '/seller/catalog',
      icon: <Package className="h-5 w-5 text-[#059669]" />,
    },
    {
      label: 'Chi nhánh hoạt động',
      value: counts.locations,
      href: '/seller/locations',
      icon: <MapPin className="h-5 w-5 text-[#059669]" />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="group rounded-2xl border border-[#E2E8F0] bg-white p-5 transition-colors hover:border-[#6EE7B7]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#475569]">{c.label}</span>
              {c.icon}
            </div>
            <div className="mt-3 text-[28px] font-bold tabular-nums text-[#0F172A]">
              {counts.loading ? '—' : c.value}
            </div>
            <div className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#047857] group-hover:underline">
              <span>Mở danh sách</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
          </Link>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <h2 className="text-[16px] font-bold text-[#0F172A]">Thao tác nhanh</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/seller/needs"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46]"
          >
            <Megaphone className="h-4 w-4" aria-hidden="true" />
            <span>Xem &amp; báo giá nhu cầu khách hàng</span>
          </Link>
          <Link
            href="/seller/orders"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <span>Xử lý đơn hàng mới</span>
          </Link>
          <Link
            href="/seller/inventory"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <span>Cập nhật tồn kho chi nhánh</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SellerHomePage() {
  return (
    <SellerWorkspaceFrame
      title="Tổng quan cửa hàng"
      subtitle="Theo dõi đơn hàng, nhu cầu mua quanh khu vực, danh mục và tồn kho theo dữ liệu trực tiếp."
    >
      {(merchant) => <SellerOverviewContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
