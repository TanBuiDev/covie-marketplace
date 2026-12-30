'use client';

import { useEffect, useState } from 'react';

import { toast } from '@/lib/notifications';

import { field, green } from '@/components/appointments/booking';
import { Button } from '@/components/atoms/Button/Button';

import { sellerApi } from './seller-api';

type Day = {
  dayOfWeek: number;
  operationType: string;
  closed: boolean;
  intervals: { openTime: string; closeTime: string }[];
};
type Rules = { version: number; minutes: number; capacity: number; days: Day[] };
export const weekdays = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
export const box = 'rounded-2xl border border-stone-200 bg-white p-4 space-y-4 text-sm text-stone-900';
const standard = { openTime: '08:00', closeTime: '17:00' };
function normalize(r: Rules) {
  return {
    ...r,
    days: weekdays.map((_, i) => {
      const d = r.days.find(day => day.dayOfWeek === i + 1);
      const closed = d ? d.closed : r.days.length > 0 || i === 6;
      return {
        dayOfWeek: i + 1,
        operationType: 'SHOP',
        closed,
        intervals: closed ? [] : d?.intervals || [standard]
      };
    })
  };
}
export function Hours({
  merchant,
  path,
  shopOnly = false,
  onSaved
}: {
  merchant: string;
  path: string;
  shopOnly?: boolean;
  onSaved?: () => void;
}) {
  const [other, preserve] = useState<Day[]>([]);
  const endpoint = shopOnly ? path + '/hours' : path + '/rules';

  const [rules, set] = useState<Rules>();
  const [error, fail] = useState('');
  const [busy, saving] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    sellerApi<Rules>(merchant, endpoint, { signal: c.signal }).then(r => {
      if (!c.signal.aborted) {
        if (r.ok && r.data) {
          preserve(r.data.days.filter(d => d.operationType !== 'SHOP'));
          set(normalize({ ...r.data, days: r.data.days.filter(d => d.operationType === 'SHOP') }));
        } else fail(r.error || 'Không tải được giờ mở cửa.');
      }
    });
    return () => c.abort();
  }, [merchant, endpoint]);
  if (!rules) return <p>{error || 'Đang tải giờ mở cửa…'}</p>;
  function update(i: number, patch: Partial<Day>) {
    set(r => r && { ...r, days: r.days.map((d, n) => (n === i ? { ...d, ...patch } : d)) });
  }
  return (
    <details className={box}>
      <summary className="cursor-pointer font-semibold">
        {shopOnly ? 'Chỉnh sửa giờ mở cửa' : 'Giờ mở cửa và sức chứa · '}
        {!shopOnly &&
          (rules.version
            ? rules.minutes + ' phút / ' + rules.capacity + ' khách'
            : 'Chưa bật đặt lịch bắt buộc')}
      </summary>
      <form
        className="space-y-4"
        onSubmit={async e => {
          e.preventDefault();
          saving(true);
          const r = await sellerApi<Rules>(merchant, endpoint, {
            method: 'PUT',
            body: shopOnly ? { days: [...rules.days, ...other] } : rules
          });
          saving(false);
          if (r.ok && r.data) {
            set(normalize({ ...r.data, days: r.data.days.filter(d => d.operationType === 'SHOP') }));
            onSaved?.();
            toast.success('Đã cập nhật lịch làm việc.');
            fail('');
          } else fail(r.error || 'Không lưu được lịch.');
        }}
      >
        {!shopOnly && (
          <>
            <p>
              Lịch này cập nhật giờ mở cửa công khai. Sau khi lưu, khách phải chọn giờ khi đặt dịch vụ tại chi
              nhánh. Các lịch đã nhận vẫn được giữ.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Phút mỗi lượt
                <input
                  required
                  className={field}
                  type="number"
                  min={15}
                  max={480}
                  value={rules.minutes || ''}
                  onChange={e => set({ ...rules, minutes: +e.target.value })}
                />
              </label>
              <label>
                Khách mỗi khung giờ
                <input
                  required
                  className={field}
                  type="number"
                  min={1}
                  max={100}
                  value={rules.capacity || ''}
                  onChange={e => set({ ...rules, capacity: +e.target.value })}
                />
              </label>
            </div>
          </>
        )}
        {rules.days.map((d, i) => (
          <div
            key={i}
            className="flex flex-wrap items-center gap-2 border-t pt-3"
          >
            <label className="w-28">
              <input
                className="mr-2 accent-emerald-700"
                type="checkbox"
                checked={!d.closed}
                onChange={() => update(i, { closed: !d.closed, intervals: d.closed ? [standard] : [] })}
              />
              {weekdays[i]}
            </label>
            {d.closed ? (
              'Nghỉ'
            ) : (
              <>
                <div className="space-y-2">
                  {d.intervals.map((t, j) => (
                    <div
                      key={j}
                      className="flex flex-wrap items-center gap-1"
                    >
                      {(['openTime', 'closeTime'] as const).map(k => (
                        <input
                          key={k}
                          className="rounded-lg border p-2"
                          required
                          aria-label={weekdays[i] + (k === 'openTime' ? ' mở cửa ' : ' đóng cửa ') + (j + 1)}
                          type="time"
                          value={t[k].slice(0, 5)}
                          onChange={e =>
                            update(i, {
                              intervals: d.intervals.map((v, n) =>
                                n === j ? { ...v, [k]: e.target.value } : v
                              )
                            })
                          }
                        />
                      ))}
                      {d.intervals.length > 1 && (
                        <Button
                          type="button"
                          variant="text"
                          onClick={() => update(i, { intervals: d.intervals.filter((_, n) => n !== j) })}
                        >
                          Xóa
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="text"
                  onClick={() =>
                    update(i, { intervals: [...d.intervals, { openTime: '18:00', closeTime: '20:00' }] })
                  }
                >
                  Thêm ca
                </Button>
              </>
            )}
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
        <Button
          className={green}
          type="submit"
          disabled={busy}
        >
          Lưu lịch làm việc
        </Button>
      </form>
    </details>
  );
}
