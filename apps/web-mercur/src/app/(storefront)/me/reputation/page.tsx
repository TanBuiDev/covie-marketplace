'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Star } from 'lucide-react';
import { clientApi } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

interface BuyerReputation {
  eligibleOrders?: number;
  completedOrders?: number;
  cancelledByBuyerOrders?: number;
  noShowOrders?: number;
  completionRateBasisPoints?: number;
  warningActive?: boolean;
}

export default function BuyerReputationPage() {
  const { user } = useStorefront();
  const [rep, setRep] = useState<BuyerReputation | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<BuyerReputation>('/me/reputation', { signal: controller.signal }).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setRep(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user]);

  const eligible = rep?.eligibleOrders ?? 0;
  const enoughData = eligible >= 3;
  const rateText =
    enoughData && typeof rep?.completionRateBasisPoints === 'number'
      ? `${(rep.completionRateBasisPoints / 100).toFixed(1)}%`
      : 'Chưa đủ dữ liệu';

  return (
    <BuyerAccountShell
      title="Uy tín giao dịch & Đánh giá"
      subtitle="Theo dõi tỷ lệ nhận hàng và hoàn tất đơn của bạn theo quy tắc minh bạch POL-07."
    >
      <div className="space-y-5" data-testid="buyer-reputation-page">
        <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DEDAD1] pb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              <h2 className="text-[17px] font-bold text-[#252824]">Chỉ số uy tín người mua</h2>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
                rep?.warningActive
                  ? 'bg-[#FFF1CF] text-[#704800]'
                  : 'bg-[#E6F3EB] text-[#047857]'
              }`}
            >
              {!enoughData
                ? 'Chưa đủ dữ liệu (< 3 đơn)'
                : rep?.warningActive
                  ? 'Cần cải thiện tỷ lệ hoàn tất'
                  : 'Uy tín tốt'}
            </span>
          </div>

          {loading ? (
            <p className="py-8 text-center text-[14px] text-[#555C54]">Đang tải dữ liệu uy tín...</p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-4">
                <p className="text-[12px] text-[#555C54]">Tỷ lệ hoàn tất đơn</p>
                <p className="mt-1.5 text-[22px] font-bold tabular-nums text-[#047857]">{rateText}</p>
              </div>
              <div className="rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-4">
                <p className="text-[12px] text-[#555C54]">Đơn hợp lệ / Đã hoàn tất</p>
                <p className="mt-1.5 text-[22px] font-bold tabular-nums text-[#252824]">
                  {rep?.completedOrders ?? 0} / {eligible}
                </p>
              </div>
              <div className="rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-4">
                <p className="text-[12px] text-[#555C54]">Không nhận / Hủy muộn</p>
                <p className="mt-1.5 text-[22px] font-bold tabular-nums text-[#252824]">
                  {(rep?.noShowOrders ?? 0) + (rep?.cancelledByBuyerOrders ?? 0)}
                </p>
              </div>
            </div>
          )}

          <p className="mt-5 text-[12px] text-[#555C54]">
            Theo chính sách POL-07, tài khoản mới có dưới 3 đơn hợp lệ sẽ hiển thị{' '}
            <strong>&ldquo;Chưa đủ dữ liệu&rdquo;</strong> và hệ thống chỉ hiển thị cảnh báo tham khảo,
            không tự động khóa tài khoản người dùng.
          </p>
        </section>

        <section className="rounded-[22px] border border-[#DEDAD1] bg-[#FAF8F4] p-6">
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#252824]">
            <Star className="h-4 w-4 text-[#047857]" aria-hidden="true" />
            <span>Gửi đánh giá cho đơn hàng đã hoàn tất</span>
          </h3>
          <p className="mt-2 text-[13px] text-[#555C54]">
            Bạn có thể đánh giá trực tiếp chất lượng sản phẩm và dịch vụ ngay trong từng trang chi tiết
            đơn hàng đã hoàn tất tại mục Đơn hàng của tôi.
          </p>
        </section>
      </div>
    </BuyerAccountShell>
  );
}
