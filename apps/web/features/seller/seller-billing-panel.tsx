"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CreditCard,
  ArrowSquareOut,
  ArrowClockwise,
  ShieldCheck,
  CheckCircle,
  ShieldWarning,
  WarningCircle,
  Sparkle,
  Receipt,
  QrCode,
  Tag,
  CalendarCheck,
  PlusCircle,
} from "@phosphor-icons/react";
import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";
import type { components } from "@covie/api-client";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { formatBillingError } from "./billing-error-mapper";
import { BillingExpiry, BillingRemainingDays } from "./billing-expiry";
import { BillingPaymentDetails } from "./billing-payment-details";
import { SellerPageHeader } from "./seller-page-header";
import styles from "./seller-billing.module.css";

type Plan = Required<components["schemas"]["PlanOffer"]>;
type Eligibility = components["schemas"]["Eligibility"];
type Invoice = Required<components["schemas"]["InvoiceSummary"]>;
type Checkout = Required<components["schemas"]["CheckoutResult"]>;
type PaymentStatus = components["schemas"]["PaymentStatus"];
type Subscription = {
  status: string;
  planCode: string | null;
  cancelAtPeriodEnd: boolean;
  periodStart: string | null;
  periodEnd: string | null;
};
type VoucherQuote = {
  code: string | null;
  discountVnd: number;
  amountDueVnd: number;
  quoteId: string;
  quoteExpiresAt: string;
  planRevision: number;
};

const money = (amount: number) => new Intl.NumberFormat("vi-VN").format(amount) + "đ";
const date = (value: string) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

