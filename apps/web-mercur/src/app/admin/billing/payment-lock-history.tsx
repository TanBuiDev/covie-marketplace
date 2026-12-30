'use client';

import { useState } from 'react';
import { useAdminRead } from '@/components/admin-core/use-admin-read';
import { formatDateTimeVi } from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { PAYMENT_LOCK_PATH } from '@/lib/billing-payment-lock';

type Change = {
  id: string; oldValue?: boolean; newValue: boolean; changedAt: string; changedByUserId: string; reason?: string;
};
type ChangePage = { content: Change[]; totalPages: number };
const label = (v: boolean | undefined) => v === true ? 'Đang khóa' : v === false ? 'Đã gỡ khóa' : 'Không xác định';

export function PaymentLockHistory({revision}: {revision: number}) {
  const [page, setPage] = useState(0);
  const read = useAdminRead<ChangePage>(PAYMENT_LOCK_PATH + '/history?scopeType=GLOBAL&page=' + page + '&size=10', revision);
  if (!read) return <p role="status">Đang tải lịch sử thay đổi…</p>;
  if (read.status === 404 || (read.ok && read.data?.content?.length === 0 && page === 0))
    return <p>Chưa ghi nhận thay đổi nào.</p>;
  if (!read.ok || !Array.isArray(read.data?.content))
    return <p role="alert">Không thể đọc lịch sử. Hãy làm mới và kiểm tra lại.</p>;
  const {content,totalPages} = read.data;
  return <div className="space-y-2 rounded-lg border p-3">
    <ol className="divide-y">
      {content.map(row => <li key={row.id} className="space-y-1 py-2">
        <p className="font-medium">{label(row.oldValue)} → {label(row.newValue)}</p>
        <p className="break-words">{row.reason || 'Không có lý do được ghi nhận.'}</p>
        <p className="break-all text-xs text-muted-foreground">
          {formatDateTimeVi(row.changedAt)} · Người thực hiện: {row.changedByUserId}
        </p>
      </li>)}
    </ol>
    {totalPages > 1 && <div className="flex items-center gap-2">
      <Button size="xs" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Trang trước</Button>
      <span>Trang {page + 1}/{totalPages}</span>
      <Button size="xs" variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage(p => p + 1)}>Trang sau</Button>
    </div>}
  </div>;
}
