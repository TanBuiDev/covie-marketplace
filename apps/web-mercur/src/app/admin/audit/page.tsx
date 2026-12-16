'use client';

import React, { useEffect, useState } from 'react';
import { clientApi } from '@/lib/covie-api';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

interface AuditRow {
  id: string;
  action?: string;
  entityType?: string;
  actorEmail?: string;
  createdAt?: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: AuditRow[] } | AuditRow[]>('/admin/audit-logs?limit=30').then((res) => {
      if (!active) return;
      setLogs(Array.isArray(res.data) ? res.data : res.data?.items || []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminWorkspaceFrame title="Nhật ký kiểm toán" subtitle="Lịch sử thao tác quản trị trên nền tảng CoVie.">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải nhật ký hệ thống...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
              <tr>
                <th className="px-5 py-3.5">Hành động</th>
                <th className="px-5 py-3.5">Đối tượng</th>
                <th className="px-5 py-3.5">Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3.5 font-mono text-[12px] font-semibold text-[#0F172A]">
                    {l.action || 'EVENT'}
                  </td>
                  <td className="px-5 py-3.5 text-[#475569]">{l.entityType || '—'}</td>
                  <td className="px-5 py-3.5 text-[12px] text-[#64748B]">
                    {l.createdAt ? new Date(l.createdAt).toLocaleString('vi-VN') : '—'}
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
