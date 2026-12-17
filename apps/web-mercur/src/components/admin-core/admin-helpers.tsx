'use client';

import * as React from 'react';
import { IconAlertCircle, IconInbox } from '@tabler/icons-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Skeleton } from './ui/skeleton';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

export function formatDateTimeVi(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function extractList<T>(payload: unknown): { items: T[]; total: number } {
  if (!payload) return { items: [], total: 0 };
  if (Array.isArray(payload)) return { items: payload as T[], total: payload.length };
  const obj = payload as Record<string, unknown>;
  const arr = (Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.content)
      ? obj.content
      : []) as T[];
  const total =
    typeof obj.totalElements === 'number'
      ? obj.totalElements
      : typeof obj.totalItems === 'number'
        ? obj.totalItems
        : typeof obj.total === 'number'
          ? obj.total
          : arr.length;
  return { items: arr, total };
}

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  APPROVED: 'Đã duyệt',
  OPEN: 'Đang mở',
  PENDING: 'Chờ duyệt',
  PENDING_REVIEW: 'Chờ duyệt',
  DRAFT: 'Bản nháp',
  SUSPENDED: 'Tạm khóa',
  HIDDEN: 'Đã ẩn',
  REJECTED: 'Từ chối',
  CLOSED: 'Đã đóng',
  RESOLVED: 'Đã xử lý',
  INACTIVE: 'Ngừng hoạt động',
  PAUSED: 'Tạm dừng',
  COMPLETED: 'Hoàn tất',
  PAID: 'Đã thanh toán',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Hết hạn',
  FULFILLED: 'Đã đáp ứng',
  MATCHED: 'Đã khớp',
  PRODUCT: 'Sản phẩm',
  SERVICE: 'Dịch vụ',
  STANDARD: 'Mới / Chuẩn',
  RESALE: 'Thanh lý',
  CITY: 'Thành phố',
  DISTRICT: 'Quận / Huyện',
  WARD: 'Phường / Xã',
  ZONE: 'Khu dân cư',
  BUILDING: 'Tòa nhà',
};

export function formatStatusLabelVi(status?: string | null): string {
  if (!status) return '—';
  const key = status.toUpperCase();
  return STATUS_LABELS[key] ?? status;
}

export function AdminStatusBadge({
  status,
  label,
}: {
  status?: string | null;
  label?: string;
}) {
  const key = (status || '').toUpperCase();
  let tone = 'bg-slate-500/10 text-slate-700 dark:text-slate-300';

  if (
    ['ACTIVE', 'APPROVED', 'COMPLETED', 'PAID', 'RESOLVED', 'DELIVERED', 'FULFILLED'].includes(key)
  ) {
    tone = 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
  } else if (
    ['SUSPENDED', 'REJECTED', 'FAILED', 'HIDDEN', 'CANCELLED', 'CANCELLED_BEFORE_CONFIRMATION'].includes(key)
  ) {
    tone = 'bg-rose-500/10 text-rose-700 dark:text-rose-400';
  } else if (['OPEN', 'PENDING', 'PENDING_REVIEW', 'PAUSED', 'PLACED', 'CONFIRMED'].includes(key)) {
    tone = 'bg-amber-500/10 text-amber-700 dark:text-amber-400';
  } else if (['PRODUCT', 'SERVICE', 'STANDARD', 'RESALE'].includes(key)) {
    tone = 'bg-blue-500/10 text-blue-700 dark:text-blue-400';
  }

  return (
    <Badge variant="secondary" className={tone}>
      {label ?? formatStatusLabelVi(status)}
    </Badge>
  );
}

export function AdminErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="border-destructive/40 bg-destructive/5">
      <CardContent className="flex flex-col gap-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 text-sm text-destructive">
          <IconAlertCircle className="size-5 shrink-0" />
          <span>{message}</span>
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Thử lại
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function AdminEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <IconInbox className="size-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-foreground">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AdminTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Card>
      <CardContent className="space-y-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-8 w-28" />
        </div>
        <div className="space-y-2 pt-2">
          {Array.from({ length: rows }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function ConfirmReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  confirmVariant = 'destructive',
  requireReason = true,
  reasonLabel = 'Lý do thực hiện (ghi nhận vào nhật ký kiểm toán)',
  reasonPlaceholder = 'Nhập lý do cụ thể tối thiểu 5 ký tự...',
  loading = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: 'default' | 'destructive';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  loading?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
}) {
  const [reason, setReason] = React.useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setReason('');
    onOpenChange(nextOpen);
  };

  const canSubmit = !loading && (!requireReason || reason.trim().length >= 3);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {requireReason && (
          <div className="space-y-2">
            <Label htmlFor="admin-action-reason">{reasonLabel}</Label>
            <Textarea
              id="admin-action-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              rows={3}
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Hủy
          </Button>
          <Button
            variant={confirmVariant}
            disabled={!canSubmit}
            onClick={() => void onConfirm(reason.trim())}
          >
            {loading ? 'Đang xử lý...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
