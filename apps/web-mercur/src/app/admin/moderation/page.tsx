'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { AdminWorkspaceFrame } from '@/components/workspace/AdminWorkspaceFrame';

interface ModerationCase {
  id: string;
  caseType?: string;
  caseStatus?: string;
  status?: string;
  targetType?: string;
  reasonCode?: string;
  openedAt?: string;
}

type ModerationPagePayload =
  | { content?: ModerationCase[]; items?: ModerationCase[] }
  | ModerationCase[];

function extractCases(data: ModerationPagePayload | null): ModerationCase[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.content || data.items || [];
}

export default function AdminModerationPage() {
  const { isAdmin } = useStorefront();
  const [cases, setCases] = useState<ModerationCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await clientApi<ModerationPagePayload>('/admin/moderation-cases?page=0&size=30');
    setCases(extractCases(res.data));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    clientApi<ModerationPagePayload>('/admin/moderation-cases?page=0&size=30').then((res) => {
      if (!active) return;
      setCases(extractCases(res.data));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const act = async (id: string, action: 'approve' | 'reject' | 'close') => {
    setBusyId(id);
    const res = await clientApi(`/admin/moderation-cases/${id}/${action}`, {
      method: 'POST',
      body: { note: 'Xử lý từ bảng kiểm duyệt CoVie' },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || 'Không thể xử lý hồ sơ kiểm duyệt.');
      return;
    }
    toast.success('Đã cập nhật hồ sơ kiểm duyệt');
    await load();
  };

  return (
    <AdminWorkspaceFrame
      title="Hàng đợi kiểm duyệt"
      subtitle="Xem xét báo cáo người dùng và nội dung cần phê duyệt trên sàn CoVie."
    >
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải hồ sơ kiểm duyệt...
        </div>
      ) : cases.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Không có hồ sơ kiểm duyệt nào.
        </div>
      ) : (
        <div className="space-y-3" data-testid="admin-moderation-list">
          {cases.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-bold text-[#0F172A]">
                    {c.targetType || 'Mục báo cáo'} · {c.reasonCode || c.caseType}
                  </span>
                  <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                    {c.caseStatus || c.status || 'OPEN'}
                  </span>
                </div>
                {c.openedAt && (
                  <p className="mt-1 text-[12px] text-[#64748B]">
                    Mở lúc {new Date(c.openedAt).toLocaleString('vi-VN')}
                  </p>
                )}
              </div>

              {(c.caseStatus || c.status) === 'OPEN' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => void act(c.id, 'close')}
                    className="rounded-full border border-[#E2E8F0] px-3.5 py-1.5 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Đóng hồ sơ
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AdminWorkspaceFrame>
  );
}
