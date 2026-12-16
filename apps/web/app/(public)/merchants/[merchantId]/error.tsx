"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import styles from "@/features/merchant/merchant-profile-states.module.css";

export default function MerchantProfileError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className={styles.error}>
      <header>
        <Button variant="ghost" size="sm" href="/search" aria-label="Quay lại">
          ‹
        </Button>
        <h1>Cửa hàng</h1>
      </header>
      <div>
        <strong>Chưa thể tải hồ sơ công khai</strong>
        <p>Cửa hàng có thể tạm ngừng hiển thị hoặc kết nối đang gián đoạn.</p>
        <section>
          <Button variant="secondary" href="/search">
            Về khám phá
          </Button>
          <Button variant="primary" onClick={reset}>
            Thử lại
          </Button>
        </section>
      </div>
    </main>
  );
}
