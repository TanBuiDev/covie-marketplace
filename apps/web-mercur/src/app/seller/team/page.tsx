'use client';

import React, { useEffect, useState } from 'react';
import { ArrowPath, Users } from '@medusajs/icons';
import { toast } from '@/lib/notifications';
import { formatMerchantRoleVi } from '@/lib/order-status';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface MerchantMemberRow {
  id: string;
  userId: string;
  email: string;
  role: 'OWNER' | 'MANAGER' | 'STAFF' | string;
  status: string;
  version: number;
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/settings/team/team-list-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) wired to MerchantMemberController (S66).
 */
export default function SellerTeamPage() {
  const { activeMerchant, scopeVersion, can } = useSeller();
  const [members, setMembers] = useState<MerchantMemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MANAGER' | 'STAFF'>('STAFF');
  const [submitting, setSubmitting] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    sellerApi<MerchantMemberRow[]>(activeMerchant.id, '/members', {
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(res.error || `Không thể tải danh sách nhân sự (HTTP ${res.status})`);
        setMembers([]);
      } else {
        setError(null);
        setMembers(Array.isArray(res.data) ? res.data : []);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setSubmitting(true);
    const res = await sellerApi(activeMerchant.id, '/members', {
      method: 'POST',
      body: { email: inviteEmail.trim(), role: inviteRole },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || `Không thể thêm thành viên (${res.status})`);
      return;
    }
    toast.success('Đã thêm nhân sự vào cửa hàng.');
    setInviteEmail('');
    setRefreshTick((t) => t + 1);
  };

  const handleRevoke = async (member: MerchantMemberRow) => {
    const res = await sellerApi(activeMerchant.id, `/members/${member.id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(res.error || `Không thể thu hồi quyền (${res.status})`);
      return;
    }
    toast.success(`Đã thu hồi quyền của ${member.email}.`);
    setRefreshTick((t) => t + 1);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-team-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Nhân sự &amp; Phân quyền cửa hàng"
          subtitle="Quản lý vai trò Chủ cửa hàng (OWNER), Quản lý (MANAGER) và Nhân viên chi nhánh (STAFF) theo MerchantAccessPolicy (S66)."
          badge={<MercurBadge tone="neutral">{members.length} thành viên</MercurBadge>}
          actions={
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          }
        />

        {can('MANAGE_MEMBERS') && (
          <MercurContainer>
            <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
              <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                Thêm thành viên theo email tài khoản CoVie
              </h2>
            </div>
            <form onSubmit={(e) => void handleAddMember(e)} className="flex flex-wrap items-end gap-3 p-6">
              <div className="min-w-[240px] flex-1">
                <label htmlFor="team-email" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Email người dùng đã đăng ký CoVie
                </label>
                <input
                  id="team-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nhanvien@example.com"
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <div>
                <label htmlFor="team-role" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Vai trò
                </label>
                <select
                  id="team-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'MANAGER' | 'STAFF')}
                  className="mt-1 h-9 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                >
                  <option value="STAFF">Nhân viên (STAFF)</option>
                  <option value="MANAGER">Quản lý (MANAGER)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[13px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
              >
                {submitting ? 'Đang thêm...' : 'Thêm nhân sự'}
              </button>
            </form>
          </MercurContainer>
        )}

        <MercurContainer>
          {error ? (
            <div className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">{error}</div>
          ) : loading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải danh sách nhân sự...
            </div>
          ) : members.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              <Users className="mx-auto mb-2 size-6" />
              Chưa có thành viên nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] text-[11px] font-medium uppercase tracking-wide text-[var(--ms-fg-muted)]">
                    <th className="px-5 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Vai trò</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-border-base)]">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-[var(--ms-bg-base-hover)]">
                      <td className="px-5 py-3 font-medium text-[var(--ms-fg-base)]">{m.email}</td>
                      <td className="px-4 py-3">
                        <MercurBadge tone={m.role === 'OWNER' ? 'green' : m.role === 'MANAGER' ? 'blue' : 'neutral'}>
                          {formatMerchantRoleVi(m.role)}
                        </MercurBadge>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-[var(--ms-fg-subtle)]">
                        {m.status === 'ACTIVE'
                          ? 'Đang hoạt động'
                          : m.status === 'INVITED'
                            ? 'Đã gửi lời mời'
                            : m.status === 'REVOKED'
                              ? 'Đã thu hồi'
                              : 'Chưa xác định'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {can('MANAGE_MEMBERS') && m.role !== 'OWNER' ? (
                          <button
                            type="button"
                            onClick={() => void handleRevoke(m)}
                            className="text-[12px] font-medium text-[var(--ms-fg-error)] hover:underline"
                          >
                            Thu hồi quyền
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--ms-fg-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </MercurContainer>
      </div>
    </SingleColumnPage>
  );
}
