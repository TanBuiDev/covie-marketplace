'use client';

import React, { useEffect, useState } from 'react';
import { clientApi, CovieLocationArea } from '@/lib/covie-api';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

export default function AdminLocationsPage() {
  const [areas, setAreas] = useState<CovieLocationArea[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<CovieLocationArea[] | { items?: CovieLocationArea[] }>('/admin/location-areas').then(
      (res) => {
        if (!active) return;
        setAreas(Array.isArray(res.data) ? res.data : res.data?.items || []);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminWorkspaceFrame title="Địa bàn & Khu vực phủ sóng" subtitle="Quản lý cấu trúc khu dân cư, phân khu và phường/xã.">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải cây địa bàn...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
              <tr>
                <th className="px-5 py-3.5">Tên khu vực</th>
                <th className="px-5 py-3.5">Cấp địa bàn</th>
                <th className="px-5 py-3.5">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {areas.map((a) => (
                <tr key={a.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3.5 font-semibold text-[#0F172A]">{a.name}</td>
                  <td className="px-5 py-3.5 text-[#475569]">{a.areaType}</td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
