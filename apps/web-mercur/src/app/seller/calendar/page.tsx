'use client';

import {Hours,box,weekdays} from '@/components/seller-core/branch-hours'
import { useEffect, useState } from 'react';

import Link from 'next/link';
import { toast } from '@/lib/notifications';

import {
  AppointmentCard,
  dayKey,
  field,
  green,
  plus,
  time,
  type Booking,
  type Employee
} from '@/components/appointments/booking';
import { Button } from '@/components/atoms/Button/Button';
import { sellerApi } from '@/components/seller-core/seller-api';
import { useSeller } from '@/components/seller-core/seller-context';
import { clientApi } from '@/lib/covie-api';
import { formatOrderStatusVi } from '@/lib/order-status';

type Branch = { id: string; name: string; status: string; serviceEnabled: boolean };
export default function Page() {
  const { activeMerchant } = useSeller();
  return activeMerchant ? (
    <Calendar
      merchant={activeMerchant.id}
      key={activeMerchant.id}
    />
  ) : null;
}
function Calendar({ merchant }: { merchant: string }) {
  const [locations, set] = useState<Branch[]>();
  const [location, choose] = useState('');
  const [error, fail] = useState('');
  useEffect(() => {
    const c = new AbortController();
    sellerApi<Branch[]>(merchant, '/locations', { signal: c.signal }).then(r => {
      if (c.signal.aborted) return;
      if (!r.ok || !r.data) return fail(r.error || 'Không tải được chi nhánh.');
      const list = r.data.filter(l => l.serviceEnabled && l.status === 'ACTIVE');
      set(list);
      choose(
        (list.find(l => l.id === new URLSearchParams(window.location.search).get('location')) || list[0])
          ?.id || ''
      );
    });
    return () => c.abort();
  }, [merchant]);
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Lịch dịch vụ</h1>
        {location && (
          <select
            aria-label="Chi nhánh"
            className={field + ' max-w-xs'}
            value={location}
            onChange={e => choose(e.target.value)}
          >
            {locations?.map(l => (
              <option
                key={l.id}
                value={l.id}
              >
                {l.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {location ? (
        <Agenda
          key={location}
          merchant={merchant}
          path={'/locations/' + location + '/appointments'}
        />
      ) : (
        <div className={box}>
          {error ||
            (!locations ? (
              'Đang tải…'
            ) : (
              <>
                Bật dịch vụ tại{' '}
                <Link
                  className="underline"
                  href="/seller/locations"
                >
                  Chi nhánh và giao hàng
                </Link>{' '}
                để nhận lịch hẹn.
              </>
            ))}
        </div>
      )}
    </div>
  );
}

function Agenda({ merchant, path }: { merchant: string; path: string }) {
  const { can } = useSeller();
  const [date, pick] = useState(() => dayKey());
  const [week, toggle] = useState(true);
  const [list, show] = useState<Booking[]>();
  const [staff, employees] = useState<Employee[]>();
  const [revision, reload] = useState(0);
  const [error, fail] = useState('');
  const [busy, lock] = useState(false);
  const count = week ? 7 : 1;
  const from = week ? plus(date, -((new Date(date).getUTCDay() + 6) % 7)) : date;
  const processOrders = can('PROCESS_ORDERS');
  useEffect(() => {
    const c = new AbortController();
    if (processOrders)
      sellerApi<Employee[]>(merchant, path + '/staff', { signal: c.signal }).then(r => {
        if (!c.signal.aborted && r.ok && r.data) employees(r.data);
      });
    return () => c.abort();
  }, [merchant, path, processOrders]);
  useEffect(() => {
    const c = new AbortController();
    const fetchList = async () => {
      const r = await sellerApi<Booking[]>(merchant, path + '?date=' + from + '&days=' + count, {
        signal: c.signal
      });
      if (c.signal.aborted) return;
      if (r.ok && r.data) {
        show(r.data);
        fail('');
      } else fail(r.error || 'Không tải được lịch.');
    };
    void fetchList();
    const timer = setInterval(fetchList, 30000);
    return () => {
      clearInterval(timer);
      c.abort();
    };
  }, [merchant, path, from, count, revision]);
  const on = (day: string) => list?.filter(b => dayKey(new Date(b.start)) === day) || [];
  const selected = on(date);
  const refresh = () => reload(v => v + 1);
  return (
    <>
      {can('MANAGE_HOURS_CONTACTS') && (
        <Hours
          merchant={merchant}
          path={path}
        />
      )}
      <section className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {['Ngày', 'Tuần'].map((s, i) => (
              <Button
                key={s}
                variant={week === !!i ? 'tonal' : 'text'}
                aria-pressed={week === !!i}
                onClick={() => toggle(!!i)}
              >
                {s}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="text"
              onClick={() => pick(plus(date, -count))}
            >
              Trước
            </Button>
            <input
              aria-label="Ngày xem lịch"
              className="rounded-xl border p-2"
              type="date"
              value={date}
              onChange={e => {
                if (e.target.value) pick(e.target.value);
              }}
            />
            <Button
              variant="text"
              onClick={() => pick(plus(date, count))}
            >
              Sau
            </Button>
            <Button
              variant="tonal"
              onClick={() => pick(dayKey())}
            >
              Hôm nay
            </Button>
          </div>
        </div>
        {error ? (
          <p role="alert">
            {error} <Button onClick={refresh}>Thử lại</Button>
          </p>
        ) : !list ? (
          <p>Đang tải lịch…</p>
        ) : (
          <>
            {week && (
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-7">
                {weekdays.map((s, i) => {
                  const day = plus(from, i),
                    items = on(day).filter(b =>
                      ['PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLATION_REQUESTED'].includes(b.status)
                    );
                  return (
                    <Button
                      key={day}
                      variant="text"
                      aria-pressed={day === date}
                      className={
                        '!h-auto min-h-24 !justify-start rounded-xl border p-2 text-left ' +
                        (day === date
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-stone-200')
                      }
                      onClick={() => pick(day)}
                    >
                      <span className="block min-w-0">
                        <span className="block text-xs">
                          {s} · {day.slice(8)}/{day.slice(5, 7)}
                        </span>
                        <strong className="my-1 block">{items.length} lịch</strong>
                        {items.slice(0, 3).map(b => (
                          <span
                            key={b.orderId}
                            className="block truncate text-xs"
                          >
                            {time(b.start)} {b.customer}
                          </span>
                        ))}
                      </span>
                    </Button>
                  );
                })}
              </div>
            )}
            <h2 className="border-t pt-4 font-semibold">
              Chi tiết ngày {date.split('-').reverse().join('/')}
            </h2>
            {!selected.length && (
              <p className="py-6 text-center text-stone-500">Chưa có lịch hẹn trong ngày này.</p>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {selected.map(b => (
                <article
                  className="min-w-0 space-y-3 rounded-xl bg-stone-50 p-3"
                  key={b.orderId}
                >
                  <h3 className="font-semibold">
                    {time(b.start)} · {b.service}
                  </h3>
                  <p>
                    {b.customer} · {formatOrderStatusVi(b.status)}
                  </p>
                  {processOrders && (
                    <AppointmentCard
                      key={b.orderId + b.version + b.status}
                      seller
                      orderId={b.orderId}
                      initial={b}
                      staff={staff}
                      onUpdate={refresh}
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    {processOrders && b.status === 'PENDING_CONFIRMATION' && (
                      <Button
                        className={green}
                        disabled={busy}
                        onClick={async () => {
                          lock(true);
                          const r = await clientApi('/orders/' + b.orderId + '/confirm', {
                            method: 'POST',
                            headers: { 'Idempotency-Key': crypto.randomUUID() }
                          });
                          lock(false);
                          if (!r.ok) toast.error(r.error || 'Không thể xác nhận lịch.');
                          else toast.success('Đã xác nhận lịch.');
                          refresh();
                        }}
                      >
                        Xác nhận lịch
                      </Button>
                    )}
                    <Link
                      className="text-emerald-800 underline"
                      href={'/seller/orders/' + b.orderId}
                    >
                      Quản lý đơn {b.code}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
