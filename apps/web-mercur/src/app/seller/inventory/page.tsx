'use client';

import React, { useEffect, useState } from 'react';
import { clientApi, CovieMerchantSummary } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

interface InventoryRow {
  locationVariantId?: string;
  itemName?: string;
  variantName?: string;
  locationName?: string;
  stockOnHand?: number;
  reservedQuantity?: number;
  availableQuantity?: number;
  version?: number;
}

function SellerInventoryContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: InventoryRow[] } | InventoryRow[]>(
      `/merchants/${merchant.id}/inventory?limit=40`
    ).then((res) => {
      if (!active) return;
      const list = Array.isArray(res.data) ? res.data : res.data?.items || [];
      setRows(list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [merchant.id]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
        Đang tải tồn kho theo chi nhánh...
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
            <tr>
              <th className="px-5 py-3.5">Mặt hàng / Biến thể</th>
              <th className="px-5 py-3.5">Chi nhánh</th>
              <th className="px-5 py-3.5 text-right">Tồn thực tế</th>
              <th className="px-5 py-3.5 text-right">Đang giữ chỗ</th>
              <th className="px-5 py-3.5 text-right">Khả dụng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {rows.map((r, i) => (
              <tr key={r.locationVariantId || i} className="hover:bg-[#F8FAFC]">
                <td className="px-5 py-4 font-semibold text-[#0F172A]">
                  {r.itemName || 'Sản phẩm'}{' '}
                  {r.variantName ? <span className="text-[#64748B]">· {r.variantName}</span> : null}
                </td>
                <td className="px-5 py-4 text-[#475569]">{r.locationName || 'Chi nhánh chính'}</td>
                <td className="px-5 py-4 text-right tabular-nums text-[#0F172A]">
                  {r.stockOnHand ?? '—'}
                </td>
                <td className="px-5 py-4 text-right tabular-nums text-[#B45309]">
                  {r.reservedQuantity ?? 0}
                </td>
                <td className="px-5 py-4 text-right font-bold tabular-nums text-[#047857]">
                  {r.availableQuantity ??
                    (r.stockOnHand != null ? r.stockOnHand - (r.reservedQuantity || 0) : '—')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function SellerInventoryPage() {
  return (
    <SellerWorkspaceFrame
      title="Tồn kho theo chi nhánh"
      subtitle="Theo dõi số lượng tồn kho, số lượng đang giữ cho đơn hàng và khả dụng tại từng điểm bán."
    >
      {(merchant) => <SellerInventoryContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
