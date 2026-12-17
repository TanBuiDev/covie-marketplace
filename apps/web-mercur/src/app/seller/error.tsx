'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowPath, ExclamationCircle } from '@medusajs/icons';

export default function SellerErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="ms-surface max-w-md space-y-4 p-6 text-center">
        <div
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: 'var(--ms-tag-red-bg)', color: 'var(--ms-tag-red-text)' }}
        >
          <ExclamationCircle className="h-5 w-5" />
        </div>
        <h2 className="text-[16px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
          Không thể tải trang quản trị cửa hàng
        </h2>
        <p className="text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
          {error?.message || 'Đã xảy ra lỗi ngoài ý muốn. Vui lòng thử tải lại hoặc quay về tổng quan.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-medium text-white"
            style={{ backgroundColor: 'var(--ms-brand)' }}
          >
            <ArrowPath className="h-3.5 w-3.5" /> Thử lại
          </button>
          <Link
            href="/seller"
            className="inline-flex h-9 items-center rounded-md border px-3.5 text-[13px] font-medium"
            style={{
              borderColor: 'var(--ms-border-base)',
              color: 'var(--ms-fg-base)',
            }}
          >
            Về tổng quan Seller
          </Link>
        </div>
      </div>
    </div>
  );
}
