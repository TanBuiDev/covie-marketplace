"use client";
import { useRouter } from "next/navigation";
import { CoVieIcon } from "@/components/ui/covie-icon";
import { Button } from "@/components/ui/button";
import styles from "@/features/catalog/catalog-detail-states.module.css";

export default function CatalogItemError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  return (
    <section className={styles.error}>
      <header>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Quay lại"
          onClick={() => router.back()}
          iconLeft={<CoVieIcon name="back" />}
        />
        <h1>Chi tiết sản phẩm</h1>
      </header>
      <div>
        <span className={styles.errorIcon}>
          <CoVieIcon name="feedback-error" />
        </span>
        <strong>Không thể tải trang</strong>
        <p>Không thể tải dữ liệu lúc này. Hãy thử lại hoặc quay về trang trước.</p>
        <section>
          <Button variant="secondary" onClick={() => router.back()}>
            Quay lại
          </Button>
          <Button variant="primary" onClick={reset}>
            Thử lại
          </Button>
        </section>
      </div>
    </section>
  );
}
