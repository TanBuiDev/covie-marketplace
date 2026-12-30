'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from '@medusajs/icons';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface LocationAreaOption {
  id: string;
  name: string;
}

/** Create new merchant branch wired to POST /api/v1/merchants/{merchantId}/locations (S38). */
export default function SellerLocationNewPage() {
  const router = useRouter();
  const { activeMerchant } = useSeller();
  const [areas, setAreas] = useState<LocationAreaOption[]>([]);
  const [name, setName] = useState('');
  const [addressText, setAddressText] = useState('');
  const [locationAreaId, setLocationAreaId] = useState('');
  const [latitude, setLatitude] = useState('10.8411');
  const [longitude, setLongitude] = useState('106.8350');
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [sellerDeliveryEnabled, setSellerDeliveryEnabled] = useState(true);
  const [serviceEnabled, setServiceEnabled] = useState(false);
  const [minimumDeliveryOrder, setMinimumDeliveryOrder] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    clientApi<LocationAreaOption[]>('/location-areas').then((res) => {
      if (res.ok && Array.isArray(res.data)) {
        setAreas(res.data);
        if (res.data[0]) setLocationAreaId(res.data[0].id);
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !addressText.trim()) {
      toast.error('Vui lòng nhập tên chi nhánh và địa chỉ.');
      return;
    }
    setSubmitting(true);
    const res = await sellerApi<{ id: string }>(activeMerchant.id, '/locations', {
      method: 'POST',
      body: {
        name: name.trim(),
        addressText: addressText.trim(),
        locationAreaId: locationAreaId || null,
        latitude: Number(latitude) || 10.8411,
        longitude: Number(longitude) || 106.835,
        pinSource: 'MANUAL_PIN',
        timezone: 'Asia/Ho_Chi_Minh',
        pickupEnabled,
        sellerDeliveryEnabled,
        serviceEnabled,
        minimumDeliveryOrder: Math.max(0, Number(minimumDeliveryOrder) || 0),
        currency: 'VND',
      },
    });
    setSubmitting(false);
    if (!res.ok || !res.data?.id) {
      toast.error(res.error || `Không thể tạo chi nhánh (HTTP ${res.status})`);
      return;
    }
    toast.success('Đã tạo chi nhánh mới.');
    router.push(`/seller/locations/${res.data.id}`);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-location-new-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Thêm chi nhánh mới"
          subtitle="Thiết lập điểm bán, tọa độ địa bàn và khả năng tự giao / nhận tại cửa hàng (S38)."
          actions={
            <Link
              href="/seller/locations"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              <ArrowLeft className="size-3.5" /> Danh sách chi nhánh
            </Link>
          }
        />

        <MercurContainer>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="loc-name" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Tên chi nhánh *
                </label>
                <input
                  id="loc-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Chợ Xanh — Tòa S5.01 Grand Park"
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <div>
                <label htmlFor="loc-area" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Địa bàn khu vực
                </label>
                <select
                  id="loc-area"
                  value={locationAreaId}
                  onChange={(e) => setLocationAreaId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                >
                  <option value="">Không gắn địa bàn cố định</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="loc-address" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                Địa chỉ hiển thị *
              </label>
              <input
                id="loc-address"
                required
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Số nhà, tòa nhà, đường, phường/xã, TP. Hồ Chí Minh"
                className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="loc-lat" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Vĩ độ (Latitude)
                </label>
                <input
                  id="loc-lat"
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] font-mono text-[var(--ms-fg-base)]"
                />
              </div>
              <div>
                <label htmlFor="loc-lng" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Kinh độ (Longitude)
                </label>
                <input
                  id="loc-lng"
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] font-mono text-[var(--ms-fg-base)]"
                />
              </div>
              <div>
                <label htmlFor="loc-min-order" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Đơn giao tối thiểu (VNĐ)
                </label>
                <input
                  id="loc-min-order"
                  type="number"
                  min={0}
                  step={1000}
                  value={minimumDeliveryOrder}
                  onChange={(e) => setMinimumDeliveryOrder(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] tabular-nums text-[var(--ms-fg-base)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1 text-[13px] text-[var(--ms-fg-base)]">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pickupEnabled}
                  onChange={(e) => setPickupEnabled(e.target.checked)}
                />
                <span>Cho phép khách đến nhận</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={sellerDeliveryEnabled}
                  onChange={(e) => setSellerDeliveryEnabled(e.target.checked)}
                />
                <span>Cửa hàng tự giao nội khu</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={serviceEnabled}
                  onChange={(e) => setServiceEnabled(e.target.checked)}
                />
                <span>Cung cấp dịch vụ đặt lịch</span>
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[13px] font-medium text-white hover:bg-[var(--ms-brand-hover)] disabled:opacity-50"
              >
                {submitting ? 'Đang tạo...' : 'Tạo chi nhánh'}
              </button>
            </div>
          </form>
        </MercurContainer>
      </div>
    </SingleColumnPage>
  );
}
