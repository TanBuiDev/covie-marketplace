'use client';

import React, { use, useCallback, useEffect, useState } from 'react';

import { ArrowLeft, ArrowPath, ArrowUpRightOnBox, ExclamationCircle } from '@medusajs/icons';
import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { CatalogFields, field, readFields, type Attribute } from '@/components/seller-core/catalog-fields';
import {
  CatalogMediaUploader,
  type UploadedCatalogMedia
} from '@/components/seller-core/catalog-media-uploader';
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
import { formatListingStatusVi, formatModerationStatusVi } from '@/lib/order-status';

interface CatalogDetailPayload {
  id: string;
  type: string;
  listingKind: string;
  categoryId: string;
  attributes: Attribute[];
  tags: string[];
  name: string;
  description?: string;
  listingStatus: string;
  moderationStatus?: string;
  moderationReasonCode?: string;
  version: number;
  allowedActions: string[];
  media?: Array<{
    id: string;
    url?: string;
    status?: string;
    sortOrder?: number;
  }>;
  variants: Array<{
    id: string;
    allowedActions: string[];
    sku?: string;
    name: string;
    defaultVariant: boolean;
    status: string;
    version: number;
  }>;
  locationOffers: Array<{
    id: string;
    merchantLocationId: string;
    merchantLocationName: string;
    variantId: string;
    price: number;
    preparationTimeMinutes?: number;
    allowedActions: string[];
    currency: string;
    available: boolean;
    inventoryMode: string;
    version: number;
  }>;
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/products/[id]/product-detail-page.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) — TwoColumnPage item edit & lifecycle (S24–S27).
 */
