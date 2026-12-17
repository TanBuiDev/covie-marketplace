'use client';

import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { clientApi, CovieMerchantSummary } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

interface BranchRow {
  id: string;
  name: string;
  addressText?: string;
  locationStatus?: string;
}

function SellerLocationsContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [locations, setLocations] = useState<BranchRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clientApi<BranchRow[] | { items?: BranchRow[] }>(`/merchants/${merchant.id}/locations`).then(
      (res) => {
        if (!active) return;
        setLocations(Array.isArray(res.data) ? res.data : res.data?.items || []);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, [merchant.id]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DEDAD1] bg-white p-10 text-center text-[14px] text-[#555C54]">
        Đang tải danh sách chi nhánh...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {locations.map((loc) => (
        <div key={loc.id} className="rounded-2xl border border-[#DEDAD1] bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-[#252824]">
              <MapPin className="h-4 w-4 text-[#047857]" aria-hidden="true" />
              <span>{loc.name}</span>
            </div>
            <span className="rounded-full bg-[#E6F3EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
              {loc.locationStatus || 'ACTIVE'}
            </span>
          </div>
          {loc.addressText && (
            <p className="mt-2 text-[13px] text-[#555C54]">{loc.addressText}</p>
          )}
        </div>
      ))}
    </div>
  );
}

export default function SellerLocationsPage() {
  return (
    <SellerWorkspaceFrame
      title="Chi nhánh & Địa bàn phục vụ"
      subtitle="Các điểm bán và điểm cung cấp dịch vụ đang kết nối trên CoVie."
    >
      {(merchant) => <SellerLocationsContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
