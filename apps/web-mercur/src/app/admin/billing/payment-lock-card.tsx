'use client';

import { useRef, useState } from 'react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { PaymentLockHistory } from './payment-lock-history';
import {
  PAYMENT_LOCK_PATH, lockPatch, lockSnapshot, paymentCreationLabel,
  type LockDetail, type LockSnapshot, type PaymentAvailability,
} from '@/lib/billing-payment-lock';
import { ConfirmReasonDialog } from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/admin-core/ui/card';

export type AdminPaymentState = Partial<PaymentAvailability> & { canManagePaymentLock?: boolean };

export function PaymentLockCard({ status, revision, onRefresh }: {
  status: AdminPaymentState | null; revision: number; onRefresh: () => Promise<void>;
}) {
  const [snapshot, setSnapshot] = useState<LockSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const requestInFlight = useRef(false);
  const [message, setMessage] = useState('');
  const known = typeof status?.paymentLocked === 'boolean';
  const canManage = known && status?.canManagePaymentLock === true;

  async function prepare() {
    if (!canManage || requestInFlight.current) return;
    requestInFlight.current = true; setBusy(true); setMessage('');
    try {
      const response = await clientApi<LockDetail>(PAYMENT_LOCK_PATH);
      const setting = response.ok ? lockSnapshot(response.data) : null;
      if (!setting || setting.locked !== status?.paymentLocked) {
        setMessage(response.status === 403 ? 'Bạn không có quyền thay đổi khóa thanh toán.'
          : 'Không xác nhận được trạng thái hiện tại. Hãy kiểm tra lại trước khi thay đổi.');
        await onRefresh();
      } else setSnapshot(setting);
    } finally { requestInFlight.current = false; setBusy(false); }
  }

  async function save(reason: string) {
    if (!canManage || !snapshot || requestInFlight.current) return;
    const patch = lockPatch(snapshot, reason);
    if (!patch) { toast.error('Nhập lý do từ 3 đến 500 ký tự.'); return; }
    requestInFlight.current = true; setBusy(true); setMessage('');
    try {
      const response = await clientApi(PAYMENT_LOCK_PATH, patch);
      setSnapshot(null);
      if (response.ok) toast.success(snapshot.locked ? 'Đã gỡ khóa tạo liên kết mới.' : 'Đã khóa tạo liên kết mới.');
      else setMessage([409, 412, 428].includes(response.status)
        ? 'Cài đặt đã thay đổi ở phiên khác. Hãy xem lại trạng thái trước khi xác nhận lại.'
        : response.status === 403 ? 'Bạn không có quyền thay đổi khóa thanh toán.'
        : 'Chưa xác nhận được thay đổi. Hãy kiểm tra trạng thái trước khi thử lại.');
      await onRefresh();
    } finally { requestInFlight.current = false; setBusy(false); }
  }

  return <section id="payment-lock" aria-labelledby="payment-lock-title" className="scroll-mt-20">
    <Card>
      <CardHeader>
        <CardTitle id="payment-lock-title">Khóa thanh toán online cho gói người bán</CardTitle>
        <CardDescription>Áp dụng cho liên kết payOS mới để mua hoặc gia hạn gói. Không thay đổi phương thức trả tiền khi nhận hàng hay chuyển khoản thỏa thuận của người mua.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          <Badge variant="outline">{!known ? 'Chưa rõ trạng thái khóa' : status?.paymentLocked ? 'Đang khóa' : 'Đã gỡ khóa'}</Badge>
          <span className="text-sm">{paymentCreationLabel(status)}</span>
        </div>
        <p className="text-sm text-muted-foreground">Khóa không hủy liên kết đã cấp hay dừng đối soát. Gỡ khóa không tự bật cổng thanh toán.</p>
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        {canManage && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void prepare()}>
          {status?.paymentLocked ? 'Gỡ khóa tạo liên kết' : 'Khóa tạo liên kết'}
        </Button>}
        {canManage && <div className="space-y-2 text-sm">
          <Button variant="link" size="xs" aria-expanded={showHistory} onClick={() => setShowHistory(v => !v)}>
            {showHistory ? 'Ẩn lịch sử thay đổi' : 'Xem lịch sử thay đổi'}
          </Button>
          {showHistory && <PaymentLockHistory key={revision} revision={revision} />}
        </div>}
        {snapshot && <ConfirmReasonDialog open onOpenChange={(open) => { if (!open && !busy) setSnapshot(null); }}
          title={snapshot.locked ? 'Gỡ khóa tạo liên kết payOS?' : 'Khóa tạo liên kết payOS?'}
          description={snapshot.locked
            ? 'Nếu cổng thanh toán đã sẵn sàng, chủ cửa hàng có thể tạo liên kết trả phí gói mới sau khi bạn xác nhận.'
            : 'Chủ cửa hàng sẽ không thể tạo liên kết mới. Hóa đơn và liên kết đã cấp vẫn có thể được đối soát.'}
          confirmLabel={snapshot.locked ? 'Gỡ khóa' : 'Khóa liên kết mới'}
          confirmVariant={snapshot.locked ? 'default' : 'destructive'}
          reasonPlaceholder="Nhập lý do, từ 3 đến 500 ký tự…" loading={busy} onConfirm={save} />}
      </CardContent>
    </Card>
  </section>;
}