function calculateNextEndDate(startDateStr: string, months: number): string {
  const d = new Date(startDateStr);
  if (Number.isNaN(d.getTime())) return startDateStr;
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export function SellerBillingPanel({ merchantId, merchantName }: { merchantId: string; merchantName: string }) {
  const base = `/api/v1/merchants/${encodeURIComponent(merchantId)}/billing`;
  const [plans, setPlans] = useState<Plan[]>([]);
  const [eligibility, setEligibility] = useState<Eligibility>();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [subscription, setSubscription] = useState<Subscription>();
  const [selected, setSelected] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherQuote, setVoucherQuote] = useState<(VoucherQuote & { planCode: string; enteredCode: string })>();
  const [checkout, setCheckout] = useState<Checkout>();
  const [recoveredPayment, setRecoveredPayment] = useState<PaymentStatus>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshSuccess, setRefreshSuccess] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>();
  const [initialLoadFailed, setInitialLoadFailed] = useState(false);
  const [paying, setPaying] = useState(false);
  const [applyingVoucher, setApplyingVoucher] = useState(false);
  const [error, setError] = useState("");
  const [voucherError, setVoucherError] = useState("");
  const [alertState, setAlertState] = useState<{
    open: boolean;
    title: string;
    description?: string;
    variant?: "error" | "warning" | "info" | "success";
  }>({ open: false, title: "" });
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    cancelLabel?: string;
    variant: "warning" | "info" | "error" | "success";
    onConfirm?: () => Promise<void>;
  }>({
    open: false,
    title: "",
    description: "",
    confirmLabel: "Xác nhận",
    cancelLabel: "Hủy bỏ",
    variant: "warning",
  });
  const [financeCaseModal, setFinanceCaseModal] = useState<{
    open: boolean;
    invoice?: Invoice;
    kind: "REFUND" | "DISPUTE";
    reason: string;
  }>({
    open: false,
    kind: "REFUND",
    reason: "",
  });
  const [renderNowMs, setRenderNowMs] = useState(() => Date.now());
  const idempotency = useRef<string | null>(null);
  const checkoutFailure = useRef<string | undefined>(undefined);
  const active = useRef(true);

  const pendingInvoice = invoices.find((invoice) => invoice.status === "PENDING_PAYMENT");
  const trackedInvoiceId =
    pendingInvoice?.invoiceId ?? (checkout?.invoiceStatus === "PENDING_PAYMENT" ? checkout.invoiceId : undefined);
  const displayedPayment = pendingInvoice
    ? recoveredPayment?.invoiceId === pendingInvoice.invoiceId
      ? recoveredPayment
      : undefined
    : checkout ?? recoveredPayment;
  const displayedInvoice = invoices.find((invoice) => invoice.invoiceId === displayedPayment?.invoiceId);

  // Restore active checkout QR & link from sessionStorage upon page reload / F5
  useEffect(() => {
    if (!checkout && trackedInvoiceId && typeof window !== "undefined") {
      try {
        const saved = window.sessionStorage.getItem(`covie_checkout_${merchantId}`);
        if (saved) {
          const parsed = JSON.parse(saved) as Checkout;
          if (parsed && parsed.invoiceId === trackedInvoiceId) {
            queueMicrotask(() => {
              if (active.current) setCheckout(parsed);
            });
          }
        }
      } catch {}
    }
  }, [trackedInvoiceId, merchantId, checkout]);

  const load = useCallback(async () => {
    const [planRes, entitlementRes, invoiceRes, subscriptionRes] = await Promise.all([
      requestBrowserApi("GET", "/api/v1/billing/plans"),
      requestBrowserApi("GET", base + "/summary"),
      requestBrowserApi("GET", base + "/invoices"),
      requestBrowserApi("GET", base + "/subscription"),
    ]);
    for (const response of [planRes, entitlementRes, invoiceRes, subscriptionRes]) {
      if (!response.ok) throw await readApiError(response);
    }
    const values = (await planRes.json()) as Plan[];
    const ent = (await entitlementRes.json()) as Eligibility;
    const bills = (await invoiceRes.json()) as Invoice[];
    const currentSubscription = (await subscriptionRes.json()) as Subscription;
    if (!active.current) return;
    setPlans(values);
    setSelected((previous) => previous || values[0]?.code || "");
    setEligibility(ent);
    setInvoices(bills);
    setSubscription(currentSubscription);
  }, [base]);

  useEffect(() => {
    active.current = true;
    load()
      .catch((cause) => {
        if (active.current) {
          setInitialLoadFailed(true);
          setError(cause instanceof Error ? cause.message : "Không thể tải hóa đơn");
        }
      })
      .finally(() => {
        if (active.current) setLoading(false);
      });
    return () => {
      active.current = false;
    };
  }, [load]);

  async function retryInitialLoad() {
    if (loading || paying) return;
    setLoading(true);
    setError("");
    try {
      await load();
      if (active.current) setInitialLoadFailed(false);
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : "Không thể tải hóa đơn");
    } finally {
      if (active.current) setLoading(false);
    }
  }

  async function handleManualRefresh() {
    if (refreshing || paying) return;
    setRefreshing(true);
    setError("");
    setRefreshSuccess(false);
    try {
      await load();
      if (active.current) {
        setRenderNowMs(Date.now());
        setLastRefreshedAt(new Date());
        setRefreshSuccess(true);
        setTimeout(() => {
          if (active.current) setRefreshSuccess(false);
        }, 3000);
      }
    } catch (cause) {
      if (active.current) {
        setError(cause instanceof Error ? cause.message : "Không thể tải lại trạng thái");
      }
    } finally {
      if (active.current) setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!trackedInvoiceId) return;
    const invoiceId = trackedInvoiceId;
    let disposed = false;
    let inFlight = false;
    async function refreshPayment() {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await requestBrowserApi("GET", base + "/invoices/" + encodeURIComponent(invoiceId));
        if (!response.ok) return;
        const state = (await response.json()) as PaymentStatus;
        if (!disposed && active.current && state.invoiceId === trackedInvoiceId) {
          setRecoveredPayment(state);
          const invoiceStatus = state.invoiceStatus;
          if (invoiceStatus && invoiceStatus !== "PENDING_PAYMENT") {
            if (typeof window !== "undefined") {
              try {
                window.sessionStorage.removeItem(`covie_checkout_${merchantId}`);
              } catch {}
            }
            if (invoiceStatus === "PAID") {
              const obsoleteError = checkoutFailure.current;
              setError((current) => (current === obsoleteError ? "" : current));
              checkoutFailure.current = undefined;
            }
            setCheckout((current) =>
              current && current.invoiceId === state.invoiceId ? { ...current, invoiceStatus } : current,
            );
            idempotency.current = null;
            await load();
          }
        }
      } catch {
        return;
      } finally {
        inFlight = false;
      }
    }
    void refreshPayment();
    const interval = setInterval(() => void refreshPayment(), 5000);
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [base, trackedInvoiceId, load]);

  async function executeCancelRenewal() {
    setPaying(true);
    setError("");
    try {
      const response = await requestBrowserApi("POST", base + "/cancel-renewal");
      if (!response.ok) throw await readApiError(response);
      await load();
      setConfirmState((prev) => ({ ...prev, open: false }));
      setAlertState({
        open: true,
        title: "Đã dừng gia hạn",
        description: "Hệ thống đã ghi nhận không gia hạn tiếp. Toàn bộ thời hạn mở bán bạn đã thanh toán vẫn được bảo lưu đầy đủ.",
        variant: "info",
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể cập nhật thuê bao");
    } finally {
      setPaying(false);
    }
  }

  function promptCancelRenewal() {
    if (paying) return;
    const targetDate = subscription?.periodEnd ? date(subscription.periodEnd) : "kỳ hiện tại";
    setConfirmState({
      open: true,
      title: "Xác nhận dừng gia hạn kỳ sau",
      description: `Hệ thống sẽ ngừng gửi thông báo nhắc gia hạn. Toàn bộ quyền mở bán đã thanh toán vẫn có hiệu lực đầy đủ đến ngày ${targetDate}. Khi chu kỳ kết thúc, cửa hàng sẽ ngưng mở bán mà không áp dụng thời gian ân hạn.`,
      variant: "warning",
      confirmLabel: "Tắt nhắc gia hạn",
      cancelLabel: "Giữ nguyên",
      onConfirm: executeCancelRenewal,
    });
  }

  async function executeResumeRenewal() {
    setPaying(true);
    setError("");
    try {
      const response = await requestBrowserApi("POST", base + "/resume-renewal");
      if (!response.ok) throw await readApiError(response);
      await load();
      setConfirmState((prev) => ({ ...prev, open: false }));
      setAlertState({
        open: true,
        title: "Đã bật lại nhắc gia hạn",
        description: "Đã hủy yêu cầu dừng thuê bao. Bạn sẽ tiếp tục nhận nhắc nhở khi đến kỳ gia hạn tiếp theo.",
        variant: "success",
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể bỏ yêu cầu dừng thuê bao");
    } finally {
      setPaying(false);
    }
  }

  function promptResumeRenewal() {
    if (paying) return;
    setConfirmState({
      open: true,
      title: "Bật lại thông báo gia hạn",
      description: "Cửa hàng sẽ tiếp tục nhận được thông báo nhắc nhở khi đến kỳ gia hạn tiếp theo và được áp dụng chính sách ân hạn nếu chưa kịp thanh toán kỳ mới.",
      variant: "info",
      confirmLabel: "Bật lại nhắc nhở",
      cancelLabel: "Đóng",
      onConfirm: executeResumeRenewal,
    });
  }

  function openFinanceCaseModal(invoice: Invoice, kind: "REFUND" | "DISPUTE") {
    if (paying || invoice.status !== "PAID") return;
    setFinanceCaseModal({
      open: true,
      invoice,
      kind,
      reason: "",
    });
  }

  async function submitFinanceCase() {
    const { invoice, kind, reason } = financeCaseModal;
    if (!invoice || !reason.trim() || paying) return;
    setPaying(true);
    setError("");
    try {
      const response = await requestBrowserApi(
        "POST",
        base + "/invoices/" + encodeURIComponent(invoice.invoiceId) + "/finance-cases",
        { kind, reason: reason.trim() },
      );
      if (!response.ok) throw await readApiError(response);
      setFinanceCaseModal((prev) => ({ ...prev, open: false, reason: "" }));
      setAlertState({
        open: true,
        title: "Đã ghi nhận yêu cầu",
        description: "Yêu cầu đã được ghi nhận. CoVie sẽ kiểm tra và phản hồi qua kênh hỗ trợ người bán.",
        variant: "success",
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể gửi yêu cầu tài chính");
    } finally {
      setPaying(false);
    }
  }

  const fetchQuoteForPlan = useCallback(
    async (planCode: string, code: string): Promise<VoucherQuote> => {
      const query = new URLSearchParams({ planCode });
      if (code) query.set("voucherCode", code);
      const response = await requestBrowserApi("POST", base + "/quote?" + query.toString());
      if (!response.ok) throw await readApiError(response);
      return (await response.json()) as VoucherQuote;
    },
    [base],
  );

  async function previewVoucher() {
    if (paying || applyingVoucher || !selected) return;
    const code = voucherCode.trim().toUpperCase();
    setApplyingVoucher(true);
    setError("");
    setVoucherError("");
    try {
      const data = await fetchQuoteForPlan(selected, code);
      if (!active.current) return;
      setVoucherQuote({ ...data, planCode: selected, enteredCode: code });
    } catch (cause) {
      if (!active.current) return;
      setVoucherQuote(undefined);
      const friendlyMessage = formatBillingError(cause, "Mã ưu đãi không khả dụng");
      setVoucherError(friendlyMessage);
      setError(friendlyMessage);
    } finally {
      if (active.current) setApplyingVoucher(false);
    }
  }

  function clearVoucher() {
    setVoucherCode("");
    setVoucherQuote(undefined);
    setVoucherError("");
    idempotency.current = null;
  }

  async function createCheckout() {
    if (paying || applyingVoucher || !selected || trackedInvoiceId) return;

    const plan = plans.find((value) => value.code === selected);
    if (!plan) {
      setError("Gói không còn được mở bán. Tải lại bảng giá.");
      return;
    }

    const code = voucherCode.trim().toUpperCase();
    setPaying(true);
    setError("");
    setVoucherError("");

    try {
      // 1. Dùng quote đã kiểm tra hợp lệ, hoặc tự động lấy quote mới ngầm (1-click seamless)
      let quoteToUse: VoucherQuote;
      const isExistingQuoteValid =
        voucherQuote &&
        voucherQuote.planCode === selected &&
        voucherQuote.enteredCode === code &&
        new Date(voucherQuote.quoteExpiresAt).getTime() > Date.now();

      if (isExistingQuoteValid) {
        quoteToUse = voucherQuote;
      } else {
        try {
          quoteToUse = await fetchQuoteForPlan(selected, code);
          if (active.current) {
            setVoucherQuote({ ...quoteToUse, planCode: selected, enteredCode: code });
          }
        } catch (quoteErr) {
          // VOUCHER FAIL-SAFE: Nếu người dùng có nhập mã voucher mà lấy quote thất bại,
          // dừng ngay và báo lỗi rõ ràng, tuyệt đối không âm thầm thanh toán giá gốc!
          if (code) {
            const friendly = formatBillingError(
              quoteErr,
              `Mã ưu đãi "${code}" không hợp lệ. Vui lòng kiểm tra lại.`,
            );
            setVoucherError(friendly);
            throw new Error(friendly);
          }
          throw quoteErr;
        }
      }

      // 2. AMOUNT GUARD & REVISION GUARD (BẢO VỆ TÀI CHÍNH ZERO-RISK)
      if (quoteToUse.planRevision !== plan.revision) {
        throw new Error("Giá đã thay đổi. Vui lòng kiểm tra lại báo giá.");
      }
      if (!code && quoteToUse.amountDueVnd !== plan.priceVnd) {
        throw new Error("Số tiền thanh toán không khớp với bảng giá niêm yết.");
      }

      // 3. IDEMPOTENCY KEY (CHỐNG DUPLICATE CLICK)
      if (!idempotency.current) idempotency.current = crypto.randomUUID();

      // 4. CHECKOUT REQUEST
      const response = await requestBrowserApi(
        "POST",
        base + "/checkout",
        {
          planCode: selected,
          voucherCode: code || null,
          expectedAmountVnd: quoteToUse.amountDueVnd,
          expectedPlanRevision: plan.revision,
          quoteId: quoteToUse.quoteId,
        },
        { "Idempotency-Key": idempotency.current },
      );

      if (!response.ok) throw await readApiError(response);
      const link = (await response.json()) as Checkout;
      if (!link.checkoutUrl || !link.checkoutUrl.startsWith("https://pay.payos.vn/")) {
        throw new Error("Đường dẫn thanh toán payOS không hợp lệ.");
      }
      if (active.current) {
        setCheckout(link);
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(`covie_checkout_${merchantId}`, JSON.stringify(link));
          } catch {}
        }
        void load();
      }
    } catch (cause) {
      const message = formatBillingError(cause, "Không thể tạo link thanh toán");
      checkoutFailure.current = message;
      if (active.current) {
        setError(message);
        await load().catch(() => undefined);
      }
    } finally {
      if (active.current) setPaying(false);
    }
  }

  const currentSelectedPlan = plans.find((p) => p.code === selected) ?? plans[0];
  const hasActivePlan = Boolean(
    (
      (subscription?.status === "ACTIVE" || subscription?.status === "TRIALING" || subscription?.status === "PAST_DUE") &&
      subscription.periodEnd &&
      new Date(subscription.periodEnd).getTime() > renderNowMs
    ) || (
      eligibility?.canSell && eligibility?.reasonCode === "ACTIVE_ENTITLEMENT"
    )
  );
  const isGracePeriod = Boolean(
    subscription?.status === "PAST_DUE" ||
    eligibility?.reasonCode === "GRACE_PERIOD_READ_ONLY"
  );
  const hasActiveEntitlement = hasActivePlan;
  const hasStackedPeriod = Boolean(
    hasActivePlan &&
      subscription?.status === "ACTIVE" &&
      subscription.periodEnd &&
      eligibility?.expiry &&
      new Date(subscription.periodEnd).getTime() > new Date(eligibility.expiry).getTime() + 86400000,
  );
  const paidInvoices = invoices.filter((inv) => inv.status === "PAID");

  return (
    <section className={`seller-stack ${styles.billingContainer}`}>
      {/* 0. UNIFIED HEADER */}
      <SellerPageHeader
        title="Thuê bao cửa hàng"
        icon={<CreditCard size={22} weight="duotone" />}
      />

      {error && !voucherError ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p role="status">Đang tải thuê bao…</p>
      ) : initialLoadFailed ? (
        <button type="button" className="admin-button admin-button--secondary" onClick={() => void retryInitialLoad()}>
          Tải lại dữ liệu thuê bao
        </button>
      ) : (
        <>
          {/* 1. HERO PRIVILEGE STATUS CARD */}
          <section
            className={`${styles.heroStatus} ${
              eligibility?.enforced
                ? eligibility.canSell
                  ? styles.heroStatusActive
                  : styles.heroStatusDanger
                : styles.heroStatusWarning
            }`}
          >
            <div className={styles.heroTop}>
              <div className={styles.heroMainInfo}>
                <div
                  className={styles.heroIconBadge}
                  style={{
                    backgroundColor: eligibility?.enforced
                      ? eligibility.canSell
                        ? "#ecfdf5"
                        : "#fff1f2"
                      : "#fffbeb",
                    color: eligibility?.enforced
                      ? eligibility.canSell
                        ? "#047857"
                        : "#be123c"
                      : "#b45309",
                  }}
                >
                  {eligibility?.enforced && eligibility.canSell ? (
                    <ShieldCheck size={32} weight="duotone" />
                  ) : (
                    <ShieldWarning size={32} weight="duotone" />
                  )}
                </div>

                <div className={styles.heroDetails}>
                  <div className={styles.heroTitleRow}>
                    <h2>Quyền mở bán</h2>
                    <span
                      className={`${styles.heroStatusBadge} ${
                        isGracePeriod
                          ? styles.heroStatusBadgeWarning
                          : eligibility?.enforced
                          ? eligibility.canSell
                            ? styles.heroStatusBadgeActive
                            : styles.heroStatusBadgeDanger
                          : styles.heroStatusBadgeWarning
                      }`}
                    >
                      {isGracePeriod
                        ? "Thời gian ân hạn"
                        : eligibility?.enforced
                        ? eligibility.canSell
                          ? "Đang hoạt động"
                          : "Chưa kích hoạt"
                        : "Chế độ miễn phí"}
                    </span>
                    {hasStackedPeriod ? (
                      <span className={`${styles.periodBadge} ${styles.periodBadgeCurrent}`}>
                        Đã cộng dồn chu kỳ tiếp theo
                      </span>
                    ) : null}
                  </div>

                  {isGracePeriod ? (
                    <div className={styles.gracePeriodAlert} role="status">
                      <WarningCircle size={20} weight="fill" color="var(--covie-warning)" style={{ flexShrink: 0, marginTop: "2px" }} />
                      <span>
                        Cửa hàng đang trong <strong>thời gian ân hạn</strong>
                        {eligibility?.expiry ? ` (đến ngày ${date(eligibility.expiry)})` : ""}. 
                        Bạn vẫn có thể mở bán và nhận đơn bình thường. Vui lòng gia hạn gói để không bị gián đoạn hoạt động.
                      </span>
                    </div>
                  ) : null}

                  <p>
                    {eligibility?.enforced
                      ? eligibility.canSell
                        ? "Cửa hàng đang có quyền mở bán."
                        : "Chưa có thuê bao hợp lệ để mở bán."
                      : "Chế độ thu phí chưa được kích hoạt cho các cửa hàng hiện tại."}
                  </p>

                  {hasStackedPeriod ? (
                    <>
                      <p>
                        Quyền thuê bao có hiệu lực tới: <strong>{date(subscription!.periodEnd!)}</strong>.
                      </p>
                      <BillingRemainingDays expiresAt={subscription!.periodEnd!} />

                      {subscription && subscription.status !== "NONE" ? (
                        <p>
                          Gói hiện tại: {subscription.planCode} — trạng thái: {subscription.status}.
                        </p>
                      ) : null}

                      {/* STACKED PERIODS BREAKDOWN */}
                      <div className={styles.stackedBanner}>
                        <div className={styles.stackedHeader}>
                          <div className={styles.stackedTitleRow}>
                            <CalendarCheck size={18} weight="duotone" />
                            <span>Tiến trình chu kỳ đã thanh toán ({paidInvoices.length > 1 ? `${paidInvoices.length} kỳ` : "2 kỳ"})</span>
                          </div>
                          <span className={`${styles.periodBadge} ${styles.periodBadgeUpcoming}`}>
                            Tự động chuyển tiếp
                          </span>
                        </div>

                        <div className={styles.cycleTimeline}>
                          <div className={`${styles.cycleCard} ${styles.cycleCardCurrent}`}>
                            <div className={styles.cycleTop}>
                              <span className={styles.cycleLabel}>Kỳ 1 · Đang sử dụng</span>
                              <span className={`${styles.periodBadge} ${styles.periodBadgeCurrent}`}>Đang áp dụng</span>
                            </div>
                            <div className={styles.cycleDates}>
                              {date(subscription!.periodStart ?? eligibility!.expiry!)} – {date(eligibility!.expiry!)}
                            </div>
                            <span className={styles.cycleSubtext}>
                              Quyền mở bán lượt này đến {date(eligibility!.expiry!)}
                            </span>
                          </div>

                          <div className={`${styles.cycleCard} ${styles.cycleCardQueued}`}>
                            <div className={styles.cycleTop}>
                              <span className={styles.cycleLabel}>Kỳ 2 · Đã thanh toán trước</span>
                              <span className={`${styles.periodBadge} ${styles.periodBadgeUpcoming}`}>Đã xếp hàng</span>
                            </div>
                            <div className={styles.cycleDates}>
                              {date(eligibility!.expiry!)} – {date(subscription!.periodEnd!)}
                            </div>
                            <span className={styles.cycleSubtext}>
                              Nối tiếp liền mạch đến {date(subscription!.periodEnd!)}
                            </span>
                          </div>
                        </div>

                        <p className={styles.stackedAssurance}>
                          <CheckCircle size={16} weight="fill" color="var(--covie-accent)" style={{ flexShrink: 0, marginTop: "2px" }} />
                          <span>Khoản thanh toán của bạn đã được ghi nhận. Quyền mở bán sẽ tự động chuyển tiếp liền mạch sang kỳ tiếp theo vào ngày {date(eligibility!.expiry!)} mà không bị gián đoạn.</span>
                        </p>
                      </div>

                      {subscription?.cancelAtPeriodEnd ? (
                        <div style={{ marginTop: "12px" }}>
                          <p role="status">
                            Đã đánh dấu tắt nhắc gia hạn; quyền mở bán đã trả phí vẫn có hiệu lực đến ngày {date(subscription.periodEnd!)}.
                          </p>
                          <Button
                            variant="secondary"
                            size="sm"
                            type="button"
                            disabled={paying}
                            onClick={promptResumeRenewal}
                          >
                            Bật lại nhắc gia hạn kỳ sau
                          </Button>
                        </div>
                      ) : subscription?.status === "ACTIVE" ? (
                        <div style={{ marginTop: "12px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            type="button"
                            disabled={paying}
                            onClick={promptCancelRenewal}
                          >
                            Tắt nhắc gia hạn & dừng sau ngày {date(subscription.periodEnd!)}
                          </Button>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {eligibility?.expiry ? <p>Quyền thuê bao có hiệu lực tới: {date(eligibility.expiry)}.</p> : null}
                      <BillingRemainingDays expiresAt={eligibility?.expiry ?? subscription?.periodEnd ?? undefined} />

                      {subscription && subscription.status !== "NONE" ? (
                        <>
                          <p>
                            Gói hiện tại: {subscription.planCode} — trạng thái: {subscription.status}.
                          </p>
                          {subscription.periodEnd ? <p>Kết thúc kỳ: {date(subscription.periodEnd)}.</p> : null}
                          {subscription.cancelAtPeriodEnd ? (
                            <>
                              <p role="status">
                                Đã đánh dấu tắt nhắc gia hạn; quyền mở bán đã trả phí vẫn có hiệu lực đến cuối kỳ.
                              </p>
                              {subscription.status === "ACTIVE" || subscription.status === "TRIALING" ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  type="button"
                                  disabled={paying}
                                  onClick={promptResumeRenewal}
                                >
                                  Bật lại nhắc gia hạn kỳ sau
                                </Button>
                              ) : null}
                            </>
                          ) : subscription.status === "ACTIVE" || subscription.status === "TRIALING" ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              type="button"
                              disabled={paying}
                              onClick={promptCancelRenewal}
                            >
                              {subscription.periodEnd
                                ? `Tắt nhắc gia hạn & dừng sau ngày ${date(subscription.periodEnd)}`
                                : "Tắt nhắc gia hạn sau kỳ hiện tại"}
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                    </>
                  )}

                  <p className={styles.heroNotice}>
                    CoVie chỉ xác nhận thanh toán sau khi nhận được xác nhận hợp lệ từ máy chủ payOS.
                  </p>
                </div>

              </div>

              {/* REFRESH CONTROLS */}
              <div className={styles.heroActions}>
                <button
                  className={`${styles.refreshButton} ${refreshing ? styles.refreshing : ""}`}
                  type="button"
                  disabled={refreshing || paying}
                  onClick={() => void handleManualRefresh()}
                  aria-label="Tải lại trạng thái thanh toán"
                >
                  <ArrowClockwise size={18} weight="bold" className={refreshing ? styles.spinning : ""} />
                  <span>{refreshing ? "Đang đồng bộ…" : "Làm mới"}</span>
                </button>
                {refreshSuccess ? (
                  <span className={styles.refreshSuccessBadge} role="status">
                    <CheckCircle size={14} weight="fill" /> Đã cập nhật mới nhất
                  </span>
                ) : lastRefreshedAt ? (
                  <span className={styles.lastRefreshedText}>
                    Cập nhật {lastRefreshedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          {/* 2. TWO-COLUMN FINTECH BILLING GRID */}
          <div className={styles.billingGrid}>
            {/* CỘT TRÁI: CHỌN GÓI THUÊ BAO */}
            <section className={styles.planSection}>
              <div className={styles.sectionHeader}>
                <h2>Gói thuê bao đang được công bố</h2>
                <p>Chọn gói mở bán phù hợp để duy trì hiển thị sản phẩm tới cư dân nội khu</p>
              </div>

              {plans.length === 0 ? (
                <p>Chưa có gói đang bán.</p>
              ) : (
                <>
                  <div className={styles.planCardsList}>
                    {plans.map((plan) => {
                      const isSelected = plan.code === selected;
                      return (
                        <div
                          key={plan.id}
                          className={`${styles.planCardModern} ${
                            isSelected ? styles.planCardModernSelected : ""
                          }`}
                          onClick={() => {
                            setSelected(plan.code);
                            setVoucherQuote(undefined);
                            idempotency.current = null;
                          }}
                        >
                          <div className={styles.planCardTop}>
                            <div className={styles.planCardInfo}>
                              <h3>{plan.name}</h3>
                              <p>Mở bán sản phẩm &amp; dịch vụ nội khu</p>
                            </div>
                            <div className={styles.planRadioIndicator}>
                              {isSelected ? <div className={styles.planRadioDot} /> : null}
                            </div>
                          </div>

                          <div className={styles.planPricingRow}>
                            <span className={styles.planPriceLarge}>{money(plan.priceVnd)}</span>
                            <span className={styles.planCycleTag}>Thời hạn {plan.cycleMonths} tháng</span>
                          </div>

                          <ul className={styles.planFeaturesList}>
                            <li>
                              <CheckCircle size={15} weight="fill" />
                              <span>Niêm yết không giới hạn menu tới cư dân toà nhà</span>
                            </li>
                            <li>
                              <CheckCircle size={15} weight="fill" />
                              <span>Tự động đối soát và kích hoạt qua VietQR payOS</span>
                            </li>
                            <li>
                              <CheckCircle size={15} weight="fill" />
                              <span>Không trừ tiền gia hạn tự động; thanh toán chủ động theo kỳ</span>
                            </li>
                          </ul>
                        </div>
                      );
                    })}
                  </div>

                  {/* Accessible Select Dropdown for test selectors / accessibility */}
                  <label className="admin-field" style={{ display: "none" }}>
                    <span>Chọn gói</span>
                    <select
                      value={selected}
                      onChange={(event) => {
                        setSelected(event.target.value);
                        setVoucherQuote(undefined);
                        idempotency.current = null;
                      }}
                    >
                      {plans.map((plan) => (
                        <option key={plan.id} value={plan.code}>
                          {plan.name} — {money(plan.priceVnd)} / {plan.cycleMonths} tháng
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </section>

            {/* CỘT PHẢI: CHI TIẾT THANH TOÁN (CHECKOUT SUMMARY) */}
            {plans.length > 0 ? (
              <div className={styles.checkoutCard}>
                <h3 className={styles.checkoutTitle}>
                  <CreditCard size={20} weight="duotone" color="var(--covie-accent)" />
                  <span>Chi tiết thanh toán</span>
                </h3>

                <div className={styles.checkoutLineItem}>
                  <span>Gói đã chọn</span>
                  <strong>{currentSelectedPlan?.name ?? "Chưa chọn"}</strong>
                </div>

                <div className={styles.checkoutLineItem}>
                  <span>Thời hạn kích hoạt</span>
                  <span>{currentSelectedPlan ? `${currentSelectedPlan.cycleMonths} tháng` : "—"}</span>
                </div>

                <div className={styles.checkoutLineItem}>
                  <span>Giá gốc niêm yết</span>
                  <span>{currentSelectedPlan ? money(currentSelectedPlan.priceVnd) : "—"}</span>
                </div>

                {/* VOUCHER INPUT GROUP */}
                <div className={styles.voucherGroup}>
                  <span className={styles.voucherGroupLabel}>Mã ưu đãi (không bắt buộc)</span>
                  <div className={styles.voucherInputRow}>
                    <Input
                      type="text"
                      autoComplete="off"
                      className={styles.voucherInput}
                      value={voucherCode}
                      maxLength={32}
                      placeholder="Nhập mã ưu đãi"
                      aria-label="Mã ưu đãi"
                      onChange={(event) => {
                        setVoucherCode(event.target.value.toUpperCase());
                        setVoucherQuote(undefined);
                        setVoucherError("");
                        idempotency.current = null;
                      }}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={paying || applyingVoucher || !selected}
                      loading={applyingVoucher}
                      onClick={() => void previewVoucher()}
                    >
                      {applyingVoucher ? "Đang kiểm tra…" : "Áp dụng"}
                    </Button>
                  </div>
                  {voucherError ? (
                    <div className={styles.voucherErrorBox} role="alert">
                      <WarningCircle size={15} weight="fill" />
                      <span>{voucherError}</span>
                    </div>
                  ) : null}
                </div>

                {/* Voucher Discount Line Item if active */}
                {voucherQuote && voucherQuote.planCode === selected && voucherQuote.discountVnd > 0 ? (
                  <div className={styles.checkoutLineItem} style={{ color: "var(--covie-accent)" }}>
                    <span>Ưu đãi áp dụng ({voucherQuote.code})</span>
                    <strong>- {money(voucherQuote.discountVnd)}</strong>
                  </div>
                ) : null}

                {/* Voucher Quote Status */}
                {voucherQuote &&
                voucherQuote.planCode === selected &&
                voucherQuote.enteredCode === voucherCode.trim().toUpperCase() ? (
                  <div className={styles.voucherResultBox} role="status">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                      <span>
                        {voucherQuote.code ? `Giảm ${money(voucherQuote.discountVnd)}. ` : ""}
                        <strong>Phải thanh toán: {money(voucherQuote.amountDueVnd)}</strong>
                      </span>
                      {voucherQuote.code ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={clearVoucher}
                          aria-label="Hủy mã ưu đãi"
                        >
                          Hủy mã
                        </Button>
                      ) : null}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--covie-accent)", marginTop: "4px" }}>
                      Báo giá hết hạn lúc{" "}
                      {new Date(voucherQuote.quoteExpiresAt).toLocaleTimeString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}{" "}
                      <BillingExpiry
                        key={voucherQuote.quoteId}
                        expiresAt={voucherQuote.quoteExpiresAt}
                        label="Báo giá còn hiệu lực"
                      />
                    </div>
                  </div>
                ) : null}

                {/* TOTAL AMOUNT ROW */}
                <div className={styles.totalRow}>
                  <span className={styles.totalLabel}>Tổng thanh toán</span>
                  <span className={styles.totalAmount}>
                    {voucherQuote && voucherQuote.planCode === selected
                      ? money(voucherQuote.amountDueVnd)
                      : currentSelectedPlan
                      ? money(currentSelectedPlan.priceVnd)
                      : "0đ"}
                  </span>
                </div>

                {/* CHECKOUT CTA BUTTON */}
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  className={styles.checkoutCtaButton}
                  disabled={paying || applyingVoucher || !!trackedInvoiceId || !selected}
                  loading={paying}
                  iconLeft={!paying ? (hasActivePlan ? <PlusCircle size={18} weight="bold" /> : <Sparkle size={18} weight="fill" />) : undefined}
                  onClick={() => void createCheckout()}
                >
                  {paying
                    ? "Đang chuẩn bị thanh toán…"
                    : hasActivePlan
                    ? `Gia hạn thêm ${currentSelectedPlan?.cycleMonths ?? 1} tháng`
                    : currentSelectedPlan
                    ? `Thanh toán gói ${currentSelectedPlan.name}`
                    : "Thanh toán ngay"}
                </Button>

                {/* Projected cycle notice when active vs initial */}
                {hasActivePlan && subscription?.periodEnd ? (
                  <div className={styles.projectedPeriodNotice}>
                    <Sparkle size={15} weight="fill" color="var(--covie-accent)" style={{ flexShrink: 0, marginTop: "2px" }} />
                    <span>
                      <strong>Cộng dồn tiếp nối:</strong> Kỳ gia hạn mới sẽ được tự động nối tiếp từ{" "}
                      <strong>{date(subscription.periodEnd)}</strong> đến{" "}
                      <strong>{date(calculateNextEndDate(subscription.periodEnd, currentSelectedPlan?.cycleMonths ?? 1))}</strong>{" "}
                      (bảo lưu nguyên vẹn toàn bộ ngày bạn đã thanh toán trước đó).
                    </span>
                  </div>
                ) : currentSelectedPlan ? (
                  <div className={styles.projectedPeriodNotice}>
                    <Sparkle size={15} weight="fill" color="var(--covie-accent)" style={{ flexShrink: 0, marginTop: "2px" }} />
                    <span>
                      Gói <strong>{currentSelectedPlan.name}</strong> sẽ được kích hoạt mở bán ngay sau khi thanh toán thành công.
                    </span>
                  </div>
                ) : null}

                <div className={styles.trustNotice}>
                  <ShieldCheck size={16} weight="fill" color="var(--covie-accent)" />
                  <span>Chuyển khoản VietQR payOS · Tự động kích hoạt</span>
                </div>
              </div>
            ) : null}
          </div>

          {/* 3. ACTIVE PAYMENT BOX (VIETQR PAYOS GATEWAY DETAILS) */}
          {pendingInvoice && !displayedPayment ? (
            <p role="status" style={{ marginTop: "14px", color: "var(--covie-warning)" }}>
              Đang kiểm tra giao dịch chờ thanh toán. Không tạo thêm giao dịch mới.
            </p>
          ) : null}

          {displayedPayment ? (
            <div
              className={`${styles.paymentBox} ${
                displayedPayment.invoiceStatus === "PAID" ? styles.paymentBoxPaid : styles.paymentBoxPending
              }`}
            >
              <div className={styles.paymentHeader}>
                <div role="status">
                  <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    {displayedPayment.invoiceStatus === "PAID" ? (
                      <>
                        <CheckCircle size={22} weight="fill" color="var(--covie-accent)" />
                        <span>Đã xác nhận thanh toán</span>
                      </>
                    ) : (
                      <>
                        <span className={styles.radarPulse} />
                        <span>Đang chờ xác nhận</span>
                      </>
                    )}
                  </h3>
                </div>
                <span
                  className={`${styles.statusPill} ${
                    displayedPayment.invoiceStatus === "PAID" ? styles.statusPillPaid : styles.statusPillPending
                  }`}
                >
                  {displayedPayment.invoiceStatus === "PAID" ? "Đã thanh toán" : "Chờ chuyển khoản VietQR"}
                </span>
              </div>

              <BillingPaymentDetails
                key={displayedPayment.invoiceId}
                invoiceId={displayedPayment.invoiceId}
                reference={
                  displayedInvoice?.invoiceNumber ??
                  (checkout ? `CB-${checkout.orderCode}` : displayedPayment.invoiceId)
                }
                status={displayedPayment.invoiceStatus}
                expiresAt={displayedPayment.expiresAt}
                checkout={checkout?.invoiceId === displayedPayment.invoiceId ? checkout : checkout ?? undefined}
                amountVnd={displayedPayment.amountVnd}
                checkoutUrl={
                  displayedPayment.checkoutUrl ||
                  (checkout && checkout.invoiceId === displayedPayment.invoiceId ? checkout.checkoutUrl : null)
                }
                onRefreshStatus={handleManualRefresh}
              />

              {displayedPayment.invoiceStatus === "PAID" ? (
                <p
                  style={{
                    margin: 0,
                    color: "var(--covie-accent)",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <ShieldCheck size={20} aria-hidden="true" /> CoVie đã nhận xác nhận thanh toán từ máy chủ.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* 4. INVOICE HISTORY */}
          <section className={styles.historySection}>
            <div className={styles.sectionHeader}>
              <h2>Lịch sử hóa đơn</h2>
              <p>Danh sách các giao dịch thanh toán và đối soát thuê bao mở bán</p>
            </div>

            {invoices.length === 0 ? (
              <div className={styles.emptyInvoices}>
                <Receipt size={36} weight="duotone" />
                <p>Chưa có hóa đơn thuê bao.</p>
              </div>
            ) : (
              <TableContainer
                className="admin-table-scroll"
                role="region"
                aria-label="Lịch sử hóa đơn thuê bao"
                tabIndex={0}
              >
                <Table className="admin-data-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Mã hóa đơn</TableHead>
                      <TableHead scope="col">Số tiền</TableHead>
                      <TableHead scope="col">Kỳ hạn</TableHead>
                      <TableHead scope="col">Trạng thái</TableHead>
                      <TableHead scope="col">Hỗ trợ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((invoice) => (
                      <TableRow key={invoice.invoiceId}>
                        <TableCell>
                          <strong>{invoice.invoiceNumber}</strong>
                        </TableCell>
                        <TableCell>{money(invoice.amountVnd)}</TableCell>
                        <TableCell>
                          <div className={styles.periodCell}>
                            <span>
                              {date(invoice.periodStart)} – {date(invoice.periodEnd)}
                            </span>
                            {invoice.status === "PAID" ? (
                              new Date(invoice.periodStart).getTime() <= renderNowMs &&
                              new Date(invoice.periodEnd).getTime() > renderNowMs ? (
                                <span className={`${styles.periodBadge} ${styles.periodBadgeCurrent}`}>
                                  Kỳ hiện tại
                                </span>
                              ) : new Date(invoice.periodStart).getTime() > renderNowMs ? (
                                <span className={`${styles.periodBadge} ${styles.periodBadgeUpcoming}`}>
                                  Kỳ trả trước (Cộng dồn)
                                </span>
                              ) : null
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`${styles.statusPill} ${
                              invoice.status === "PAID"
                                ? styles.statusPillPaid
                                : invoice.status === "PENDING_PAYMENT"
                                ? styles.statusPillPending
                                : styles.statusPillExpired
                            }`}
                          >
                            {invoice.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          {invoice.status === "PAID" ? (
                            <span style={{ display: "inline-flex", gap: "6px" }}>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={paying}
                                onClick={() => openFinanceCaseModal(invoice, "REFUND")}
                              >
                                Hoàn phí
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={paying}
                                onClick={() => openFinanceCaseModal(invoice, "DISPUTE")}
                              >
                                Tranh chấp
                              </Button>
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </section>
        </>
      )}

      {/* 4. REUSABLE ALERT DIALOG (NOTIFICATIONS) */}
      <AlertDialog
        open={alertState.open}
        title={alertState.title}
        description={alertState.description}
        variant={alertState.variant}
        onClose={() => setAlertState((prev) => ({ ...prev, open: false }))}
      />

      {/* 5. CONFIRMATION ALERT DIALOG (ACTION CONFIRMATIONS) */}
      <AlertDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        variant={confirmState.variant}
        confirmLabel={confirmState.confirmLabel}
        cancelLabel={confirmState.cancelLabel ?? "Hủy bỏ"}
        confirmLoading={paying}
        onConfirm={() => {
          if (confirmState.onConfirm) void confirmState.onConfirm();
        }}
        onClose={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />

      {/* 6. FINANCE CASE MODAL (REFUND & DISPUTE FORM) */}
      <Modal
        isOpen={financeCaseModal.open}
        onClose={() => {
          if (!paying) setFinanceCaseModal((prev) => ({ ...prev, open: false }));
        }}
        title={financeCaseModal.kind === "REFUND" ? "Yêu cầu hoàn phí hóa đơn" : "Gửi tranh chấp thanh toán"}
        subtitle={
          financeCaseModal.invoice
            ? `Hóa đơn ${financeCaseModal.invoice.invoiceNumber} — ${money(financeCaseModal.invoice.amountVnd)}`
            : undefined
        }
        size="md"
        footer={
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", width: "100%" }}>
            <Button
              type="button"
              variant="secondary"
              disabled={paying}
              onClick={() => setFinanceCaseModal((prev) => ({ ...prev, open: false }))}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant={financeCaseModal.kind === "REFUND" ? "danger" : "primary"}
              disabled={paying || !financeCaseModal.reason.trim()}
              loading={paying}
              onClick={() => void submitFinanceCase()}
            >
              Gửi yêu cầu
            </Button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <label htmlFor="finance-case-reason" style={{ fontSize: "14px", fontWeight: 600, color: "var(--covie-text-secondary)" }}>
            {financeCaseModal.kind === "REFUND"
              ? "Lý do yêu cầu hoàn phí cho hóa đơn này:"
              : "Nội dung phản ánh tranh chấp thanh toán:"}
          </label>
          <textarea
            id="finance-case-reason"
            rows={4}
            className="admin-field"
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "10px",
              border: "1px solid var(--covie-border-strong)",
              fontSize: "14px",
              fontFamily: "inherit",
              resize: "vertical",
              outline: "none",
            }}
            placeholder={
              financeCaseModal.kind === "REFUND"
                ? "Nhập chi tiết lý do muốn hoàn phí (ví dụ: chuyển khoản trùng, chọn nhầm gói)..."
                : "Nhập nội dung tranh chấp cần đối soát giao dịch..."
            }
            value={financeCaseModal.reason}
            onChange={(e) =>
              setFinanceCaseModal((prev) => ({ ...prev, reason: e.target.value }))
            }
          />
          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--covie-muted)", lineHeight: 1.45 }}>
            Đội ngũ vận hành CoVie sẽ kiểm tra đối soát với cổng thanh toán và phản hồi qua kênh hỗ trợ người bán.
          </p>
        </div>
      </Modal>
    </section>
  );
}
