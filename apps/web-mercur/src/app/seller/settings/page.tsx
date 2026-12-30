'use client';

import {ShowcaseEditor} from '@/components/seller-core/showcase-editor'
import React, { useEffect, useState } from 'react';

import { ArrowPath } from '@medusajs/icons';
import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { ContactEditor, type Contact as MerchantContactRow } from '@/components/seller-core/contact-editor';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SectionRow,
  SingleColumnPage,
  TwoColumnPage
} from '@/components/seller-core/page-layouts';
import { sellerApi } from '@/components/seller-core/seller-api';
import { useSeller } from '@/components/seller-core/seller-context';
import { formatMerchantRoleVi, formatMerchantStatusVi } from '@/lib/order-status';

interface MerchantDetailPayload {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  status: string;
  version: number;
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/settings/store/store-detail-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) — S65, S67, S70, S71.
 */
export default function SellerSettingsPage() {
  const { activeMerchant, scopeVersion, refreshMerchants, user } = useSeller();
  const [detail, setDetail] = useState<MerchantDetailPayload | null>(null);
  const [contactError, setContactError] = useState(false);
  const [contacts, setContacts] = useState<MerchantContactRow[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      sellerApi<MerchantDetailPayload>(activeMerchant.id, '', { signal: controller.signal }),
      sellerApi<MerchantContactRow[]>(activeMerchant.id, '/contacts', { signal: controller.signal })
    ]).then(([mRes, cRes]) => {
      if (controller.signal.aborted) return;
      if (mRes.ok && mRes.data) {
        setDetail(mRes.data);
        setName(mRes.data.name || '');
        setDescription(mRes.data.description || '');
      }
      setContactError(!cRes.ok);
      setContacts(cRes.ok && Array.isArray(cRes.data) ? cRes.data : []);
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    const res = await sellerApi<MerchantDetailPayload>(activeMerchant.id, '', {
      method: 'PATCH',
      headers: { 'If-Match': `"v${detail.version}"` },
      body: { name: name.trim(), description: description.trim() }
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || `Không thể cập nhật hồ sơ cửa hàng (${res.status})`);
      return;
    }
    toast.success('Đã cập nhật hồ sơ cửa hàng.');
    await refreshMerchants();
    setRefreshTick(t => t + 1);
  };

  return (
    <SingleColumnPage>
      <div
        data-testid="seller-settings-page"
        className="flex flex-col gap-y-3"
      >
        <MercurPageHeader
          title="Cài đặt cửa hàng"
          subtitle="Quản lý tên hiển thị, mô tả thương hiệu, kênh liên hệ công khai và liên kết tài khoản bảo mật."
          actions={
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshTick(t => t + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          }
        />

        <TwoColumnPage>
          <TwoColumnPage.Main>
            {detail?.id===activeMerchant.id&&!loading&&<MercurContainer><ShowcaseEditor key={detail.id} version={detail.version} id={detail.id} name={detail.name} onSaved={version=>setDetail({...detail,version})}/></MercurContainer>}
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Hồ sơ cửa hàng
                </h2>
              </div>
              {loading ? (
                <p className="p-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                  Đang tải hồ sơ cửa hàng...
                </p>
              ) : (
                <form
                  onSubmit={e => void handleSave(e)}
                  className="space-y-4 p-6"
                >
                  <div>
                    <label
                      htmlFor="store-name"
                      className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]"
                    >
                      Tên cửa hàng
                    </label>
                    <input
                      id="store-name"
                      required
                      maxLength={180}
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="store-desc"
                      className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]"
                    >
                      Giới thiệu cửa hàng
                    </label>
                    <textarea
                      id="store-desc"
                      rows={4}
                      maxLength={5000}
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] p-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    data-testid="seller-settings-save-btn"
                    className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu hồ sơ cửa hàng'}
                  </button>
                </form>
              )}
            </MercurContainer>

            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Điện thoại, Zalo và Messenger ({contacts.length})
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                {contactError ? (
                  <p className="p-5">Không tải được liên hệ. Kiểm tra quyền quản lý cửa hàng.</p>
                ) : (
                  <ContactEditor
                    key={activeMerchant.id}
                    merchant={activeMerchant.id}
                    rows={contacts}
                    refresh={() => setRefreshTick(t => t + 1)}
                  />
                )}
              </div>
            </MercurContainer>
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Thông tin định danh &amp; Bảo mật
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                <SectionRow
                  title="Slug"
                  value={detail?.slug || activeMerchant.slug}
                />
                <SectionRow
                  title="Trạng thái"
                  value={(() => {
                    const st = formatMerchantStatusVi(detail?.status || activeMerchant.status);
                    return <MercurBadge tone={st.mercurTone}>{st.label}</MercurBadge>;
                  })()}
                />
                <SectionRow
                  title="Tài khoản đăng nhập"
                  value={user.email || '—'}
                />
                <SectionRow
                  title="Vai trò tại cửa hàng"
                  value={formatMerchantRoleVi(activeMerchant.currentUserRole)}
                />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[var(--ms-border-base)] px-6 py-4 text-[12px]">
                <Link
                  href="/seller/team"
                  className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 font-medium text-[var(--ms-fg-base)]"
                >
                  Quản lý nhân sự
                </Link>
                <Link
                  href="/account"
                  className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 font-medium text-[var(--ms-fg-base)]"
                >
                  Hồ sơ &amp; Bảo mật cá nhân
                </Link>
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
