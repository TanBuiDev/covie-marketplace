'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

interface AdminUserRow {
  id: string;
  displayName?: string;
  email?: string;
  accountStatus?: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await clientApi<{ items?: AdminUserRow[] } | AdminUserRow[]>('/admin/users?limit=40');
    setUsers(Array.isArray(res.data) ? res.data : res.data?.items || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<{ items?: AdminUserRow[] } | AdminUserRow[]>('/admin/users?limit=40').then((res) => {
      if (!active) return;
      setUsers(Array.isArray(res.data) ? res.data : res.data?.items || []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleSuspend = async (u: AdminUserRow) => {
    setBusyId(u.id);
    const isSuspended = u.accountStatus === 'SUSPENDED';
    const res = await clientApi(`/admin/users/${u.id}/${isSuspended ? 'restore' : 'suspend'}`, {
      method: 'POST',
      body: { reason: 'Cập nhật từ bảng quản trị CoVie' },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể thay đổi trạng thái tài khoản.');
      return;
    }
    toast.success(isSuspended ? 'Đã khôi phục tài khoản' : 'Đã tạm khóa tài khoản');
    await load();
  };

  return (
    <AdminWorkspaceFrame title="Quản lý người dùng" subtitle="Danh bạ người dùng và trạng thái tài khoản hệ thống.">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải danh sách người dùng...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-semibold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-5 py-3.5">Tên hiển thị</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5">Trạng thái</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                      {u.displayName || 'Người dùng'}
                    </td>
                    <td className="px-5 py-3.5 text-[#475569]">{u.email || u.id}</td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                        {u.accountStatus || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => void toggleSuspend(u)}
                        className="rounded-full border border-[#E2E8F0] px-3 py-1 text-[12px] font-semibold text-[#0F172A] hover:border-[#059669] hover:text-[#047857] disabled:opacity-50"
                      >
                        {u.accountStatus === 'SUSPENDED' ? 'Khôi phục' : 'Tạm khóa'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
