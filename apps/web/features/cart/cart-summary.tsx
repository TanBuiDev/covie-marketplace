import Link from "next/link";
import { ArrowRight, Receipt, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import type { components } from "@covie/api-client";
import styles from "./cart-detail.module.css";

type Cart = components["schemas"]["CartResponse"];

function formatMoney(amount: number) {
  return `${amount.toLocaleString("vi-VN")} ₫`;
}

export function CartSummary({ cart }: { cart: Cart }) {
  const isService = cart.cartType === "SERVICE";
  const items = cart.items ?? [];
  const itemCount = items.reduce((sum, item) => sum + (item.quantity ?? 1), 0);
  const subtotal = items.reduce(
    (total, item) => total + (item.priceSnapshot ?? 0) * (item.quantity ?? 1),
    0,
  );

  return (
    <aside className={styles.summary} aria-label="Tóm tắt giỏ hàng">
      <div className={styles.summaryHeader}>
        <Receipt size={20} weight="duotone" className={styles.trustIcon} aria-hidden="true" />
        <h2 className={styles.summaryTitle}>Tóm tắt giỏ hàng</h2>
      </div>

      <div className={styles.breakdown}>
        <div className={styles.breakdownRow}>
          <span>Số lượng</span>
          <strong className="tabular-nums">
            {itemCount.toLocaleString("vi-VN")} {isService ? "dịch vụ" : "món"}
          </strong>
        </div>
        {!isService ? (
          <div className={styles.breakdownRow}>
            <span>Tạm tính ước tính</span>
            <strong className="tabular-nums">Tổng hàng: {formatMoney(subtotal)}</strong>
          </div>
        ) : null}
      </div>

      <p className={styles.serviceRule}>Giá và khả dụng sẽ được kiểm tra lại trước khi đặt hàng.</p>

      {isService ? (
        <>
          <p className={styles.serviceRule}>
            Số lượng: 1 (cố định). Quy mô dịch vụ đến từ lựa chọn dịch vụ, không dùng +/- trong giỏ.
          </p>
          <div className={styles.subtotal}>
            <strong className="tabular-nums">Tạm tính hiện tại: {formatMoney(subtotal)}</strong>
            <span>Giá sẽ được kiểm tra lại trước khi bạn đặt dịch vụ.</span>
          </div>
        </>
      ) : (
        <div className={styles.shippingNote}>
          Phí giao hàng sẽ được hiển thị khi bạn xác nhận đơn.
        </div>
      )}

      {cart.id ? (
        <Link
          className={styles.primaryAction}
          href={`/checkout?source=CART&cartId=${encodeURIComponent(cart.id)}`}
        >
          <span>Tiếp tục đặt hàng</span>
          <ArrowRight size={18} weight="bold" aria-hidden="true" />
        </Link>
      ) : null}

      <div className={styles.trustBadge}>
        <ShieldCheck size={18} weight="duotone" className={styles.trustIcon} aria-hidden="true" />
        <span>Giá cuối cùng và khả dụng được máy chủ xác nhận ở bước đặt hàng</span>
      </div>
    </aside>
  );
}
