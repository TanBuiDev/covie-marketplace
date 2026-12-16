"use client";

import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import styles from "@/features/auth/session-list.module.css";

export default function SessionsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className={styles.page}>
      <ErrorState
        title="Không thể tải phiên đăng nhập"
        description="Vui lòng thử lại để kiểm tra các thiết bị đang đăng nhập."
        action={
          <>
            <Button variant="secondary" size="md" type="button" onClick={retry}>
              Thử lại
            </Button>
            <Button variant="ghost" size="md" href="/me">
              Quay lại hồ sơ
            </Button>
          </>
        }
      />
    </main>
  );
}
