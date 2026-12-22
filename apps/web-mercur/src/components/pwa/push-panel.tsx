'use client';

import { useEffect, useState } from 'react';

import { BellRing, ChevronDown, ClipboardList, Clock, MessageCircle, ShoppingBag, Tags } from 'lucide-react';

import { Button } from '@/components/atoms/Button/Button';
import { clientApi } from '@/lib/covie-api';

import { Install } from './runtime';

const groups = [
  ['NEW_ORDER', 'Đơn hàng mới', ShoppingBag],
  ['MESSAGE', 'Tin nhắn mới', MessageCircle],
  ['QUOTE', 'Báo giá nhu cầu', Tags],
  ['ORDER_STATUS', 'Trạng thái đơn hàng', ClipboardList],
  ['APPOINTMENT', 'Lịch hẹn và nhắc lịch', Clock]
] as const;
type Settings = { publicKey?: string; subscribed: boolean; muted: string[] };
function decode(key: string) {
  const base = key.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(base.padEnd(Math.ceil(base.length / 4) * 4, '=')), c => c.charCodeAt(0));
}
export function PushPanel() {
  const [settings, set] = useState<Settings>();
  const [problem, fail] = useState('');
  const [status, note] = useState('');
  const [connecting, connectingNow] = useState(false);
  const [busy, lock] = useState(false);
  const [reload, retry] = useState(0);
  const [device, connected] = useState(false);
  const [reason, explain] = useState('');
  useEffect(() => {
    const c = new AbortController();
    async function init() {
      const res = await clientApi<Settings>('/me/push', { signal: c.signal });
      if (c.signal.aborted) return;
      if (!res.ok || !res.data) return fail(res.error || 'Không tải được cài đặt.');
      set(res.data);
      if (!isSecureContext) return explain('Cần HTTPS hoặc localhost để bật thông báo.');
      if (!('PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator))
        return explain(
          'Trình duyệt chưa hỗ trợ thông báo. Trên iPhone, thêm CoVie vào màn hình chính rồi mở từ biểu tượng mới.'
        );
      if (!res.data.publicKey) return explain('Máy chủ chưa cấu hình thông báo đẩy.');
      if (Notification.permission === 'denied')
        return explain('Thông báo đang bị chặn. Hãy cho phép CoVie trong cài đặt trình duyệt rồi tải lại.');
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (!c.signal.aborted) connected(Boolean(sub) && Notification.permission === 'granted');
      } catch {
        explain('Không kiểm tra được quyền thông báo trên thiết bị.');
      }
    }
    void init();
    return () => c.abort();
  }, [reload]);
  const enabled = device && settings?.subscribed;
  async function changeDevice() {
    if (!settings || busy) return;
    lock(true);
    fail('');
    note('');
    let created: PushSubscription | undefined;
    connectingNow(true);
    try {
      if (!settings.subscribed || (!device && !reason)) {
        if (!settings.publicKey || (await Notification.requestPermission()) !== 'granted')
          throw Error('Chưa được cấp quyền. Bạn vẫn có thể xem thông báo tại đây.');
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(Error('Chưa sẵn sàng. Hãy tải lại trang và thử lại.')), 8000)
          )
        ]);
        const key = decode(settings.publicKey);
        let sub = await reg.pushManager.getSubscription();
        const oldKey = sub?.options.applicationServerKey;
        if (sub && oldKey && new Uint8Array(oldKey).join() !== key.join()) {
          await sub.unsubscribe();
          sub = null;
        }
        if (!sub) {
          sub = await Promise.race([
            reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(Error('Đăng ký quá lâu. Hãy kiểm tra kết nối và thử lại.')), 65000)
            )
          ]);
          created = sub;
        }
        const r = await clientApi<Settings>('/me/push/device', {
          method: 'PUT',
          body: { endpoint: sub.endpoint }
        });
        if (!r.ok || !r.data?.subscribed) throw Error(r.error || 'Không lưu được thiết bị.');
        connected(true);
        set(r.data);
        note('Đã bật thông báo trên thiết bị này.');
      } else {
        const r = await clientApi<Settings>('/me/push/device', { method: 'DELETE' });
        if (!r.ok || !r.data) throw Error(r.error || 'Chưa tắt được thông báo.');
        connected(false);
        set(r.data);
        note('Đã tắt thông báo trên thiết bị này.');
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration('/');
          const sub = await reg?.pushManager?.getSubscription();
          await sub?.unsubscribe();
        }
      }
    } catch (e) {
      await created?.unsubscribe().catch(() => {});
      fail(
        e instanceof DOMException
          ? 'Trình duyệt không kết nối được dịch vụ thông báo. Kiểm tra quyền và kết nối mạng.'
          : (e as Error).message
      );
    } finally {
      connectingNow(false);
      lock(false);
    }
  }
  async function changeCategory(id: string) {
    if (!settings || busy) return;
    lock(true);
    fail('');
    note('');
    const muted = settings.muted.includes(id)
      ? settings.muted.filter(k => k !== id)
      : [...settings.muted, id];
    const r = await clientApi<Settings>('/me/push/preferences', { method: 'PUT', body: { muted } });
    lock(false);
    if (!r.ok || !r.data) return fail(r.error || 'Không lưu được tùy chọn.');
    set(r.data);
    note('Đã lưu tùy chọn thông báo.');
  }
  return (
    <div className="mb-4 grid min-w-0 gap-3">
      <Install />
      <section className="min-w-0 space-y-3 rounded-3xl border border-stone-200 bg-white p-4 text-sm text-stone-900 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-bold">
            <BellRing
              size={18}
              className="text-emerald-700"
            />
            Thông báo trên thiết bị
          </h2>
          {settings && (!reason || settings.subscribed) && (
            <Button
              type="button"
              className={
                'min-h-11 rounded-full px-5 text-sm ' +
                (enabled
                  ? 'bg-stone-100 text-stone-800 hover:bg-stone-200'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800')
              }
              disabled={busy}
              onClick={changeDevice}
            >
              {connecting ? 'Đang kết nối…' : enabled || reason ? 'Tắt thông báo' : 'Bật thông báo'}
            </Button>
          )}
        </div>
        <p className="text-stone-600">
          {reason ||
            (enabled
              ? 'Đang bật cho phiên đăng nhập này.'
              : 'Nhận cập nhật ngay cả khi không mở CoVie. Sau khi đăng xuất, bạn cần bật lại.')}
        </p>
        {enabled && !reason && (
          <Button
            variant="text"
            disabled={busy}
            className="min-h-11 rounded-full border border-emerald-700/40 text-sm"
            onClick={async () => {
              lock(true);
              fail('');
              note('');
              const res = await clientApi('/me/push/test', { method: 'POST' });
              lock(false);
              if (res.ok) note('Đã gửi yêu cầu thử. Kiểm tra thông báo của thiết bị này.');
              else fail(res.error || 'Chưa thể gửi thử.');
            }}
          >
            Gửi thử đến thiết bị này
          </Button>
        )}
        {settings && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 border-t pt-2 font-semibold">
              Loại thông báo ({groups.length - settings.muted.length}/{groups.length})
              <ChevronDown size={16} />
            </summary>
            <p className="pb-2 text-xs text-stone-500">
              Áp dụng cho thông báo đẩy trên mọi thiết bị của tài khoản. Hộp thư vẫn giữ đầy đủ cập nhật.
            </p>
            {groups.map(([id, label, Icon]) => (
              <label
                className="flex min-h-12 cursor-pointer items-center gap-2 border-t border-stone-100"
                key={id}
              >
                <Icon
                  size={17}
                  className="text-emerald-700"
                />
                <span className="flex-1">{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  disabled={busy}
                  checked={!settings.muted.includes(id)}
                  onChange={() => changeCategory(id)}
                  className="peer sr-only"
                />
                <span className="h-6 w-11 rounded-full bg-stone-300 p-1 transition-colors after:block after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-emerald-700 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600 peer-focus-visible:ring-offset-2" />
              </label>
            ))}
          </details>
        )}
        {status && (
          <p
            role="status"
            className="text-emerald-800"
          >
            {status}
          </p>
        )}
        {problem && (
          <p
            role="alert"
            className="text-red-800"
          >
            {problem}{' '}
            {!settings && (
              <Button
                variant="text"
                onClick={() => {
                  fail('');
                  retry(v => v + 1);
                }}
              >
                Thử lại
              </Button>
            )}
          </p>
        )}
      </section>
    </div>
  );
}
