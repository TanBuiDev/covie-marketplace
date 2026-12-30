'use client';

import { useEffect, useState } from 'react';

import { CalendarDays, Check } from 'lucide-react';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { clientApi } from '@/lib/covie-api';
import { publicSlotErrorMessage, readPublicAvailability, type PublicAvailability, type PublicSlot } from '@/lib/public-slot-availability';

export const tz = 'Asia/Ho_Chi_Minh';
export const dayKey = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: tz });
export const plus = (day: string, n: number) =>
  dayKey(new Date(new Date(day + 'T12:00:00+07:00').getTime() + n * 86400000));
export const time = (s: string) =>
  new Date(s).toLocaleTimeString('vi-VN', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
export const stamp = (s: string) =>
  time(s) +
  ' · ' +
  new Date(s).toLocaleDateString('vi-VN', {
    timeZone: tz,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
export type Slot = PublicSlot;
type Availability = PublicAvailability;
export type Booking = {
  orderId: string;
  code: string;
  status: string;
  locationId: string;
  service?: string;
  customer: string;
  start: string;
  end: string;
  staffId?: string;
  staff?: string;
  proposed?: string;
  proposedBy?: string;
  version: number;
};
export type Employee = { id: string; name: string };
export const green = 'rounded-xl bg-emerald-700 text-sm text-white hover:bg-emerald-800 disabled:opacity-50';
export const field =
  'min-h-10 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900';
export function SlotPicker({
  location,
  onChange,
  initial,
  refresh = 0
}: {
  location: string;
  onChange: (start: string, required: boolean) => void;
  initial?: string;
  refresh?: number;
}) {
  const today = dayKey();
  const [date, setDate] = useState(() => initial && dayKey(new Date(initial)) >= today ? dayKey(new Date(initial)) : today);
  const [selected, select] = useState(initial || '');
  const [loaded, load] = useState<{ key: string; data?: Availability; error?: string }>();
  const [retry, again] = useState(0);
  const key = location + date + refresh + ':' + retry;
  const data = loaded?.key === key ? loaded.data : undefined;
  useEffect(() => {
    if (!date || date < today || date > plus(today, 90)) return;
    const c = new AbortController();
    clientApi<Availability>('/catalog/locations/' + location + '/slots?date=' + date, {
      signal: c.signal, anonymousRead: true
    }).then(r => {
      if (c.signal.aborted) return;
      const availability=r.ok?readPublicAvailability(r.data):undefined;
      load({ key, data: availability, error: availability ? undefined : publicSlotErrorMessage(r.status) });
    });
    return () => c.abort();
  }, [location, date, key, today]);
  const valid = data?.slots.find(s => s.start === selected && s.remaining > 0);
  const required = data?.configured !== false;
  useEffect(() => {
    onChange(valid?.start || '', required);
  }, [onChange, valid?.start, required]);
  function changeDate(value: string) {
    setDate(value);
    select('');
    onChange('', true);
  }
  return (
    <section className="min-w-0 space-y-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 font-semibold">
          <CalendarDays
            className="text-emerald-700"
            size={18}
          />
          Ngày thực hiện
        </label>
        <input
          aria-label="Ngày thực hiện"
          type="date"
          min={today}
          max={plus(today, 90)}
          value={date}
          className="min-h-10 min-w-0 max-w-full rounded-xl border border-stone-300 bg-white px-2"
          onChange={e => changeDate(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2].map(n => (
          <Button
            key={n}
            type="button"
            variant="text"
            aria-pressed={date === plus(today, n)}
            className={
              'rounded-lg px-3 text-xs ' +
              (date === plus(today, n) ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-100')
            }
            onClick={() => changeDate(plus(today, n))}
          >
            {['Hôm nay', 'Ngày mai', 'Ngày kia'][n]}
          </Button>
        ))}
      </div>
      {!date || date < today || date > plus(today, 90) ? (
        <p>Chọn một ngày trong 90 ngày tới.</p>
      ) : loaded?.key !== key ? (
        <p role="status">Đang kiểm tra lịch…</p>
      ) : !data ? (
        <p role="alert">
          {loaded.error}
          <Button
            type="button"
            variant="text"
            onClick={() => again(i => i + 1)}
          >
            Thử lại
          </Button>
        </p>
      ) : (
        <>
          <p className="text-xs text-stone-600">
            Giờ Việt Nam · {data.minutes} phút mỗi lượt · Tối đa {data.capacity} khách
          </p>
          {!data.slots.length ? (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
              Không còn khung giờ cho ngày này. Hãy chọn ngày khác.
            </p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(103px,1fr))] gap-2">
              {data.slots.map(s => (
                <Button
                  type="button"
                  variant="text"
                  key={s.start}
                  disabled={!s.remaining}
                  aria-pressed={valid === s}
                  onClick={() => select(s.start)}
                  className={
                    '!h-auto !flex-col rounded-xl border px-1 py-2 text-xs tabular-nums ' +
                    (valid === s
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-stone-200 disabled:opacity-50')
                  }
                >
                  <span className="block font-semibold">
                    {time(s.start)} – {time(s.end)}
                  </span>
                  <span className="mt-1 block text-[11px]">
                    {s.remaining ? 'Còn ' + s.remaining + ' chỗ' : 'Đã đầy'}
                  </span>
                </Button>
              ))}
            </div>
          )}
          {selected && !valid && <p role="alert">Giờ đã chọn không còn trống. Vui lòng chọn lại.</p>}
          {valid ? (
            <p className="flex items-center gap-2 font-semibold text-emerald-800">
              <Check size={16} />
              {stamp(valid.start)}
            </p>
          ) : !data.configured ? (
            <p>Chi nhánh chưa bắt buộc chọn giờ. Bạn có thể gửi yêu cầu để cửa hàng liên hệ.</p>
          ) : null}
        </>
      )}
    </section>
  );
}

export function AppointmentCard({
  orderId,
  seller = false,
  initial,
  staff,
  onUpdate
}: {
  orderId: string;
  seller?: boolean;
  initial?: Booking;
  staff?: Employee[];
  onUpdate?: () => void;
}) {
  const [booking, set] = useState(initial);
  const [edit, editing] = useState(false);
  const [start, select] = useState('');
  const [busy, lock] = useState(false);
  const [refresh, reload] = useState(0);
  const [error, fail] = useState('');
  useEffect(() => {
    if (initial) return;
    const c = new AbortController();
    async function read() {
      if (document.hidden) return;
      const r = await clientApi<Booking>('/orders/' + orderId + '/appointment', { signal: c.signal });
      if (!c.signal.aborted) {
        if (r.ok)
          set(prev => (!prev || !r.data || prev.version <= r.data.version ? r.data || undefined : prev));
        fail(r.ok ? '' : 'Không tải được lịch hẹn.');
      }
    }
    void read();
    const t = setInterval(read, 20000);
    return () => {
      c.abort();
      clearInterval(t);
    };
  }, [orderId, initial, refresh]);
  async function change(action: string, staffId?: string) {
    if (!booking || busy) return;
    lock(true);
    const r = await clientApi<Booking>('/orders/' + orderId + '/appointment', {
      method: 'PATCH',
      body: {
        action,
        version: booking.version,
        start: action === 'PROPOSE' ? start : undefined,
        staffId: staffId || undefined
      }
    });
    lock(false);
    if (!r.ok || !r.data) {
      toast.error(r.error || 'Không thể cập nhật lịch.');
      reload(i => i + 1);
      onUpdate?.();
      return;
    }
    set(r.data);
    editing(false);
    select('');
    toast.success('Đã cập nhật lịch hẹn.');
    onUpdate?.();
  }
  if (!booking) return error ? <p>{error}</p> : null;
  const b = booking;
  const mutable = ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(b.status);
  const mine = b.proposedBy === (seller ? 'SELLER' : 'BUYER');
  return (
    <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4 text-sm text-stone-900">
      <h3 className="flex items-center gap-2 font-bold text-emerald-800">
        <CalendarDays size={17} />
        {mutable ? 'Lịch hẹn dịch vụ' : 'Giờ dịch vụ đã đặt'}
      </h3>
      <p className="font-semibold">
        {time(b.start)} – {time(b.end)} · {stamp(b.start).split(' · ')[1]}
      </p>
      {b.staff && <p>Phụ trách · {b.staff}</p>}
      {mutable && staff && (
        <label className="block">
          Phân công nhân viên
          <select
            className={field}
            disabled={busy}
            value={b.staffId || ''}
            onChange={e => change('ASSIGN', e.target.value)}
          >
            <option value="">Chưa phân công</option>
            {staff.map(s => (
              <option
                key={s.id}
                value={s.id}
              >
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {mutable &&
        (b.proposed ? (
          <div className="space-y-2 rounded-xl bg-amber-50 p-3">
            <p>
              {mine ? 'Đang chờ phản hồi' : 'Đề xuất đổi lịch'} · <strong>{stamp(b.proposed)}</strong>
            </p>
            <p className="text-xs">
              Lịch cũ vẫn giữ chỗ cho tới khi hai bên đồng ý. Giờ mới sẽ được kiểm tra lại.
            </p>
            {!mine && (
              <Button
                className={green}
                disabled={busy}
                onClick={() => change('ACCEPT')}
              >
                Đồng ý đổi giờ
              </Button>
            )}
            <Button
              variant="text"
              disabled={busy}
              onClick={() => change('DECLINE')}
            >
              {mine ? 'Rút đề xuất' : 'Từ chối'}
            </Button>
          </div>
        ) : (
          <>
            <Button
              variant="tonal"
              disabled={busy}
              onClick={() => {
                editing(!edit);
                select('');
              }}
            >
              {edit ? 'Đóng' : 'Đổi lịch'}
            </Button>
            {edit && (
              <>
                <SlotPicker
                  location={b.locationId}
                  onChange={select}
                  refresh={refresh}
                />
                <Button
                  disabled={busy || !start}
                  className={green}
                  onClick={() => change('PROPOSE')}
                >
                  {!seller && b.status === 'PENDING_CONFIRMATION' ? 'Lưu giờ mới' : 'Gửi đề xuất đổi lịch'}
                </Button>
              </>
            )}
          </>
        ))}
    </section>
  );
}