export default function SellerCatalogDetailPage({ params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = use(params);
  const { activeMerchant } = useSeller();

  const [item, setItem] = useState<CatalogDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mediaItems, setMediaItems] = useState<UploadedCatalogMedia[]>([]);
  const [ready, setReady] = useState(false);
  const [uploading, upload] = useState(false);
  const [category, choose] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setRefreshTick(t => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    sellerApi<CatalogDetailPayload>(activeMerchant.id, `/catalog-items/${encodeURIComponent(itemId)}`, {
      signal: controller.signal
    }).then(res => {
      if (controller.signal.aborted) return;
      if (!res.ok || !res.data) {
        setError(res.error || `Không tìm thấy mặt hàng (HTTP ${res.status})`);
        setItem(null);
      } else {
        setError(null);
        setReady(false);
        choose(res.data.categoryId);
        setItem(res.data);
        setName(res.data.name || '');
        setDescription(res.data.description || '');
        setMediaItems(
          (res.data.media || []).map(m => ({
            id: m.id,
            url: `/api/v1/merchants/${activeMerchant.id}/catalog-items/${itemId}/images/${m.id}`,
            status: m.status
          }))
        );
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, itemId, refreshTick]);

  const handleSaveBasic = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!item || uploading || !ready) return;
    setSaving(true);
    const res = await sellerApi(activeMerchant.id, `/catalog-items/${item.id}`, {
      method: 'PATCH',
      headers: { 'If-Match': `"v${item.version}"` },
      body: {
        ...readFields(e.currentTarget),
        primaryCategoryId: category,
        name: name.trim(),
        description: description.trim(),
        mediaIds: mediaItems.map(m => m.id)
      }
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || `Lưu thất bại (HTTP ${res.status})`);
      return;
    }
    toast.success('Đã cập nhật thông tin mặt hàng.');
    reload();
  };

  async function patchRow(
    e: React.FormEvent<HTMLFormElement>,
    group: 'variants' | 'locationOffers',
    row: { id: string; version: number }
  ) {
    e.preventDefault();
    if (!item || saving) return;
    const f = new FormData(e.currentTarget);
    const isOffer = group === 'locationOffers';
    const body = isOffer
      ? {
          price: Number(f.get('price')),
          available: f.has('available'),
          inventoryMode: f.get('mode'),
          preparationTimeMinutes: f.get('prep') ? Number(f.get('prep')) : null
        }
      : { variantName: String(f.get('variantName')).trim(), sku: String(f.get('sku')).trim() };
    setSaving(true);
    const base = '/catalog-items/' + item.id;
    const r = await sellerApi(
      activeMerchant.id,
      base + '/' + (isOffer ? 'location-offers' : 'variants') + '/' + row.id,
      { method: 'PATCH', headers: { 'If-Match': '"v' + row.version + '"' }, body }
    );
    if (r.ok) {
      const fresh = await sellerApi<CatalogDetailPayload>(activeMerchant.id, base);
      const updated = fresh.data?.[group].find(x => x.id === row.id);
      if (updated)
        setItem(old =>
          old?.id === item.id
            ? { ...old, [group]: old[group].map(x => (x.id === row.id ? updated : x)) }
            : old
        );
      toast.success(updated ? 'Đã lưu thay đổi' : 'Đã lưu. Tải lại trang để cập nhật dữ liệu.');
    } else toast.error(r.error || 'Không lưu được thay đổi.');
    setSaving(false);
  }
  const runLifecycle = async (action: 'publish' | 'pause' | 'activate' | 'archive') => {
    if (!item) return;
    setSaving(true);
    const res = await sellerApi(activeMerchant.id, `/catalog-items/${item.id}/${action}`, {
      method: 'POST',
      headers: { 'If-Match': `"v${item.version}"` }
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || `Không thể thực hiện (${res.status})`);
      return;
    }
    toast.success('Đã chuyển trạng thái tin đăng.');
    reload();
  };

  if (loading) {
    return (
      <SingleColumnPage>
        <MercurContainer className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
          Đang tải chi tiết mặt hàng...
        </MercurContainer>
      </SingleColumnPage>
    );
  }

  if (error || !item) {
    return (
      <SingleColumnPage>
        <MercurContainer className="p-8 text-center">
          <ExclamationCircle className="mx-auto size-6 text-[var(--ms-fg-error)]" />
          <p className="mt-2 text-[14px] text-[var(--ms-fg-base)]">{error}</p>
          <Link
            href="/seller/catalog"
            className="mt-4 inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] px-3 text-[12px]"
          >
            Quay về danh mục
          </Link>
        </MercurContainer>
      </SingleColumnPage>
    );
  }

  const actions = new Set(item.allowedActions || []);

  return (
    <SingleColumnPage>
      <div
        data-testid="seller-catalog-detail-page"
        className="flex flex-col gap-y-3"
      >
        <MercurPageHeader
          title={item.name}
          subtitle="Lưu thông tin chung và giá từng điểm bán riêng biệt."
          badge={(() => {
            const listSt = formatListingStatusVi(item.listingStatus);
            const modSt = item.moderationStatus ? formatModerationStatusVi(item.moderationStatus) : null;
            return (
              <>
                <MercurBadge tone={listSt.mercurTone}>{listSt.label}</MercurBadge>
                {modSt && <MercurBadge tone={modSt.mercurTone}>Kiểm duyệt: {modSt.label}</MercurBadge>}
              </>
            );
          })()}
          actions={
            <>
              <Link
                href="/seller/catalog"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
              >
                <ArrowLeft className="size-3.5" /> Danh mục
              </Link>
              <Link
                href={`/items/${item.id}`}
                target="_blank"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
              >
                <span>Xem trang bán</span>
                <ArrowUpRightOnBox className="size-3.5" />
              </Link>
              <button
                type="button"
                onClick={reload}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
              >
                <ArrowPath className="size-3.5" /> Làm mới
              </button>
            </>
          }
        />

        {item.moderationReasonCode && (
          <div className="rounded-lg border border-[var(--ms-tag-orange-border)] bg-[var(--ms-tag-orange-bg)] px-4 py-3 text-[13px] text-[var(--ms-tag-orange-text)]">
            Thông báo kiểm duyệt: <strong>{item.moderationReasonCode}</strong>. Vui lòng chỉnh sửa nội dung
            phù hợp quy định CoVie rồi gửi mở bán lại.
          </div>
        )}

        <TwoColumnPage>
          <TwoColumnPage.Main>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Thông tin sản phẩm và hình ảnh
                </h2>
              </div>
              <form
                onSubmit={e => void handleSaveBasic(e)}
                className="space-y-4 p-6"
              >
                <fieldset disabled={!actions.has('UPDATE')}>
                  <CatalogFields
                    key={item.id}
                    type={item.type}
                    category={category}
                    choose={choose}
                    initial={category === item.categoryId ? item.attributes : []}
                    tags={item.tags}
                    ready={setReady}
                  />
                </fieldset>
                <div>
                  <label
                    htmlFor="edit-item-name"
                    className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]"
                  >
                    Tên mặt hàng
                  </label>
                  <input
                    id="edit-item-name"
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    disabled={!actions.has('UPDATE')}
                    className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-item-desc"
                    className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]"
                  >
                    Mô tả chi tiết
                  </label>
                  <textarea
                    id="edit-item-desc"
                    rows={4}
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    disabled={!actions.has('UPDATE')}
                    className="mt-1 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] p-3 text-[13px] text-[var(--ms-fg-base)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                    Hình ảnh mặt hàng ({mediaItems.length})
                  </label>
                  <CatalogMediaUploader
                    items={mediaItems}
                    onChange={setMediaItems}
                    onBusy={upload}
                    disabled={!actions.has('UPDATE')}
                  />
                </div>
                {actions.has('UPDATE') && (
                  <button
                    type="submit"
                    disabled={saving || uploading || !ready}
                    data-testid="seller-catalog-save-btn"
                    className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                )}
              </form>
            </MercurContainer>

            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Giá &amp; Điểm bán ({item.locationOffers?.length || 0})
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                {item.variants.map(v => (
                  <section
                    key={v.id}
                    className="space-y-4 p-5 text-[13px]"
                  >
                    <form onSubmit={e => patchRow(e, 'variants', v)}>
                      <fieldset
                        disabled={saving || !v.allowedActions?.includes('UPDATE')}
                        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
                      >
                        <label>
                          Tên phiên bản
                          <input
                            required
                            className={field}
                            name="variantName"
                            defaultValue={v.name}
                            maxLength={240}
                          />
                        </label>
                        <label>
                          Mã SKU
                          <input
                            className={field}
                            name="sku"
                            defaultValue={v.sku}
                            maxLength={120}
                          />
                        </label>
                        <Button
                          variant="tonal"
                          type="submit"
                        >
                          Lưu phiên bản
                        </Button>
                      </fieldset>
                    </form>
                    {item.locationOffers
                      .filter(o => o.variantId === v.id)
                      .map(o => (
                        <form
                          key={o.id}
                          onSubmit={e => patchRow(e, 'locationOffers', o)}
                          className="rounded-xl border border-[var(--ms-border-base)] p-4"
                        >
                          <fieldset disabled={saving || !o.allowedActions?.includes('UPDATE')}>
                            <legend className="font-semibold">{o.merchantLocationName}</legend>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <label>
                                Giá bán (₫)
                                <input
                                  required
                                  type="number"
                                  min={0}
                                  name="price"
                                  defaultValue={o.price}
                                  className={field}
                                />
                              </label>
                              <label>
                                Chuẩn bị (phút)
                                <input
                                  type="number"
                                  min={0}
                                  name="prep"
                                  defaultValue={o.preparationTimeMinutes}
                                  className={field}
                                />
                              </label>
                              {item.type === 'PRODUCT' && (
                                <label>
                                  Quản lý tồn kho
                                  <select
                                    name="mode"
                                    defaultValue={o.inventoryMode}
                                    className={field}
                                  >
                                    <option value="TRACKED">Theo dõi số lượng</option>
                                    <option value="UNTRACKED">Không theo dõi</option>
                                  </select>
                                </label>
                              )}
                              <label className="self-center">
                                <input
                                  type="checkbox"
                                  name="available"
                                  defaultChecked={o.available}
                                />{' '}
                                Mở bán tại chi nhánh
                              </label>
                            </div>
                            <div className="mt-4 flex items-center justify-between gap-2">
                              <Link
                                href="/seller/inventory"
                                className="underline"
                              >
                                Quản lý số lượng
                              </Link>
                              <Button
                                className="bg-emerald-700 text-white"
                                type="submit"
                              >
                                Lưu giá và điểm bán
                              </Button>
                            </div>
                          </fieldset>
                        </form>
                      ))}
                  </section>
                ))}
              </div>
            </MercurContainer>
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Vòng đời &amp; Trạng thái
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                <SectionRow
                  title="Loại"
                  value={`${item.type} / ${item.listingKind}`}
                />
                <SectionRow
                  title="Trạng thái bán"
                  value={item.listingStatus}
                />
                <SectionRow
                  title="Kiểm duyệt"
                  value={item.moderationStatus || '—'}
                />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[var(--ms-border-base)] px-6 py-4">
                {actions.has('PUBLISH') && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void runLifecycle('publish')}
                    className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white"
                  >
                    Đăng bán ngay
                  </button>
                )}
                {actions.has('PAUSE') && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void runLifecycle('pause')}
                    className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
                  >
                    Tạm ngưng bán
                  </button>
                )}
                {actions.has('ACTIVATE') && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void runLifecycle('activate')}
                    className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white"
                  >
                    Mở bán lại
                  </button>
                )}
                {actions.has('ARCHIVE') && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void runLifecycle('archive')}
                    className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-error)] bg-[var(--ms-tag-red-bg)] px-3 text-[12px] font-medium text-[var(--ms-tag-red-text)]"
                  >
                    Lưu trữ
                  </button>
                )}
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
