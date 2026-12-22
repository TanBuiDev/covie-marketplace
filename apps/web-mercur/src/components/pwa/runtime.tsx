'use client';

import { useEffect, useState } from 'react';

import { Check, Download, WifiOff } from 'lucide-react';

import { Button } from '@/components/atoms/Button/Button';

interface Prompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
let promptEvent: Prompt | undefined;
let installed = false;
const changed = () => window.dispatchEvent(new Event('covie-install'));
export function PwaRuntime() {
  const [offline, show] = useState(false);
  useEffect(() => {
    if ('serviceWorker' in navigator && isSecureContext)
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    const offline = () => show(!navigator.onLine);
    const ready = (e: Event) => {
      e.preventDefault();
      promptEvent = e as Prompt;
      changed();
    };
    const complete = () => {
      installed = true;
      promptEvent = undefined;
      changed();
    };
    const message = (e: MessageEvent) => {
      if (e.data === 'covie-inbox') window.dispatchEvent(new Event('covie-inbox'));
    };
    offline();
    window.addEventListener('offline', offline);
    window.addEventListener('online', offline);
    window.addEventListener('beforeinstallprompt', ready);
    window.addEventListener('appinstalled', complete);
    navigator.serviceWorker?.addEventListener('message', message);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', offline);
      window.removeEventListener('beforeinstallprompt', ready);
      window.removeEventListener('appinstalled', complete);
      navigator.serviceWorker?.removeEventListener('message', message);
    };
  }, []);
  return offline ? (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[1000] flex justify-center gap-2 bg-amber-100 p-2 text-center text-sm text-amber-950"
    >
      <WifiOff size={18} />
      Ngoại tuyến · Dữ liệu có thể chưa cập nhật.
    </div>
  ) : null;
}

export function Install() {
  const [mode, set] = useState('manual');
  const [ios, apple] = useState(false);
  useEffect(() => {
    const sync = () =>
      set(
        installed ||
          matchMedia('(display-mode: standalone)').matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone
          ? 'installed'
          : promptEvent
            ? 'ready'
            : 'manual'
      );
    const init = () => {
      apple(
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      );
      sync();
    };
    init();
    window.addEventListener('covie-install', sync);
    return () => window.removeEventListener('covie-install', sync);
  }, []);
  return (
    <section className="rounded-3xl bg-emerald-950 p-5 text-white">
      <div className="flex items-center gap-3">
        <span
          className="size-14 shrink-0 rounded-2xl bg-white bg-cover"
          style={{ backgroundImage: 'url(/brand/covie/icon-192.png)' }}
        />
        <div>
          <h2 className="text-lg font-bold">
            {mode === 'installed' ? 'CoVie đã được cài đặt' : 'Cài đặt CoVie'}
          </h2>
          <p className="text-sm text-emerald-100">Mở nhanh từ màn hình chính.</p>
        </div>
      </div>
      {mode === 'installed' ? (
        <Check className="mt-3" />
      ) : mode === 'ready' ? (
        <Button
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white text-emerald-900 hover:bg-emerald-50"
          onClick={async () => {
            const event = promptEvent;
            if (!event) return;
            promptEvent = undefined;
            try {
              await event.prompt();
              await event.userChoice;
            } finally {
              changed();
            }
          }}
        >
          <Download size={18} />
          Cài CoVie
        </Button>
      ) : (
        <p className="mt-4 text-sm leading-6">
          {ios
            ? 'Trong Safari, chọn Chia sẻ → Thêm vào màn hình chính. Sau đó mở CoVie từ biểu tượng mới để bật thông báo.'
            : 'Mở menu trình duyệt và chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính” nếu có. Trên iPhone, mở Safari và chọn Chia sẻ → Thêm vào màn hình chính.'}
        </p>
      )}
    </section>
  );
}
