"use client";

import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";

export default function SellerError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="seller-entry">
      <ErrorState
        title="Không thể tải Seller Center"
        description="Dữ liệu hoặc quyền truy cập có thể đã thay đổi. Hãy thử tải lại phần này."
        action={
          <Button variant="secondary" size="md" type="button" onClick={reset}>
            Thử lại
          </Button>
        }
      />
    </main>
  );
}
