'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MagnifyingGlass } from '@medusajs/icons';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  TwoColumnPage,
} from '@/components/seller-core/page-layouts';
import {
  CatalogMediaUploader,
  type UploadedCatalogMedia,
} from '@/components/seller-core/catalog-media-uploader';

interface CategoryOption {
  id: string;
  name: string;
  slug?: string;
}

interface LocationOption {
  id: string;
  name: string;
  addressText?: string;
}

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/products/create/
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004) wired to CoVie
 * POST /api/v1/merchants/{merchantId}/catalog-items & /api/v1/barcodes/{code} (S18–S23, S28, S30).
 */
export default function SellerCatalogNewPage() {
  const router = useRouter();
  const { activeMerchant } = useSeller();

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(true);

  const [itemMode, setItemMode] = useState<'PRODUCT' | 'SERVICE' | 'RESALE'>('PRODUCT');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sku, setSku] = useState('');
  const [variantName, setVariantName] = useState('Tiêu chuẩn');
  const [priceVnd, setPriceVnd] = useState('50000');
  const [inventoryMode, setInventoryMode] = useState<'TRACKED' | 'UNTRACKED'>('TRACKED');
  const [prepMinutes, setPrepMinutes] = useState('30');
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
  const [barcode, setBarcode] = useState('');
  const [barcodeResult, setBarcodeResult] = useState<string | null>(null);
  const [mediaItems, setMediaItems] = useState<UploadedCatalogMedia[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      clientApi<CategoryOption[]>('/categories', { signal: controller.signal }),
      sellerApi<LocationOption[]>(activeMerchant.id, '/locations', { signal: controller.signal }),
    ]).then(([cRes, lRes]) => {
      if (controller.signal.aborted) return;
      const cats = Array.isArray(cRes.data) ? cRes.data : [];
      const locs = Array.isArray(lRes.data) ? lRes.data : [];
      setCategories(cats);
      setLocations(locs);
      if (cats[0]) setCategoryId(cats[0].id);
      if (locs[0]) setSelectedLocationIds([locs[0].id]);
      setLoadingRefs(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id]);

  const handleBarcodeLookup = async () => {
    const code = barcode.trim();
    if (!code) return;
    setBarcodeResult('Đang tra cứu mã vạch...');
    const res = await clientApi<{ name?: string; description?: string; brand?: string }>(
      `/barcodes/${encodeURIComponent(code)}`
    );
    if (!res.ok || !res.data) {
      setBarcodeResult('Không tìm thấy sản phẩm tham chiếu cho mã vạch này.');
      return;
    }
    if (res.data.name && !name) setName(res.data.name);
    if (res.data.description && !description) setDescription(res.data.description);
    setBarcodeResult(`Đã tìm thấy: ${res.data.name || code}`);
  };

  const toggleLocation = (id: string) => {
    setSelectedLocationIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Vui lòng nhập tên mặt hàng.');
      return;
    }
    if (!categoryId) {
      toast.error('Vui lòng chọn danh mục sàn hợp lệ.');
      return;
    }
    if (selectedLocationIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất một chi nhánh áp dụng.');
      return;
    }
    const price = Number(priceVnd);
    if (!Number.isFinite(price) || price < 0) {
      toast.error('Giá bán không hợp lệ.');
      return;
    }

    setSubmitting(true);
    const catalogType = itemMode === 'SERVICE' ? 'SERVICE' : 'PRODUCT';
    const listingKind = itemMode === 'RESALE' ? 'RESALE' : 'STANDARD';

    const hasCustomVariant = Boolean(sku.trim()) || (variantName.trim() !== '' && variantName.trim() !== 'Tiêu chuẩn');
    const variantKey = hasCustomVariant ? 'var-default' : '__default__';

    const payload = {
      type: catalogType,
      listingKind,
      categoryId,
      name: name.trim(),
      description: description.trim() || undefined,
      mediaIds: mediaItems.map((m) => m.id),
      options: hasCustomVariant
        ? [
            {
              clientKey: 'opt-edition',
              name: 'Phiên bản',
              values: [{ clientKey: 'val-edition-1', value: variantName.trim() || 'Tiêu chuẩn' }],
            },
          ]
        : [],
      variants: hasCustomVariant
        ? [
            {
              clientKey: variantKey,
              sku: sku.trim() || undefined,
              name: variantName.trim() || 'Tiêu chuẩn',
              optionValueKeys: ['val-edition-1'],
            },
          ]
        : [],
      locationOffers: selectedLocationIds.map((locId) => ({
        merchantLocationId: locId,
        variantClientKey: variantKey,
        price: Math.round(price),
        currency: 'VND',
        available: true,
        inventoryMode: itemMode === 'SERVICE' ? null : inventoryMode,
        preparationTimeMinutes: Math.max(0, Number(prepMinutes) || 0),
      })),
    };

    const res = await sellerApi<{ id: string }>(activeMerchant.id, '/catalog-items', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: payload,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.id) {
      toast.error(res.error || `Không thể tạo mặt hàng (HTTP ${res.status})`);
      return;
    }
    toast.success('Đã tạo mặt hàng ở trạng thái Bản nháp.');
    router.push(`/seller/catalog/${res.data.id}`);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-catalog-new-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Tạo mặt hàng mới"
          subtitle="Hỗ trợ đầy đủ Sản phẩm, Dịch vụ đặt lịch và Đồ thanh lý theo taxonomy chuẩn của CoVie (S18–S23, S28, S30)."
          actions={
            <Link
              href="/seller/catalog"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
            >
              <ArrowLeft className="size-3.5" />
              <span>Quay về danh mục</span>
            </Link>
          }
        />

        <form onSubmit={(e) => void handleSubmit(e)}>
          <TwoColumnPage>
            <TwoColumnPage.Main>
              {/* Item Mode & Basic Details */}
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    1. Thông tin cơ bản
                  </h2>
                </div>
                <div className="space-y-4 p-6">
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Loại hình kinh doanh
                    </label>
                    <div className="mt-1.5 inline-flex rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] p-0.5">
                      {[
                        { id: 'PRODUCT', label: 'Sản phẩm thường' },
                        { id: 'SERVICE', label: 'Dịch vụ tại chỗ / tận nơi' },
                        { id: 'RESALE', label: 'Đồ thanh lý chọn lọc' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setItemMode(opt.id as 'PRODUCT' | 'SERVICE' | 'RESALE')}
                          className={`rounded px-3 py-1.5 text-[12px] font-medium transition-colors ${
                            itemMode === opt.id
                              ? 'bg-[var(--ms-bg-base)] text-[var(--ms-fg-base)] shadow-sm'
                              : 'text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cat-new-name" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Tên mặt hàng *
                    </label>
                    <input
                      id="cat-new-name"
                      type="text"
                      required
                      maxLength={220}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="VD: Rau cải hữu cơ Đà Lạt 500g / Sửa máy lạnh tại nhà"
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>

                  <div>
                    <label htmlFor="cat-new-cat" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Danh mục sàn (Taxonomy chuẩn CoVie) *
                    </label>
                    <select
                      id="cat-new-cat"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      disabled={loadingRefs}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cat-new-desc" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Mô tả chi tiết (tình trạng, đơn vị, phạm vi dịch vụ)
                    </label>
                    <textarea
                      id="cat-new-desc"
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Mô tả rõ nguồn gốc, định lượng, điều kiện bảo quản hoặc quy trình dịch vụ..."
                      className="mt-1 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] p-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                </div>
              </MercurContainer>

              {/* Pricing, Variant & Inventory Mode */}
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    2. Hình ảnh mặt hàng (S19)
                  </h2>
                </div>
                <div className="p-6">
                  <CatalogMediaUploader items={mediaItems} onChange={setMediaItems} />
                </div>
              </MercurContainer>

              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    3. Biến thể, Giá bán &amp; Kiểm soát tồn kho
                  </h2>
                </div>
                <div className="grid gap-4 p-6 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cat-new-var" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Tên phiên bản mặc định *
                    </label>
                    <input
                      id="cat-new-var"
                      type="text"
                      value={variantName}
                      onChange={(e) => setVariantName(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-new-sku" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Mã SKU (tùy chọn)
                    </label>
                    <input
                      id="cat-new-sku"
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="VD: CX-RAU-500G"
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-new-price" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Giá bán (VNĐ) *
                    </label>
                    <input
                      id="cat-new-price"
                      type="number"
                      min={0}
                      step={1000}
                      value={priceVnd}
                      onChange={(e) => setPriceVnd(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] tabular-nums text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-new-prep" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Thời gian chuẩn bị / thực hiện (phút)
                    </label>
                    <input
                      id="cat-new-prep"
                      type="number"
                      min={0}
                      value={prepMinutes}
                      onChange={(e) => setPrepMinutes(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] tabular-nums text-[var(--ms-fg-base)]"
                    />
                  </div>
                  {itemMode !== 'SERVICE' && (
                    <div className="sm:col-span-2">
                      <label className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                        Chế độ tồn kho
                      </label>
                      <select
                        value={inventoryMode}
                        onChange={(e) => setInventoryMode(e.target.value as 'TRACKED' | 'UNTRACKED')}
                        className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                      >
                        <option value="TRACKED">Theo dõi số lượng tồn kho theo chi nhánh (TRACKED)</option>
                        <option value="UNTRACKED">Không giới hạn tồn kho (UNTRACKED)</option>
                      </select>
                    </div>
                  )}
                </div>
              </MercurContainer>
            </TwoColumnPage.Main>

            <TwoColumnPage.Sidebar>
              {/* Barcode Lookup (S28) */}
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-5 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Tra cứu mã vạch nhanh (S28)
                  </h2>
                </div>
                <div className="space-y-2.5 p-5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="Nhập mã EAN/UPC..."
                      className="h-8 flex-1 rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-2.5 text-[13px] text-[var(--ms-fg-base)]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleBarcodeLookup()}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-2.5 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                    >
                      <MagnifyingGlass className="size-3.5" /> Tra cứu
                    </button>
                  </div>
                  {barcodeResult && (
                    <p className="text-[12px] text-[var(--ms-fg-subtle)]">{barcodeResult}</p>
                  )}
                </div>
              </MercurContainer>

              {/* Branch Availability (S21) */}
              <MercurContainer>
                <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Chi nhánh mở bán *
                  </h2>
                  <MercurBadge tone="neutral">{selectedLocationIds.length} đã chọn</MercurBadge>
                </div>
                <div className="space-y-2 p-5">
                  {locations.length === 0 ? (
                    <p className="text-[12px] text-[var(--ms-fg-error)]">
                      Cửa hàng chưa có chi nhánh nào. Hãy tạo chi nhánh trước khi thêm sản phẩm.
                    </p>
                  ) : (
                    locations.map((loc) => (
                      <label
                        key={loc.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[var(--ms-border-base)] p-2.5 hover:bg-[var(--ms-bg-base-hover)]"
                      >
                        <input
                          type="checkbox"
                          checked={selectedLocationIds.includes(loc.id)}
                          onChange={() => toggleLocation(loc.id)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 text-[12px]">
                          <p className="font-medium text-[var(--ms-fg-base)]">{loc.name}</p>
                          {loc.addressText && (
                            <p className="truncate text-[var(--ms-fg-subtle)]">{loc.addressText}</p>
                          )}
                        </div>
                      </label>
                    ))
                  )}
                </div>
              </MercurContainer>

              <div className="flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={submitting || locations.length === 0}
                  data-testid="seller-catalog-submit-btn"
                  className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[var(--ms-brand)] px-4 text-[13px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                >
                  {submitting ? 'Đang lưu bản nháp...' : 'Lưu mặt hàng (Bản nháp)'}
                </button>
              </div>
            </TwoColumnPage.Sidebar>
          </TwoColumnPage>
        </form>
      </div>
    </SingleColumnPage>
  );
}
