'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { clientApi, CovieMerchantSummary } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

interface MerchantCatalogRow {
  id: string;
  name: string;
  type: string;
  listingKind?: string;
  listingStatus?: string;
  moderationStatus?: string;
}

function SellerCatalogContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [items, setItems] = useState<MerchantCatalogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await clientApi<{ items?: MerchantCatalogRow[] }>(
      `/merchants/${merchant.id}/catalog-items?limit=40`
    );
    setItems(res.data?.items || []);
    setLoading(false);
  }, [merchant.id]);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: MerchantCatalogRow[] }>(
      `/merchants/${merchant.id}/catalog-items?limit=40`
    ).then((res) => {
      if (!active) return;
      setItems(res.data?.items || []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [merchant.id]);

  const toggleStatus = async (item: MerchantCatalogRow) => {
    setBusyId(item.id);
    const action = item.listingStatus === 'ACTIVE' ? 'pause' : 'activate';
    const res = await clientApi(`/merchants/${merchant.id}/catalog-items/${item.id}/${action}`, {
      method: 'POST',
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể đổi trạng thái mặt hàng.');
      return;
    }
    toast.success(action === 'pause' ? 'Đã tạm dừng hiển thị' : 'Đã mở bán lại mặt hàng');
    await load();
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
        Đang tải danh mục cửa hàng...
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
            <tr>
              <th className="px-5 py-3.5">Tên mặt hàng</th>
              <th className="px-5 py-3.5">Phân loại</th>
              <th className="px-5 py-3.5">Trạng thái</th>
              <th className="px-5 py-3.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {items.map((it) => (
              <tr key={it.id} className="hover:bg-[#F8FAFC]">
                <td className="px-5 py-4 font-semibold text-[#0F172A]">{it.name}</td>
                <td className="px-5 py-4 text-[#475569]">
                  {it.type} {it.listingKind ? `· ${it.listingKind}` : ''}
                </td>
                <td className="px-5 py-4">
                  <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                    {it.listingStatus || 'ACTIVE'}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <button
                    type="button"
                    disabled={busyId === it.id}
                    onClick={() => void toggleStatus(it)}
                    className="rounded-full border border-[#E2E8F0] px-3.5 py-1.5 text-[12px] font-semibold text-[#0F172A] hover:border-[#059669] hover:text-[#047857] disabled:opacity-50"
                  >
                    {it.listingStatus === 'ACTIVE' ? 'Tạm dừng' : 'Mở bán lại'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function SellerCatalogPage() {
  return (
    <SellerWorkspaceFrame
      title="Sản phẩm & Dịch vụ"
      subtitle="Quản lý trạng thái mở bán, sản phẩm chuẩn, đồ thanh lý và gói dịch vụ của cửa hàng."
    >
      {(merchant) => <SellerCatalogContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
