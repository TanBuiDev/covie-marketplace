'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

interface AdminMerchantRow {
  id: string;
  name: string;
  slug?: string;
  status?: string;
  merchantStatus?: string;
}

export default function AdminMerchantsPage() {
  const [merchants, setMerchants] = useState<AdminMerchantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await clientApi<{ items?: AdminMerchantRow[] } | AdminMerchantRow[]>(
      '/admin/merchants?limit=40'
    );
    setMerchants(Array.isArray(res.data) ? res.data : res.data?.items || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: AdminMerchantRow[] } | AdminMerchantRow[]>('/admin/merchants?limit=40').then(
      (res) => {
        if (!active) return;
        setMerchants(Array.isArray(res.data) ? res.data : res.data?.items || []);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const toggleStatus = async (m: AdminMerchantRow) => {
    setBusyId(m.id);
    const st = m.status || m.merchantStatus;
    const isSuspended = st === 'SUSPENDED';
    const res = await clientApi(`/admin/merchants/${m.id}/${isSuspended ? 'restore' : 'suspend'}`, {
      method: 'POST',
      body: { reason: 'Cập nhật từ bảng quản trị CoVie' },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể cập nhật trạng thái cửa hàng.');
      return;
    }
    toast.success(isSuspended ? 'Đã khôi phục cửa hàng' : 'Đã tạm ngưng cửa hàng');
    await load();
  };

  return (
    <AdminWorkspaceFrame title="Quản lý cửa hàng" subtitle="Danh sách đối tác bán hàng và nhà cung cấp dịch vụ trên CoVie.">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải danh sách cửa hàng...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-5 py-3.5">Tên cửa hàng</th>
                  <th className="px-5 py-3.5">Trạng thái</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {merchants.map((m) => {
                  const st = m.status || m.merchantStatus || 'ACTIVE';
                  return (
                    <tr key={m.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                        <Link href={`/sellers/${m.id}`} className="hover:text-[#047857] hover:underline">
                          {m.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                          {st}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => void toggleStatus(m)}
                          className="rounded-full border border-[#E2E8F0] px-3 py-1 text-[12px] font-semibold text-[#0F172A] hover:border-[#059669] hover:text-[#047857] disabled:opacity-50"
                        >
                          {st === 'SUSPENDED' ? 'Khôi phục' : 'Tạm ngưng'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
