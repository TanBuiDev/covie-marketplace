"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  Check,
  Clock,
  Copy,
  Info,
  QrCode,
} from "@phosphor-icons/react";
import { toDataURL } from "qrcode";
import type { components } from "@covie/api-client";
import { Button } from "@/components/ui/button";
import { BillingExpiry, useBillingExpiry } from "./billing-expiry";
import styles from "./billing-payment-details.module.css";

type CheckoutQr = Pick<Required<components["schemas"]["CheckoutResult"]>, "invoiceId" | "qrPayload">;

const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(value);

const formatTimestamp = (iso: string) => {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(d);
  } catch {
    return iso;
  }
};

export function BillingPaymentDetails({
  invoiceId,
  reference,
  status,
  expiresAt,
  checkout,
  amountVnd,
  checkoutUrl,
  invoiceDisplayTitle,
  onRefreshStatus,
}: {
  invoiceId: string | undefined;
  reference: string | undefined;
  status: string | undefined;
  expiresAt: string | undefined;
  checkout?: CheckoutQr;
  amountVnd?: number;
  checkoutUrl?: string | null;
  invoiceDisplayTitle?: string;
  onRefreshStatus?: () => void;
}) {
  const remaining = useBillingExpiry(expiresAt);
  const payload = checkout?.invoiceId === invoiceId ? checkout?.qrPayload : undefined;
  const isPendingPayment = status === "PENDING_PAYMENT";
  const qrActive = isPendingPayment && remaining !== null && remaining > 0;
  const [encoded, setEncoded] = useState<{ payload: string; url?: string }>();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (!qrActive || !payload) return;
    let active = true;
    toDataURL(payload, { width: 256, margin: 4, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setEncoded({ payload, url });
      })
      .catch(() => {
        if (active) setEncoded({ payload });
      });
    return () => {
      active = false;
    };
  }, [qrActive, payload]);

  async function copyReference() {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  const image = encoded?.payload === payload ? encoded?.url : undefined;

  return (
    <div className={styles.container}>
      <div className={isPendingPayment ? styles.grid : undefined}>
        {/* 1. LEFT COLUMN: QR CODE SHOWCASE */}
        {isPendingPayment ? (
          <div className={styles.qrCard}>
            <div className={styles.qrBadge}>
              <span className={styles.qrBadgeDot} />
              <span>VietQR · Napas247</span>
            </div>

            <div className={styles.qrFrame}>
              {qrActive && image ? (
                <Image
                  src={image}
                  width={220}
                  height={220}
                  unoptimized
                  className={styles.qrImage}
                  alt={`Mã QR thanh toán payOS cho hóa đơn ${reference ?? invoiceId ?? "đang chọn"}`}
                />
              ) : (
                <div className={styles.qrFallback}>
                  <p>
                    {qrActive && payload && encoded?.payload !== payload
                      ? "Đang tạo mã QR thanh toán…"
                      : qrActive
                      ? "Mã QR hiện có trên trang thanh toán payOS. Mở link của hóa đơn này để tiếp tục."
                      : "Thời hạn quét mã QR trực tiếp đã kết thúc. Vui lòng sử dụng link thanh toán payOS hoặc làm mới trạng thái."}
                  </p>
                </div>
              )}
            </div>

            <div className={styles.qrHint}>
              <QrCode size={16} className={styles.qrHintIcon} aria-hidden="true" />
              <span>Quét nhanh bằng app ngân hàng hoặc ví điện tử</span>
            </div>
          </div>
        ) : null}

        {/* 2. RIGHT COLUMN: RECEIPT TICKET & ACTIONS */}
        {reference ? (
          <div className={styles.receiptCard}>
            {/* Amount Section */}
            {amountVnd !== undefined ? (
              <div className={styles.amountSection}>
                <span className={styles.amountLabel}>Số tiền cần thanh toán</span>
                <div className={styles.amountRow}>
                  <span className={styles.amountValue}>{money(amountVnd)}</span>
                  <span className={styles.amountTag}>Chính xác từng đồng</span>
                </div>
              </div>
            ) : null}

            <div className={styles.fieldList}>
              {/* Reference / Invoice code */}
              <div className={styles.fieldItem}>
                <span className={styles.fieldLabel}>Mã hóa đơn / Nội dung thanh toán:</span>
                <div className={styles.referenceBox}>
                  <span className={styles.referenceText}>{reference}</span>
                  <button
                    type="button"
                    className={styles.copyButton}
                    aria-label={`Sao chép mã hóa đơn ${reference}`}
                    onClick={() => void copyReference()}
                  >
                    {copyState === "copied" ? (
                      <>
                        <Check size={16} weight="bold" color="var(--covie-accent)" aria-hidden="true" />
                        <span>Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy size={16} aria-hidden="true" />
                        <span>Sao chép mã hóa đơn</span>
                      </>
                    )}
                  </button>
                </div>
                {copyState === "copied" ? (
                  <p role="status" className={styles.copySuccess}>
                    Đã sao chép mã hóa đơn.
                  </p>
                ) : null}
                {copyState === "failed" ? (
                  <p role="alert" className={styles.copyFailed}>
                    Không thể sao chép. Bạn có thể chọn mã hóa đơn ở trên hoặc thử lại.
                  </p>
                ) : null}
                <p className={styles.referenceSubtext}>
                  Mã hóa đơn dùng khi tra cứu/hỗ trợ: <strong>{reference}</strong>.
                </p>
              </div>

              {/* Expiry info with full timestamp & countdown */}
              {expiresAt ? (
                <div className={styles.expiryRow}>
                  <div className={styles.expiryHeader}>
                    <span className={styles.expiryLabel}>Hạn link thanh toán:</span>
                    <span className={styles.expiryTimestamp}>{formatTimestamp(expiresAt)}</span>
                  </div>
                  <div className={styles.expiryCountdownBadge}>
                    <Clock size={15} color="var(--covie-warning)" aria-hidden="true" />
                    <BillingExpiry
                      key={invoiceId}
                      expiresAt={expiresAt}
                      label="Link thanh toán còn hiệu lực"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            {/* Actions: Open payOS Gateway Button */}
            {isPendingPayment && checkoutUrl ? (
              <div className={styles.buttonRow}>
                <Button
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="primary"
                  size="md"
                  iconRight={<ArrowSquareOut size={17} aria-hidden="true" />}
                >
                  Mở payOS để thanh toán
                </Button>
              </div>
            ) : isPendingPayment && !checkoutUrl ? (
              <div className={styles.noLinkNotice}>
                <p className={styles.noLinkText}>
                  Giao dịch chưa có link khả dụng. CoVie sẽ cập nhật sau khi đối soát với payOS.
                </p>
                {onRefreshStatus ? (
                  <button
                    type="button"
                    onClick={onRefreshStatus}
                    className={styles.refreshLinkButton}
                  >
                    <ArrowsClockwise size={14} aria-hidden="true" />
                    <span>Tải lại trạng thái để lấy link</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 3. BOTTOM SECURITY NOTICE BANNER */}
      {isPendingPayment ? (
        <div className={styles.securityBanner}>
          <Info size={20} className={styles.securityIcon} aria-hidden="true" />
          <div className={styles.securityTextGroup}>
            <p>
              Chỉ sử dụng QR hoặc link thanh toán payOS của hóa đơn này; không tự thay nội dung chuyển khoản. Hiển thị QR không phải xác nhận đã thanh toán.
            </p>
            <p className={styles.securityVerificationNotice}>
              Đang chờ xác minh từ máy chủ. Nếu đã chuyển khoản nhưng chưa thấy cập nhật, hãy làm mới trạng thái và dùng mã hóa đơn để liên hệ hỗ trợ; không tạo thêm giao dịch.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
