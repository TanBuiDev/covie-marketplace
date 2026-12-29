'use client';

import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Crosshair, MapPin, Package, Search, Store, Wrench } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';

import { Button } from '@/components/atoms/Button/Button';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { COVIE_DISCOVERY_AREA_PRESETS, ALL_PUBLIC_COVIE_AREA, PUBLIC_BROWSE_RADIUS_METERS, NEARBY_RADIUS_METERS, isPublicBrowseScope } from '@/lib/covie-areas';
import { hitAvailabilityLabel, hitUrl, labels, searchHistory, type Hit, type Point } from '@/lib/nearby';

import { useStorefront } from './StorefrontContext';

const MapView = dynamic(() => import('./BranchMap'), {
  ssr: false,
  loading: () => <div className="grid h-80 place-items-center rounded-xl bg-white">Đang mở bản đồ…</div>
});
type Address = { id: string; label?: string; addressText: string; latitude: number; longitude: number };
type Origin = Point & { label: string; addressId?: string; source: string };
const control = 'h-11 min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900';
const icons = { SHOP: Store, PRODUCT: Package, SERVICE: Wrench };
function distance(m: number) {
  return m < 1000 ? m + ' m' : (m / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' km';
}

export function Nearby({ initial, locate }: { initial: string; locate: boolean }) {
  const { user, activeArea, isAuthLoading, selectAreaPreset } = useStorefront();
  const owner = user?.id || user?.userId;
  const [query, setQuery] = useState(initial);
  const [typing, compose] = useState(false);
  const [radius, setRadius] = useState(() => isPublicBrowseScope(activeArea) ? PUBLIC_BROWSE_RADIUS_METERS : NEARBY_RADIUS_METERS);
  const [open, toggleOpen] = useState(false);
  const [delivery, toggleDelivery] = useState(false);
  const [kind, choose] = useState('ALL');
  const [saved, save] = useState<{ owner: string; rows: Address[] }>();
  const [chosen, move] = useState<Origin>();
  const [busy, setBusy] = useState(false);
  const [notice, warn] = useState('');
  const [logs, history] = useState<string[]>([]);
  const [result, replace] = useState<{ key: string; rows: Hit[]; error?: string }>();
  const [retry, refresh] = useState(0);
  const [selected, pick] = useState<string>();
  const [expanded, expand] = useState(false);
  const [showHints, hints] = useState(false);
  const gps = useRef(0);
  const addresses = owner && saved?.owner === owner ? saved.rows : [];
  const origin =
    chosen && (!chosen.addressId || addresses.some(a => a.id === chosen.addressId))
      ? chosen
      : { ...activeArea, source: activeArea.id, addressId: undefined };
  const position = origin.addressId
    ? 'addressId=' + origin.addressId
    : 'lat=' + origin.lat + '&lng=' + origin.lng;
  const key =
    position +
    '&radiusMeters=' +
    radius +
    '&q=' +
    encodeURIComponent(query.trim()) +
    '&openNow=' +
    open +
    '&delivery=' +
    delivery;
  useEffect(() => {
    if (isAuthLoading) return;
    if (initial) searchHistory(owner, initial);
    if (!owner) return;
    const c = new AbortController();
    clientApi<Address[]>('/me/addresses', { signal: c.signal }).then(r => {
      if (!c.signal.aborted && r.data) save({ owner, rows: r.data });
    });
    return () => c.abort();
  }, [owner, isAuthLoading, initial]);
  const requestGps = useCallback(() => {
    const seq = ++gps.current;
    if (!navigator.geolocation) {
      warn('Trình duyệt không hỗ trợ định vị. Hãy chọn điểm trên bản đồ.');
      return;
    }
    setBusy(true);
    warn('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (seq !== gps.current) return;
        move({ lat: coords.latitude, lng: coords.longitude, label: 'Vị trí hiện tại', source: 'gps' });
        setBusy(false);
        pick(undefined);
      },
      () => {
        if (seq === gps.current) {
          warn('Không lấy được vị trí. Hãy cho phép định vị hoặc chọn điểm trên bản đồ.');
          setBusy(false);
        }
      },
      { timeout: 9000, maximumAge: 30000, enableHighAccuracy: true }
    );
  }, []);
  useEffect(() => {
    const timer = locate ? window.setTimeout(requestGps, 0) : undefined;
    return () => {
      window.clearTimeout(timer);
      gps.current = -1;
    };
  }, [locate, requestGps]);
  const point = useCallback((p: Point) => {
    gps.current++;
    setBusy(false);
    warn('');
    pick(undefined);
    move({ ...p, source: 'pin', label: 'Điểm đã ghim' });
  }, []);
  useEffect(() => {
    if (typing) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      const res = await clientApi<Hit[]>('/catalog/nearby?' + key, { signal: c.signal });
      if (!c.signal.aborted) {
        replace({
          key,
          rows: res.data || [],
          error: res.ok ? undefined : res.error || 'Không tải được kết quả.'
        });
        pick(undefined);
        expand(false);
      }
    }, 240);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [key, typing, retry]);
  const pending = result?.key !== key;
  const hits = useMemo(
    () => (pending ? [] : result?.rows.filter(h => !h.suggestion) || []),
    [pending, result]
  );
  const filtered = useMemo(() => hits.filter(h => kind === 'ALL' || h.kind === kind), [kind, hits]);
  const branches = useMemo(
    () => Array.from(new Map(filtered.map(h => [h.branchId, h])).values()),
    [filtered]
  );
  const active = branches.find(b => b.branchId === selected);
  const list = active ? filtered.filter(h => h.branchId === selected) : filtered;
  const suggestions = Array.from(new Set(result?.rows.filter(h => h.suggestion).map(h => h.name)));
  function submit(text: string) {
    setQuery(text);
    choose('ALL');
    pick(undefined);
    hints(false);
    if (text.trim()) history(searchHistory(owner, text));
  }
  return (
    <main
      id="main-content"
      className="mercur-container pb-16 pt-7"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="covie-type-section">{origin.source === ALL_PUBLIC_COVIE_AREA.id ? 'Khám phá TP.HCM' : 'Khám phá quanh bạn'}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-600">
            <MapPin size={16} />
            {origin.label} · {origin.source === ALL_PUBLIC_COVIE_AREA.id ? 'Bán kính từ trung tâm TP.HCM, không dùng vị trí của bạn' : 'Khoảng cách đường thẳng'}
          </p>
        </div>
        <Button
          type="button"
          variant="tonal"
          disabled={busy}
          onClick={requestGps}
          className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-sm text-emerald-900"
        >
          <Crosshair size={17} />
          {busy ? 'Đang định vị…' : 'Dùng vị trí hiện tại'}
        </Button>
      </div>
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
        >
          {notice}
        </p>
      )}
      <section
        aria-label="Tìm kiếm và bộ lọc"
        className="mb-5 rounded-2xl border border-[#dedad1] bg-white p-4"
      >
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_140px]">
          <form
            className="relative flex min-w-0 gap-2"
            onBlur={e => {
              if (!e.currentTarget.contains(e.relatedTarget)) hints(false);
            }}
            onSubmit={e => {
              e.preventDefault();
              if (!typing) submit(query);
            }}
          >
            <input
              type="search"
              aria-label="Tìm quanh đây"
              className={control + ' w-full flex-1'}
              placeholder="Tên món, dịch vụ, cửa hàng…"
              maxLength={120}
              value={query}
              onCompositionStart={() => compose(true)}
              onCompositionEnd={() => compose(false)}
              onFocus={() => {
                history(searchHistory(owner));
                hints(true);
              }}
              onKeyDown={e => {
                if (e.key === 'Escape') hints(false);
              }}
              onChange={e => {
                setQuery(e.target.value);
                hints(true);
                choose('ALL');
              }}
            />
            <Button
              type="submit"
              aria-label="Tìm quanh vị trí đã chọn"
              className="grid size-11 place-items-center rounded-xl bg-emerald-700 p-0 text-white"
            >
              <Search size={18} />
            </Button>
            {showHints &&
              !pending &&
              (query.trim() ? hits.length || suggestions.length : logs.length) > 0 && (
                <div className="absolute left-0 right-0 top-12 z-20 max-h-72 overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 text-sm shadow-lg">
                  <div className="flex items-center justify-between px-3 py-1 text-xs text-stone-600">
                    {query.trim() ? (hits.length ? 'Gợi ý' : 'Có phải bạn muốn tìm?') : 'Tìm gần đây'}
                    {!query.trim() && (
                      <Button
                        type="button"
                        variant="text"
                        onClick={() => history(searchHistory(owner, ''))}
                      >
                        Xóa lịch sử
                      </Button>
                    )}
                  </div>
                  {(query.trim()
                    ? hits.length
                      ? Array.from(new Set(hits.map(h => h.name))).slice(0, 5)
                      : suggestions
                    : logs
                  ).map(t => (
                    <Button
                      type="button"
                      key={t}
                      className="block w-full truncate text-left text-sm hover:bg-emerald-50"
                      variant="text"
                      onClick={() => submit(t)}
                    >
                      {t}
                    </Button>
                  ))}
                </div>
              )}
          </form>
          <select
            className={control}
            aria-label="Tâm tìm kiếm"
            value={origin.source}
            onChange={e => {
              const value = e.target.value;
              const addr = addresses.find(a => a.id === value);
              const area = COVIE_DISCOVERY_AREA_PRESETS.find(a => a.id === value);
              gps.current++;
              setBusy(false);
              warn('');
              pick(undefined);
              if (addr)
                move({
                  lat: addr.latitude,
                  lng: addr.longitude,
                  label: addr.label || addr.addressText,
                  addressId: addr.id,
                  source: addr.id
                });
              if (area) {
                move({ ...area, source: area.id });
                setRadius(isPublicBrowseScope(area) ? PUBLIC_BROWSE_RADIUS_METERS : NEARBY_RADIUS_METERS);
              }
            }}
          >
            {['pin', 'gps'].includes(origin.source) && <option value={origin.source}>{origin.label}</option>}
            {addresses.map(a => (
              <option
                key={a.id}
                value={a.id}
              >
                {a.label} · {a.addressText}
              </option>
            ))}
            {COVIE_DISCOVERY_AREA_PRESETS.filter(a => a.inCoverage || a.id === origin.source).map(a => (
              <option
                key={a.id}
                value={a.id}
              >
                {a.label}
              </option>
            ))}
          </select>
          <select
            className={control}
            aria-label="Bán kính"
            value={radius}
            onChange={e => setRadius(Number(e.target.value))}
          >
            {[500, 1000, 3000, 5000, 10000, 20000, 50000].map(m => (
              <option
                key={m}
                value={m}
              >
                Trong {distance(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-emerald-700"
              checked={open}
              onChange={e => toggleOpen(e.target.checked)}
            />
            Đang mở cửa
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-emerald-700"
              checked={delivery}
              onChange={e => {
                toggleDelivery(e.target.checked);
                choose('ALL');
              }}
            />
            Giao hàng đến điểm này
          </label>
          <Link
            className="text-emerald-800 underline"
            href={user ? '/me/addresses' : '/login?next=/nearby'}
          >
            {user ? 'Quản lý địa chỉ' : 'Đăng nhập để chọn địa chỉ'}
          </Link>
        </div>
        {delivery && (
          <p className="mt-2 text-xs text-stone-600">
            Chỉ tính giao sản phẩm tận nơi.{' '}
            {origin.addressId
              ? 'Đã kiểm tra bán kính và địa bàn của địa chỉ.'
              : 'Chọn địa chỉ đã lưu để kiểm tra thêm vùng giao theo địa bàn.'}
          </p>
        )}
      </section>
      <div className="mb-4 flex flex-wrap gap-2">
        {['ALL', 'PRODUCT', 'SERVICE', 'SHOP'].map(t => (
          <Button
            key={t}
            type="button"
            variant="text"
            aria-pressed={kind === t}
            onClick={() => {
              choose(t);
              pick(undefined);
              expand(false);
            }}
            className={
              'rounded-full border px-3 text-sm ' +
              (kind === t ? 'border-emerald-800 bg-emerald-800 text-white' : 'border-stone-300 bg-white')
            }
          >
            {t === 'ALL' ? 'Tất cả' : labels[t as Hit['kind']]}{' '}
            {!pending && hits.filter(h => t === 'ALL' || h.kind === t).length}
          </Button>
        ))}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
        <div className="min-w-0 lg:sticky lg:top-32 lg:col-start-2 lg:row-start-1">
          <MapView
            origin={origin}
            radius={radius}
            branches={branches}
            selected={active?.branchId}
            onPick={pick}
            onPoint={point}
          />
          <p className="mt-2 text-xs text-stone-600">
            Chấm xanh dương là tâm tìm kiếm. Chọn cụm tròn để phóng to, chọn ghim để xem chi nhánh hoặc chạm
            bản đồ để đổi tâm.
          </p>
        </div>
        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
          {active && (
            <Button
              variant="tonal"
              onClick={() => pick(undefined)}
            >
              Xem lại tất cả chi nhánh
            </Button>
          )}
          {pending ? (
            <p role="status">Đang tìm quanh {origin.label}…</p>
          ) : result?.error ? (
            <p role="alert">
              {result.error}{' '}
              <Button
                variant="text"
                onClick={() => refresh(retry + 1)}
              >
                Thử lại
              </Button>
            </p>
          ) : (
            <>
              {!list.length && (
                <div className="rounded-xl border border-stone-200 bg-white p-6">
                  <h2 className="text-lg font-semibold">Chưa có kết quả phù hợp</h2>
                  <p className="my-2 text-sm text-stone-600">Thử tăng bán kính hoặc bỏ bớt bộ lọc. Bạn cũng có thể xem danh mục công khai toàn TP.HCM.</p>
                  <Button
                    variant="tonal"
                    onClick={() => {
                      toggleOpen(false);
                      toggleDelivery(false);
                      setRadius(50000);
                      choose('ALL');
                    }}
                  >
                    Tìm trong 50 km và đặt lại bộ lọc
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    onClick={() => {
                      gps.current++;
                      setBusy(false);
                      warn('');
                      pick(undefined);
                      move({ ...ALL_PUBLIC_COVIE_AREA, source: ALL_PUBLIC_COVIE_AREA.id });
                      selectAreaPreset(ALL_PUBLIC_COVIE_AREA.id);
                      setRadius(PUBLIC_BROWSE_RADIUS_METERS);
                      toggleOpen(false);
                      toggleDelivery(false);
                      choose('ALL');
                    }}
                    data-testid="nearby-reset-area"
                  >
                    Về mọi khu vực tại TP.HCM
                  </Button>
                </div>
              )}
              {query.trim() && suggestions.length > 0 && !hits.length && (
                <div>
                  <p className="mb-2 font-semibold">Có phải bạn muốn tìm?</p>
                  {suggestions.map(t => (
                    <Button
                      key={t}
                      variant="text"
                      className="text-emerald-800 underline"
                      onClick={() => submit(t)}
                    >
                      {t}
                    </Button>
                  ))}
                </div>
              )}
              {list.slice(0, expanded ? list.length : 10).map(h => {
                const Icon = icons[h.kind];
                const n = branches.findIndex(b => b.branchId === h.branchId) + 1;
                return (
                  <article
                    key={h.id + h.branchId}
                    className="flex min-w-0 items-start gap-3 rounded-2xl border border-[#dedad1] bg-white p-4 hover:border-emerald-600"
                  >
                    <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-emerald-50 text-emerald-800 sm:size-20">
                      {h.imageId ? (
                        <CatalogMediaImage
                          alt=""
                          className="size-full"
                          surface="thumbnail"
                          src={'/api/v1/catalog/items/' + h.id + '/images/' + h.imageId}
                        />
                      ) : (
                        <Icon size={24} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-stone-600">
                        {labels[h.kind]}
                        <Button
                          variant="text"
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-900"
                          onClick={() => {
                            pick(h.branchId);
                            document
                              .querySelector('[aria-label="Bản đồ chi nhánh"]')
                              ?.scrollIntoView({ block: 'center' });
                          }}
                        >
                          <MapPin size={13} />
                          {n} · {distance(h.meters)}
                        </Button>
                      </div>
                      <Link
                        className="block break-words text-base font-semibold hover:text-emerald-800"
                        href={hitUrl(h)}
                        onClick={() => {
                          if (query.trim()) searchHistory(owner, query);
                        }}
                      >
                        {h.name}
                      </Link>
                      {hitAvailabilityLabel(h) ? <p className="text-sm font-semibold text-[#942F28]">{hitAvailabilityLabel(h)}</p> : h.price != null && <p className="font-bold text-emerald-800">{formatVnd(h.price)}</p>}
                      <p className="mt-1 break-words text-xs leading-5 text-stone-600">
                        {h.branch} · {h.address}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-x-2 text-xs">
                        <span className={h.open ? 'text-emerald-800' : 'text-stone-600'}>
                          {h.open == null ? 'Chưa có giờ hôm nay' : h.open ? 'Đang mở cửa' : 'Đã đóng cửa'}
                        </span>
                        {h.delivers && h.kind !== 'SERVICE' && (
                          <span className="text-emerald-800">Giao đến đây</span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
              {list.length > 10 && !expanded && (
                <Button
                  variant="tonal"
                  onClick={() => expand(true)}
                >
                  Xem thêm {list.length - 10} kết quả
                </Button>
              )}
              {hits.some(h => hits.filter(x => x.kind === h.kind).length === 24) && (
                <p className="text-xs">
                  Hiển thị tối đa 24 kết quả mỗi nhóm. Thu hẹp vùng để tìm cụ thể hơn.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
