'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowPath, ExclamationCircle } from '@medusajs/icons';
import { toast } from '@/lib/notifications';
import { formatVnd } from '@/lib/covie-api';
import { formatLocationStatusVi, formatShippingModeVi } from '@/lib/order-status';
import {Hours} from '@/components/seller-core/branch-hours'
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SectionRow,
  SingleColumnPage,
  TwoColumnPage,
} from '@/components/seller-core/page-layouts';

interface LocationDetail {
  id: string;
  name: string;
  addressText: string;
  locationAreaId?: string | null;
  latitude: number;
  longitude: number;
  pinSource: string;
  timezone: string;
  status: string;
  pickupEnabled: boolean;
  sellerDeliveryEnabled: boolean;
  serviceEnabled: boolean;
  minimumDeliveryOrder?: number | null;
  currency: string;
  version: number;
}

interface DeliveryCoverageItem {
  id: string;
  coverageType: string;
  radiusEnabled: boolean;
  radiusMeters?: number | null;
  areaEnabled: boolean;
  status: string;
  version: number;
}

interface ShippingPolicyItem {
  id: string;
  mode: string;
  baseFee?: number | null;
  currencyCode?: string;
  status: string;
  version: number;
}

interface OperatingHourItem {
  dayOfWeek: number;
  closed: boolean;
  openTime?: string | null;
  closeTime?: string | null;
}

const DAYS_VI = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/**
 * Ported (L1/L2) from Mercur packages/vendor/src/pages/settings/locations/[location_id]/
 * Unifies ALL legacy branch sub-routes (`general/minimum-order`, `delivery`, `shipping`, `hours/contacts`)
 * with deep-link `?tab=...` support (S38–S43, POL-06).
 */
