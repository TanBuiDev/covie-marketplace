'use client';

import React, { useEffect, useState } from 'react';
import { clientApi, CovieCategory } from '@/lib/covie-api';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

export default function AdminCategoriesPage() {
  const [cats, setCats] = useState<CovieCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<CovieCategory[]>('/categories').then((res) => {
      if (!active) return;
      setCats(Array.isArray(res.data) ? res.data : []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminWorkspaceFrame title="Danh mục hệ thống" subtitle="Cây danh mục sản phẩm và dịch vụ hiện hành.">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải danh mục...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
              <tr>
                <th className="px-5 py-3.5">Tên danh mục</th>
                <th className="px-5 py-3.5">Slug</th>
                <th className="px-5 py-3.5">Loại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {cats.map((c) => (
                <tr key={c.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3.5 font-semibold text-[#0F172A]">{c.name}</td>
                  <td className="px-5 py-3.5 font-mono text-[12px] text-[#475569]">{c.slug}</td>
                  <td className="px-5 py-3.5 text-[#475569]">{c.catalogType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