export default function SellerLocationDetailPage({
  params,
}: {
  params: Promise<{ locationId: string }>;
}) {
  const { locationId } = use(params);
  const searchParams = useSearchParams();
  const { activeMerchant,can } = useSeller();

  const initialTab = searchParams?.get('tab') || 'general';
  const [tab, setTab] = useState(initialTab);
  const [loc, setLoc] = useState<LocationDetail | null>(null);
  const [coverages, setCoverages] = useState<DeliveryCoverageItem[]>([]);
  const [policies, setPolicies] = useState<ShippingPolicyItem[]>([]);
  const [hours, setHours] = useState<OperatingHourItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Editable general fields
  const [name, setName] = useState('');
  const [addressText, setAddressText] = useState('');
  const [minOrder, setMinOrder] = useState('0');
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [sellerDeliveryEnabled, setSellerDeliveryEnabled] = useState(true);
  const [serviceEnabled, setServiceEnabled] = useState(false);

  const reload = useCallback(() => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      sellerApi<LocationDetail>(activeMerchant.id, `/locations/${encodeURIComponent(locationId)}`, {
        signal: controller.signal,
      }),
      sellerApi<DeliveryCoverageItem[]>(
        activeMerchant.id,
        `/locations/${encodeURIComponent(locationId)}/delivery-coverages`,
        { signal: controller.signal }
      ),
      sellerApi<ShippingPolicyItem[]>(
        activeMerchant.id,
        `/locations/${encodeURIComponent(locationId)}/shipping-policies`,
        { signal: controller.signal }
      ),
      sellerApi<{days:(OperatingHourItem & {operationType:string; intervals:OperatingHourItem[]})[]}>(
        activeMerchant.id,
        `/locations/${encodeURIComponent(locationId)}/hours`,
        { signal: controller.signal }
      ),
    ]).then(([lRes, covRes, polRes, hrRes]) => {
      if (controller.signal.aborted) return;
      if (!lRes.ok || !lRes.data) {
        setError(lRes.error || `Không tìm thấy chi nhánh (HTTP ${lRes.status})`);
        setLoc(null);
      } else {
        setError(null);
        setLoc(lRes.data);
        setName(lRes.data.name);
        setAddressText(lRes.data.addressText);
        setMinOrder(String(lRes.data.minimumDeliveryOrder ?? 0));
        setPickupEnabled(Boolean(lRes.data.pickupEnabled));
        setSellerDeliveryEnabled(Boolean(lRes.data.sellerDeliveryEnabled));
        setServiceEnabled(Boolean(lRes.data.serviceEnabled));
      }
      setCoverages(covRes.ok && Array.isArray(covRes.data) ? covRes.data : []);
      setPolicies(polRes.ok && Array.isArray(polRes.data) ? polRes.data : []);
      setHours(hrRes.ok && hrRes.data?.days ? hrRes.data.days.filter(d=>d.operationType==='SHOP').flatMap<OperatingHourItem>(d=>d.closed?[d]:d.intervals.map(t=>({...t,dayOfWeek:d.dayOfWeek,closed:false}))) : []);
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, locationId, refreshTick]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loc) return;
    setSaving(true);
    const res = await sellerApi(activeMerchant.id, `/locations/${loc.id}`, {
      method: 'PATCH',
      headers: { 'If-Match': `"v${loc.version}"` },
      body: {
        name: name.trim(),
        addressText: addressText.trim(),
        locationAreaId: loc.locationAreaId ?? null,
        latitude: loc.latitude,
        longitude: loc.longitude,
        pinSource: loc.pinSource || 'MANUAL_PIN',
        timezone: loc.timezone || 'Asia/Ho_Chi_Minh',
        pickupEnabled,
        sellerDeliveryEnabled,
        serviceEnabled,
        minimumDeliveryOrder: Math.max(0, Number(minOrder) || 0),
        currency: loc.currency || 'VND',
      },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || `Không thể cập nhật chi nhánh (${res.status})`);
      return;
    }
    toast.success('Đã lưu cấu hình chi nhánh.');
    reload();
  };

  if (loading) {
    return (
      <SingleColumnPage>
        <MercurContainer className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
          Đang tải chi tiết chi nhánh...
        </MercurContainer>
      </SingleColumnPage>
    );
  }

  if (error || !loc) {
    return (
      <SingleColumnPage>
        <MercurContainer className="p-8 text-center">
          <ExclamationCircle className="mx-auto size-6 text-[var(--ms-fg-error)]" />
          <p className="mt-2 text-[14px] text-[var(--ms-fg-base)]">{error}</p>
          <Link
            href="/seller/locations"
            className="mt-4 inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] px-3 text-[12px]"
          >
            Quay về danh sách chi nhánh
          </Link>
        </MercurContainer>
      </SingleColumnPage>
    );
  }

  return (
    <SingleColumnPage>
      <div data-testid="seller-location-detail-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title={loc.name}
          subtitle={`${loc.addressText} · Phiên bản v${loc.version}`}
          badge={
            (() => {
              const st = formatLocationStatusVi(loc.status);
              return <MercurBadge tone={st.mercurTone}>{st.label}</MercurBadge>;
            })()
          }
          actions={
            <>
              <Link
                href="/seller/locations"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
              >
                <ArrowLeft className="size-3.5" /> Chi nhánh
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

        {/* Tab Bar */}
        <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] p-1">
          {[
            { id: 'general', label: 'Thông tin & Đơn tối thiểu' },
            { id: 'delivery', label: `Phạm vi giao (${coverages.length})` },
            { id: 'shipping', label: `Phí giao hàng (${policies.length})` },
            { id: 'hours', label: `Giờ mở cửa (${hours.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              data-tab={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
                tab === t.id
                  ? 'bg-[var(--ms-button-inverted)] text-[var(--ms-fg-on-inverted)]'
                  : 'text-[var(--ms-fg-subtle)] hover:text-[var(--ms-fg-base)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <TwoColumnPage>
          <TwoColumnPage.Main>
            {tab === 'general' && (
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Cấu hình chi nhánh &amp; Giá trị đơn tối thiểu (S38, S42)
                  </h2>
                </div>
                <form onSubmit={(e) => void handleSaveGeneral(e)} className="space-y-4 p-6">
                  <div>
                    <label htmlFor="loc-edit-name" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Tên chi nhánh
                    </label>
                    <input
                      id="loc-edit-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-edit-addr" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Địa chỉ
                    </label>
                    <input
                      id="loc-edit-addr"
                      value={addressText}
                      onChange={(e) => setAddressText(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-edit-min" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                      Đơn giao tối thiểu (VNĐ)
                    </label>
                    <input
                      id="loc-edit-min"
                      type="number"
                      min={0}
                      step={1000}
                      value={minOrder}
                      onChange={(e) => setMinOrder(e.target.value)}
                      className="mt-1 h-9 w-full max-w-xs rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] tabular-nums text-[var(--ms-fg-base)]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-5 text-[13px]">
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={pickupEnabled} onChange={(e) => setPickupEnabled(e.target.checked)} />
                      <span>Nhận tại cửa hàng</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={sellerDeliveryEnabled} onChange={(e) => setSellerDeliveryEnabled(e.target.checked)} />
                      <span>Tự giao nội khu</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={serviceEnabled} onChange={(e) => setServiceEnabled(e.target.checked)} />
                      <span>Dịch vụ tận nơi</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </form>
              </MercurContainer>
            )}

            {tab === 'delivery' && (
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Phạm vi phục vụ &amp; Bán kính giao hàng (S40)
                  </h2>
                </div>
                <div className="divide-y divide-[var(--ms-border-base)]">
                  {coverages.length === 0 ? (
                    <p className="p-6 text-[13px] text-[var(--ms-fg-muted)]">
                      Chưa thiết lập vùng phủ sóng giao hàng riêng.
                    </p>
                  ) : (
                    coverages.map((cov) => {
                      const covSt = formatLocationStatusVi(cov.status);
                      return (
                      <SectionRow
                        key={cov.id}
                        title={cov.coverageType === 'SERVICE_AREA' ? 'Vùng phục vụ dịch vụ' : 'Vùng tự giao hàng hóa'}
                        value={
                          <div className="flex flex-wrap items-center gap-2">
                            <MercurBadge tone={covSt.mercurTone}>
                              {covSt.label}
                            </MercurBadge>
                            {cov.radiusEnabled && cov.radiusMeters && (
                              <span>Bán kính {(cov.radiusMeters / 1000).toFixed(1)} km</span>
                            )}
                            {cov.areaEnabled && <span>Theo địa bàn hành chính</span>}
                          </div>
                        }
                      />
                      );
                    })
                  )}
                </div>
              </MercurContainer>
            )}

            {tab === 'shipping' && (
              <MercurContainer>
                <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Chính sách phí giao hàng (POL-06 · S41, S42)
                  </h2>
                  <MercurBadge tone="neutral">Tự giao / Nhận tại chỗ (Không 3PL)</MercurBadge>
                </div>
                <div className="divide-y divide-[var(--ms-border-base)]">
                  {policies.length === 0 ? (
                    <p className="p-6 text-[13px] text-[var(--ms-fg-muted)]">
                      Chưa có chính sách phí vận chuyển nào được cấu hình cho chi nhánh này.
                    </p>
                  ) : (
                    policies.map((p) => {
                      const pSt = formatLocationStatusVi(p.status);
                      return (
                      <SectionRow
                        key={p.id}
                        title={formatShippingModeVi(p.mode)}
                        value={
                          <div className="flex flex-wrap items-center gap-2">
                            <MercurBadge tone={pSt.mercurTone}>
                              {pSt.label}
                            </MercurBadge>
                            <span>
                              {p.mode === 'NEGOTIATED'
                                ? 'Phí giao hàng đang thỏa thuận (chưa chốt)'
                                : p.baseFee != null
                                  ? formatVnd(p.baseFee)
                                  : 'Miễn phí (0 ₫)'}
                            </span>
                          </div>
                        }
                      />
                      );
                    })
                  )}
                </div>
              </MercurContainer>
            )}

            {tab === 'hours' && (
              <MercurContainer>
                <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                    Giờ hoạt động chi nhánh
                  </h2>
                </div>
                <div className="divide-y divide-[var(--ms-border-base)]">
                  {can('MANAGE_HOURS_CONTACTS')&&<Hours shopOnly merchant={activeMerchant.id} path={'/locations/'+loc.id} onSaved={reload}/>}
                  {loc.serviceEnabled&&<Link className="block p-4 text-sm text-emerald-700" href={'/seller/calendar?location='+loc.id}>Thiết lập lịch dịch vụ và giờ mở cửa</Link>}
                  {hours.length === 0 ? (
                    <p className="p-6 text-[13px] text-[var(--ms-fg-muted)]">
                      Chưa thiết lập khung giờ mở cửa theo ngày trong tuần.
                    </p>
                  ) : (
                    hours.map((h) => (
                      <SectionRow
                        key={h.dayOfWeek+"-"+h.openTime}
                        title={DAYS_VI[h.dayOfWeek%7] || `Thứ ${h.dayOfWeek}`}
                        value={h.closed ? 'Nghỉ' : `${h.openTime || '08:00'} – ${h.closeTime || '21:00'}`}
                      />
                    ))
                  )}
                </div>
              </MercurContainer>
            )}
          </TwoColumnPage.Main>

          <TwoColumnPage.Sidebar>
            <MercurContainer>
              <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
                <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                  Tọa độ &amp; Trạng thái
                </h2>
              </div>
              <div className="divide-y divide-[var(--ms-border-base)]">
                <SectionRow title="Múi giờ" value={loc.timezone || 'Asia/Ho_Chi_Minh'} />
                <SectionRow title="Tọa độ" value={`${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`} />
                <SectionRow title="Nguồn ghim" value={loc.pinSource} />
                <SectionRow title="Đơn vị tiền tệ" value={loc.currency || 'VND'} />
              </div>
            </MercurContainer>
          </TwoColumnPage.Sidebar>
        </TwoColumnPage>
      </div>
    </SingleColumnPage>
  );
}
