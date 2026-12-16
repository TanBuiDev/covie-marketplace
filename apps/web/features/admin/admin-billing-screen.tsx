"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Modal } from "@/components/ui/modal";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { SelectDropdown } from "@/components/ui/select-dropdown";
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
import { AdminPageHeader, AdminSurface, formatAdminDate, formatAdminMoney } from "./admin-ui";
import { requestBrowserApi } from "@/lib/api/api-client";
import { CovieApiError, readApiError } from "@/lib/api/api-error";
import type { components } from "@covie/api-client";
import {
  CreditCard,
  ChartBar,
  Tag,
  Ticket,
  Scales,
  ListDashes,
  Coins,
  Receipt,
  ClockCountdown,
  Storefront,
  WarningCircle,
  Check,
  SlidersHorizontal,
} from "@phosphor-icons/react";
import styles from "./admin-billing-screen.module.css";
import { AdminBillingReconciliation } from "./admin-billing-reconciliation";
import { AdminBillingInvoiceExport } from "./admin-billing-invoice-export";
import { AdminBillingHistory } from "./admin-billing-history";
import { AdminBillingSubscriptions } from "./admin-billing-subscriptions";

type Plan = Required<components["schemas"]["PlanOffer"]>;
type Policy = Required<components["schemas"]["Policy"]>;
type PricePreview = Required<components["schemas"]["PricePublicationPreview"]>;
type PolicyPreview = Required<components["schemas"]["PolicyPublicationPreview"]>;
type Overview = { collectedVnd: number; paidInvoices: number; pendingInvoices: number; entitledShops: number; reconciliationAlerts: number };
type BillingInvoice = Required<components["schemas"]["Invoice"]>;
type FinanceCase = { id: string; invoiceId: string; merchantId: string; kind: string; status: string; reason: string; createdAt: string; resolutionNote?: string };
type Voucher = { code: string; planCode: string | null; discountType: "FIXED" | "PERCENT";
  discountValue: number; maxRedemptions: number; perMerchantLimit: number;
  startsAt: string; endsAt: string; enabled: boolean };
type FinanceAssignment = { userId: string; role: "READER" | "OPERATOR" | "APPROVER";
  assignedBy: string; updatedAt: string };
type BillingTab = "overview" | "pricing" | "promotions" | "finance" | "all";

async function requireJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw await readApiError(response);
  return response.json() as Promise<T>;
}

export function AdminBillingScreen() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedCode, setSelectedCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("10000");
  const [newCycle, setNewCycle] = useState("1");
  const [overview, setOverview] = useState<Overview>();
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [cases, setCases] = useState<FinanceCase[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [financeAssignments, setFinanceAssignments] = useState<FinanceAssignment[]>([]);
  const [financeRoleUserId, setFinanceRoleUserId] = useState("");
  const [financeRole, setFinanceRole] = useState<FinanceAssignment["role"]>("READER");
  const [financeForbidden, setFinanceForbidden] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherPlan, setVoucherPlan] = useState("");
  const [voucherKind, setVoucherKind] = useState<"FIXED" | "PERCENT">("FIXED");
  const [voucherValue, setVoucherValue] = useState("1000");
  const [voucherMax, setVoucherMax] = useState("100");
  const [voucherPerMerchant, setVoucherPerMerchant] = useState("1");
  const [voucherStart, setVoucherStart] = useState("");
  const [voucherEnd, setVoucherEnd] = useState("");
  const [grantMerchantId, setGrantMerchantId] = useState("");
  const [grantEnd, setGrantEnd] = useState("");
  const [grantReason, setGrantReason] = useState("");
  const [policy, setPolicy] = useState<Policy>();
  const [price, setPrice] = useState("");
  const [months, setMonths] = useState("1");
  const [mode, setMode] = useState("PAY_BEFORE_SELL");
  const [trial, setTrial] = useState("0");
  const [grace, setGrace] = useState("3");
  const [effectiveAt, setEffectiveAt] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [initialLoadFailed, setInitialLoadFailed] = useState(false);
  const [publicationStale, setPublicationStale] = useState(false);
  const [activeTab, setActiveTab] = useState<BillingTab>("overview");
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "error" | "warning" | "info" | "success";
    onConfirm: () => Promise<void> | void;
  }>({
    open: false,
    title: "",
    description: "",
    onConfirm: () => {},
  });
  const [resolveModal, setResolveModal] = useState<{
    open: boolean;
    caseId: string;
    status: "REVIEWING" | "REJECTED" | "CONFIRMED";
    note: string;
    externalReference: string;
    error?: string;
  }>({
    open: false,
    caseId: "",
    status: "REVIEWING",
    note: "",
    externalReference: "",
  });

  const load = useCallback(async () => {
    const [priceRes, policyRes, overviewRes, invoiceRes, caseRes, voucherRes, roleRes] = await Promise.all([
      requestBrowserApi("GET", "/api/v1/admin/billing/plans"),
      requestBrowserApi("GET", "/api/v1/admin/billing/policy/latest"),
      requestBrowserApi("GET", "/api/v1/admin/billing/overview"),
      requestBrowserApi("GET", "/api/v1/admin/billing/invoices?limit=20"),
      requestBrowserApi("GET", "/api/v1/admin/billing/finance-cases?limit=30"),
      requestBrowserApi("GET", "/api/v1/admin/billing/vouchers"),
      requestBrowserApi("GET", "/api/v1/admin/billing/finance-access")
    ]);
    const values = await requireJson<Plan[]>(priceRes);
    const settings = await requireJson<Policy>(policyRes);
    // When fine-grained finance roles are enabled, a policy Admin may still
    // manage plans without being allowed to read invoices or finance cases.
    const denied = [overviewRes, invoiceRes, caseRes].some(response => response.status === 403);
    if (denied) {
      setFinanceForbidden(true);
      setOverview(undefined); setInvoices([]); setCases([]);
    } else {
      const totals = await requireJson<Overview>(overviewRes);
      const ledger = await requireJson<BillingInvoice[]>(invoiceRes);
      const financeCases = await requireJson<FinanceCase[]>(caseRes);
      setFinanceForbidden(false);
      setCases(financeCases);
      setOverview(totals); setInvoices(ledger);
    }
    const promotionList = await requireJson<Voucher[]>(voucherRes);
    setVouchers(promotionList);
    setFinanceAssignments(await requireJson<FinanceAssignment[]>(roleRes));
    setPlans(values); setPolicy(settings);
    setSelectedCode(previous => values.some(p => p.code === previous) ? previous : (values[0]?.code ?? ""));
    const first = values[0];
    if (first) {
      setPrice(previous => previous || String(first.priceVnd));
      setMonths(previous => previous || String(first.cycleMonths));
    }
    setMode(settings.onboardingMode);
    setTrial(String(settings.trialDays));
    setGrace(String(settings.graceDays));
  }, []);

  useEffect(() => {
    let valid = true;
    Promise.resolve().then(() => {
      if (!valid) return;
      load().catch(cause => { if (valid) {
        setInitialLoadFailed(true);
        setError(cause instanceof Error ? cause.message : "Không tải được chính sách");
      } })
        .finally(() => { if (valid) setLoading(false); });
    });
    return () => { valid = false; };
  }, [load]);

  async function retryInitialLoad() {
    if (loading) return;
    setLoading(true); setError("");
    try {
      await load();
      setInitialLoadFailed(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được chính sách");
    } finally { setLoading(false); }
  }

  async function save(kind: "price" | "policy") {
    if (saving || publicationStale) return;
    setError(""); setNotice("");
    const date = new Date(effectiveAt);
    if (!effectiveAt || Number.isNaN(date.getTime()) || date <= new Date()) {
      setError("Chọn ngày giờ có hiệu lực trong tương lai."); return;
    }
    setSaving(true);
    try {
      const url = kind === "price"
        ? `/api/v1/admin/billing/plans/${encodeURIComponent(selectedCode)}/prices`
        : "/api/v1/admin/billing/policy";
      const body = kind === "price"
        ? { priceVnd: Number(price), cycleMonths: Number(months), effectiveAt: date.toISOString() }
        : { onboardingMode: mode, trialDays: Number(trial), graceDays: Number(grace), effectiveAt: date.toISOString() };
      const expectedRevision = kind === "price"
        ? plans.find(plan => plan.code === selectedCode)?.revision
        : policy?.revision;
      if (!expectedRevision) throw new Error("Không xác định được phiên bản. Vui lòng tải lại.");
      const headers = { "If-Match": `"${expectedRevision}"` };
      const response = await requestBrowserApi("POST", `${url}/preview`, body, headers);
      let values: string;
      let cohort: number;
      let observedAt: string;
      if (kind === "price") {
        const preview = await requireJson<PricePreview>(response);
        values = `Gói ${selectedCode}, bản đã công bố ${preview.previous.revision}: `
          + `${formatAdminMoney(preview.previous.priceVnd ?? 0)} / ${preview.previous.cycleMonths} tháng → `
          + `${formatAdminMoney(preview.proposed.priceVnd ?? 0)} / ${preview.proposed.cycleMonths} tháng.\n`
          + `Có hiệu lực từ: ${formatAdminDate(preview.proposed.effectiveAt)}`;
        cohort = preview.referencingMerchants;
        observedAt = preview.observedAt;
      } else {
        const preview = await requireJson<PolicyPreview>(response);
        values = `Bản đã công bố ${preview.previous.revision}: ${preview.previous.onboardingMode}, `
          + `dùng thử ${preview.previous.trialDays} ngày, ân hạn ${preview.previous.graceDays} ngày → `
          + `${preview.proposed.onboardingMode}, dùng thử ${preview.proposed.trialDays} ngày, `
          + `ân hạn ${preview.proposed.graceDays} ngày.\nCó hiệu lực từ: ${formatAdminDate(preview.proposed.effectiveAt)}`;
        cohort = preview.referencingMerchants;
        observedAt = preview.observedAt;
      }
      const message = `${values}\nHồ sơ thuê bao hiện có (mọi trạng thái): ${cohort}, ghi nhận ${formatAdminDate(observedAt)}.\n`
        + "Đây là nhóm tham chiếu, không phải dự báo chính xác số shop sẽ chịu tác động; không gồm shop chưa có thuê bao. "
        + "Không tự thay đổi hóa đơn, kỳ đã trả hoặc trial/ân hạn đã chốt. Bản đã công bố có thể chưa tới ngày hiệu lực.\n"
        + "Xác nhận công bố? Không thể sửa phiên bản đã phát hành.";
      setSaving(false);
      setConfirmDialog({
        open: true,
        title: `Xác nhận công bố ${kind === "price" ? "giá mới" : "chính sách mới"}`,
        description: message,
        confirmLabel: "Xác nhận công bố",
        cancelLabel: "Hủy bỏ",
        variant: "warning",
        onConfirm: async () => {
          setConfirmDialog((prev) => ({ ...prev, open: false }));
          setSaving(true);
          try {
            await requireJson(await requestBrowserApi("POST", url, body, headers));
            setNotice("Đã tạo phiên bản mới; giá và chính sách có hiệu lực theo lịch đã chọn.");
            await load();
          } catch (cause) {
            if (cause instanceof CovieApiError && cause.status === 409) setPublicationStale(true);
            setError(cause instanceof Error ? cause.message : "Không thể lưu chính sách");
          } finally {
            setSaving(false);
          }
        },
      });
    } catch (cause) {
      if (cause instanceof CovieApiError && cause.status === 409) setPublicationStale(true);
      setError(cause instanceof Error ? cause.message : "Không thể lưu chính sách");
      setSaving(false);
    }
  }

  async function reloadPublication() {
    if (saving) return;
    setSaving(true); setError("");
    try {
      await load();
      setPublicationStale(false);
      setNotice("Đã tải phiên bản mới nhất. Kiểm tra lại thông số và ngày hiệu lực trước khi công bố.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được phiên bản");
    } finally { setSaving(false); }
  }

  async function createPlan() {
    if (saving) return;
    setError(""); setNotice("");
    const date = new Date(effectiveAt);
    if (!effectiveAt || Number.isNaN(date.getTime()) || date < new Date()) {
      setError("Chọn ngày giờ có hiệu lực."); return;
    }
    if (!/^[A-Z0-9_]{1,60}$/.test(newCode) || !newName.trim() || Number(newPrice) <= 0
      || !Number.isInteger(Number(newCycle)) || Number(newCycle) < 1 || Number(newCycle) > 120) {
      setError("Mã gói, tên, giá và chu kỳ không hợp lệ."); return;
    }
    setConfirmDialog({
      open: true,
      title: "Xác nhận tạo gói thuê bao mới",
      description: `Tạo gói thuê bao '${newCode}' (${newName.trim()}) với giá ${Number(newPrice).toLocaleString("vi-VN")} VND / ${newCycle} tháng?`,
      confirmLabel: "Tạo gói",
      cancelLabel: "Hủy bỏ",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true);
        try {
          await requireJson(await requestBrowserApi("POST", "/api/v1/admin/billing/plans",
            { code: newCode, displayName: newName.trim(), priceVnd: Number(newPrice),
              cycleMonths: Number(newCycle), effectiveAt: date.toISOString() }));
          setNotice("Gói mới đã được tạo. Giá có hiệu lực theo lịch đã chọn.");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể tạo gói mới");
        } finally { setSaving(false); }
      },
    });
  }

  async function retirePlan() {
    if (!selectedCode || saving) return;
    setConfirmDialog({
      open: true,
      title: "Xác nhận ngừng bán gói",
      description: `Ngừng bán gói '${selectedCode}'? Thuê bao/hóa đơn đã thanh toán vẫn được giữ nguyên.`,
      confirmLabel: "Ngừng bán",
      cancelLabel: "Hủy bỏ",
      variant: "warning",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true); setError(""); setNotice("");
        try {
          const response = await requestBrowserApi("POST",
            `/api/v1/admin/billing/plans/${encodeURIComponent(selectedCode)}/retire`);
          if (!response.ok) throw await readApiError(response);
          setNotice("Đã ngừng bán gói; dữ liệu đã thanh toán được giữ nguyên.");
          setSelectedCode(""); setPrice(""); setMonths("1");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể ngừng bán gói");
        } finally { setSaving(false); }
      },
    });
  }

  function handleOpenResolveCase(id: string, status: "REVIEWING" | "REJECTED" | "CONFIRMED") {
    if (saving) return;
    setResolveModal({
      open: true,
      caseId: id,
      status,
      note: "",
      externalReference: "",
      error: undefined,
    });
  }

  async function submitResolveCase() {
    if (saving) return;
    if (!resolveModal.note.trim()) {
      setResolveModal((prev) => ({ ...prev, error: "Vui lòng nhập ghi chú hoặc lý do xử lý." }));
      return;
    }
    if (resolveModal.status === "CONFIRMED") {
      if (!resolveModal.externalReference || resolveModal.externalReference.trim().length < 6) {
        setResolveModal((prev) => ({ ...prev, error: "Nhập mã tham chiếu ngân hàng/nhà cung cấp (tối thiểu 6 ký tự)." }));
        return;
      }
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requireJson(await requestBrowserApi("POST",
        `/api/v1/admin/billing/finance-cases/${encodeURIComponent(resolveModal.caseId)}/resolve`,
        {
          status: resolveModal.status,
          note: resolveModal.note.trim(),
          externalReference: resolveModal.status === "CONFIRMED" ? resolveModal.externalReference.trim() : null,
        }));
      setNotice("Đã cập nhật hồ sơ tài chính và ghi nhật ký quản trị.");
      setResolveModal((prev) => ({ ...prev, open: false }));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không xử lý được hồ sơ");
    } finally {
      setSaving(false);
    }
  }

  async function grantFreeAccess() {
    if (saving) return;
    const until = new Date(grantEnd);
    if (!/^[0-9a-f-]{36}$/i.test(grantMerchantId) || !grantReason.trim()
        || !grantEnd || Number.isNaN(until.getTime()) || until <= new Date()) {
      setError("Nhập Merchant ID, ngày kết thúc và lý do hợp lệ."); return;
    }
    setConfirmDialog({
      open: true,
      title: "Cấp quyền miễn phí có thời hạn",
      description: `Cấp quyền miễn phí cho cửa hàng '${grantMerchantId}' đến ${grantEnd}? Thao tác sẽ được lưu vào nhật ký kiểm toán.`,
      confirmLabel: "Cấp quyền",
      cancelLabel: "Hủy bỏ",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true); setError(""); setNotice("");
        try {
          await requireJson(await requestBrowserApi("POST",
            `/api/v1/admin/billing/merchants/${encodeURIComponent(grantMerchantId)}/grants`,
            { validUntil: until.toISOString(), reason: grantReason.trim() }));
          setNotice("Đã cấp quyền miễn phí có thời hạn và ghi nhật ký.");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể cấp quyền");
        } finally { setSaving(false); }
      },
    });
  }

  async function createVoucher() {
    if (saving) return;
    const from = new Date(voucherStart);
    const until = new Date(voucherEnd);
    const value = voucherKind === "PERCENT"
      ? Math.round(Number(voucherValue) * 100) : Number(voucherValue);
    if (!/^[A-Z0-9_-]{4,32}$/.test(voucherCode)
      || !Number.isSafeInteger(value) || value <= 0
      || (voucherKind === "PERCENT" && value >= 10000)
      || !Number.isInteger(Number(voucherMax)) || Number(voucherMax) < 1
      || !Number.isInteger(Number(voucherPerMerchant)) || Number(voucherPerMerchant) < 1
      || !voucherStart || !voucherEnd || Number.isNaN(from.getTime()) ||
      Number.isNaN(until.getTime()) || until <= from || until <= new Date()) {
      setError("Kiểm tra mã, mức giảm, hạn mức và khoảng thời gian voucher."); return;
    }
    setConfirmDialog({
      open: true,
      title: "Phát hành mã giảm giá thuê bao",
      description: `Phát hành mã giảm giá '${voucherCode}'? Hạn mức sử dụng không thể tăng tùy ý sau khi có hóa đơn.`,
      confirmLabel: "Phát hành voucher",
      cancelLabel: "Hủy bỏ",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true); setError(""); setNotice("");
        try {
          await requireJson(await requestBrowserApi("POST", "/api/v1/admin/billing/vouchers", {
            code: voucherCode, planCode: voucherPlan || null, discountType: voucherKind,
            discountValue: value, maxRedemptions: Number(voucherMax),
            perMerchantLimit: Number(voucherPerMerchant),
            startsAt: from.toISOString(), endsAt: until.toISOString()
          }));
          setNotice("Đã phát hành voucher cho phí thuê bao Seller.");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể tạo voucher");
        } finally { setSaving(false); }
      },
    });
  }

  async function disableVoucher(code: string) {
    if (saving) return;
    setConfirmDialog({
      open: true,
      title: "Ngừng nhận mã giảm giá",
      description: `Ngừng nhận mã ${code} cho hóa đơn mới?`,
      confirmLabel: "Tắt mã",
      cancelLabel: "Hủy bỏ",
      variant: "warning",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true); setError(""); setNotice("");
        try {
          const response = await requestBrowserApi("POST",
            `/api/v1/admin/billing/vouchers/${encodeURIComponent(code)}/disable`);
          if (!response.ok) throw await readApiError(response);
          setNotice("Đã ngừng sử dụng mã cho các hóa đơn mới.");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể ngừng voucher");
        } finally { setSaving(false); }
      },
    });
  }

  async function assignFinanceRole() {
    if (saving || !/^[0-9a-f-]{36}$/i.test(financeRoleUserId)) {
      setError("Nhập User ID hợp lệ của tài khoản Admin cần cấp quyền.");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "Cấp quyền tài chính",
      description: `Cấp quyền tài chính '${financeRole}' cho tài khoản ${financeRoleUserId}? Cần phê duyệt vận hành riêng.`,
      confirmLabel: "Cấp quyền",
      cancelLabel: "Hủy bỏ",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true); setError(""); setNotice("");
        try {
          await requireJson(await requestBrowserApi("POST",
            `/api/v1/admin/billing/finance-access/${encodeURIComponent(financeRoleUserId)}`,
            { role: financeRole }));
          setNotice("Đã phân quyền tài chính và ghi lịch sử quản trị.");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể phân quyền tài chính");
        } finally { setSaving(false); }
      },
    });
  }

  async function revokeFinanceRole(userId: string) {
    if (saving) return;
    setConfirmDialog({
      open: true,
      title: "Thu hồi quyền tài chính",
      description: `Thu hồi quyền tài chính của tài khoản '${userId}'?`,
      confirmLabel: "Thu hồi",
      cancelLabel: "Hủy bỏ",
      variant: "warning",
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, open: false }));
        setSaving(true); setError(""); setNotice("");
        try {
          const response = await requestBrowserApi("DELETE",
            `/api/v1/admin/billing/finance-access/${encodeURIComponent(userId)}`);
          if (!response.ok) throw await readApiError(response);
          setNotice("Đã thu hồi quyền tài chính.");
          await load();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Không thể thu hồi quyền");
        } finally { setSaving(false); }
      },
    });
  }

  function handleSetEffectivePreset(days: number) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    setEffectiveAt(d.toISOString().slice(0, 16));
  }

  function handleSetEffectiveNextMonth() {
    const d = new Date();
    d.setMonth(d.getMonth() + 1, 1);
    d.setHours(0, 0, 0, 0);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    setEffectiveAt(d.toISOString().slice(0, 16));
  }

  return <div className={`admin-page-stack ${styles.screen}`}>
    <AdminPageHeader
      title="Thuê bao Seller"
      subtitle="Bảng giá và chính sách kinh doanh do máy chủ quản lý theo phiên bản."
      icon={<CreditCard size={22} weight="duotone" />}
      action={
        <Button
          href="/admin/settings?section=billing"
          variant="secondary"
          size="sm"
          iconLeft={<SlidersHorizontal size={16} weight="duotone" />}
        >
          Cài đặt Billing
        </Button>
      }
    />

    {/* Quick Settings Banner */}
    <div className={styles.settingsBanner}>
      <div className={styles.settingsBannerContent}>
        <div className={styles.settingsBannerIcon}>
          <SlidersHorizontal size={20} weight="duotone" />
        </div>
        <div>
          <strong className={styles.settingsBannerTitle}>
            <Link href="/admin/settings?section=billing" style={{ color: "inherit", textDecoration: "none" }}>
              Cấu hình kiểm soát thu phí, nhắc gia hạn, phân quyền và giới hạn tạo giao dịch
            </Link>
          </strong>
          <p className={styles.settingsBannerSubtitle}>
            Thiết lập ngưỡng tạo hóa đơn pending, cửa sổ gửi thông báo nhắc gia hạn tự động và phân quyền vai trò tài chính chuyên trách.
          </p>
        </div>
      </div>
      <Button
        href="/admin/settings?section=billing"
        variant="secondary"
        size="sm"
        className={styles.settingsBannerButton}
      >
        Mở cấu hình →
      </Button>
    </div>

    {error ? <p role="alert" className="admin-error">{error}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
    {loading ? <p role="status">Đang tải Billing…</p> : initialLoadFailed ? (
      <Button variant="secondary" type="button" onClick={() => void retryInitialLoad()}>
        Tải lại dữ liệu Billing
      </Button>
    ) : (
      <>
        {financeForbidden ? <p role="alert">
          Tài khoản này chưa được cấp quyền đọc dữ liệu tài chính. Bạn vẫn có thể quản lý bảng giá và chính sách Seller.
        </p> : null}

        {/* Tab Navigation */}
        <div style={{ marginBottom: 16 }}>
          <Tabs
            items={[
              {
                key: "overview",
                label: "Tổng quan & Giao dịch",
                icon: <ChartBar size={16} weight="duotone" />,
                count: invoices.length || undefined,
              },
              {
                key: "pricing",
                label: "Gói cước & Bảng giá",
                icon: <Tag size={16} weight="duotone" />,
                count: plans.length || undefined,
              },
              {
                key: "promotions",
                label: "Khuyến mại & Quyền lợi",
                icon: <Ticket size={16} weight="duotone" />,
                count: vouchers.length || undefined,
              },
              {
                key: "finance",
                label: "Kế toán & Tranh chấp",
                icon: <Scales size={16} weight="duotone" />,
                count: cases.length || undefined,
              },
              {
                key: "all",
                label: "Tất cả",
                icon: <ListDashes size={16} weight="duotone" />,
              },
            ]}
            value={activeTab}
            onChange={(key) => setActiveTab(key as BillingTab)}
            variant="segmented"
            ariaLabel="Phân nhóm quản lý billing"
          />
        </div>

        {/* TAB 1: Tổng quan & Giao dịch */}
        <div className={`${styles.tabContent} ${activeTab === "all" || activeTab === "overview" ? styles.tabContentActive : styles.tabContentHidden}`}>
          <AdminSurface>
            <h2>Tổng quan thu phí Seller</h2>
            {financeForbidden ? (
              <p>Chưa được cấp quyền xem tổng quan tài chính.</p>
            ) : (
              <div className={styles.kpiGrid}>
                {/* KPI 1: Đã thu */}
                <div className={`${styles.kpiCard} ${styles.kpiCardEmerald}`}>
                  <div className={styles.kpiHeader}>
                    <p className={styles.kpiLabel}>
                      Đã thu: <strong>{formatAdminMoney(overview?.collectedVnd ?? 0)}</strong>
                    </p>
                    <div className={`${styles.kpiIconBadge} ${styles.iconEmerald}`}>
                      <Coins size={20} weight="duotone" />
                    </div>
                  </div>
                  <div className={styles.kpiBigNumber}>
                    {formatAdminMoney(overview?.collectedVnd ?? 0)}
                  </div>
                  <div className={styles.kpiFooter}>
                    <span className={styles.kpiSub}>Thực thu qua cổng thanh toán payOS</span>
                  </div>
                </div>

                {/* KPI 2: Hóa đơn đã trả */}
                <div className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
                  <div className={styles.kpiHeader}>
                    <p className={styles.kpiLabel}>
                      Hóa đơn đã trả: <strong>{overview?.paidInvoices ?? 0}</strong>
                    </p>
                    <div className={`${styles.kpiIconBadge} ${styles.iconBlue}`}>
                      <Receipt size={20} weight="duotone" />
                    </div>
                  </div>
                  <div className={styles.kpiBigNumber}>
                    {overview?.paidInvoices ?? 0}
                  </div>
                  <div className={styles.kpiFooter}>
                    <span className={styles.kpiSub}>Hóa đơn hoàn tất thanh toán</span>
                  </div>
                </div>

                {/* KPI 3: Đang chờ */}
                <div className={`${styles.kpiCard} ${styles.kpiCardAmber}`}>
                  <div className={styles.kpiHeader}>
                    <p className={styles.kpiLabel}>
                      Đang chờ: <strong>{overview?.pendingInvoices ?? 0}</strong>
                    </p>
                    <div className={`${styles.kpiIconBadge} ${styles.iconAmber}`}>
                      <ClockCountdown size={20} weight="duotone" />
                    </div>
                  </div>
                  <div className={styles.kpiBigNumber}>
                    {overview?.pendingInvoices ?? 0}
                  </div>
                  <div className={styles.kpiFooter}>
                    <span className={styles.kpiSub}>Chờ người bán quét mã VietQR</span>
                  </div>
                </div>

                {/* KPI 4: Cửa hàng có quyền bán */}
                <div className={`${styles.kpiCard} ${styles.kpiCardPurple}`}>
                  <div className={styles.kpiHeader}>
                    <p className={styles.kpiLabel}>
                      Cửa hàng có quyền bán: <strong>{overview?.entitledShops ?? 0}</strong>
                    </p>
                    <div className={`${styles.kpiIconBadge} ${styles.iconPurple}`}>
                      <Storefront size={20} weight="duotone" />
                    </div>
                  </div>
                  <div className={styles.kpiBigNumber}>
                    {overview?.entitledShops ?? 0}
                  </div>
                  <div className={styles.kpiFooter}>
                    <span className={styles.kpiSub}>Gian hàng đang trong kỳ hiệu lực</span>
                  </div>
                </div>

                {/* KPI 5: Cảnh báo đối soát */}
                <div className={`${styles.kpiCard} ${(overview?.reconciliationAlerts ?? 0) > 0 ? styles.kpiCardRed : styles.kpiCardSlate}`}>
                  <div className={styles.kpiHeader}>
                    <p className={styles.kpiLabel}>
                      Cảnh báo đối soát: <strong>{overview?.reconciliationAlerts ?? 0}</strong>
                    </p>
                    <div className={`${styles.kpiIconBadge} ${(overview?.reconciliationAlerts ?? 0) > 0 ? styles.iconRed : styles.iconSlate}`}>
                      <WarningCircle size={20} weight="duotone" />
                    </div>
                  </div>
                  <div className={styles.kpiBigNumber}>
                    {overview?.reconciliationAlerts ?? 0}
                  </div>
                  <div className={styles.kpiFooter}>
                    <span className={styles.kpiSub}>
                      {(overview?.reconciliationAlerts ?? 0) > 0 ? "Phát hiện giao dịch chưa khớp" : "Khớp 100% dữ liệu thanh toán"}
                    </span>
                  </div>
                </div>
              </div>
            )}
            <p style={{ marginTop: 14 }}>Số liệu thu phí dịch vụ cửa hàng, không bao gồm doanh thu đơn hàng buyer.</p>
          </AdminSurface>

          <AdminSurface>
            <div className={styles.tableHeaderRow}>
              <div>
                <h2 style={{ margin: 0 }}>Giao dịch gần đây</h2>
                <p className={styles.sectionSubtitle}>Danh sách hóa đơn phí thuê bao phát sinh từ các cửa hàng qua cổng thanh toán payOS.</p>
              </div>
              {!financeForbidden ? <AdminBillingInvoiceExport /> : null}
            </div>

            {financeForbidden ? <p>Chưa được cấp quyền xem giao dịch thuê bao.</p> : invoices.length === 0 ? <p>Chưa có giao dịch thuê bao.</p> : (
              <TableContainer className="admin-table-scroll" role="region" aria-label="Danh sách giao dịch thuê bao" tabIndex={0}>
                <Table className="admin-data-table">
                  <TableHeader>
                    <TableRow hoverable={false}>
                      <TableHead scope="col">Hóa đơn</TableHead>
                      <TableHead scope="col">Cửa hàng</TableHead>
                      <TableHead scope="col">Số tiền</TableHead>
                      <TableHead scope="col">Trạng thái</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map(invoice => (
                      <TableRow key={invoice.id}>
                        <TableCell><span className={styles.codeCell}>{invoice.invoiceNumber}</span></TableCell>
                        <TableCell><span className={styles.merchantCell}>{invoice.merchantId}</span></TableCell>
                        <TableCell><strong>{formatAdminMoney(invoice.amountVnd)}</strong></TableCell>
                        <TableCell>
                          <span className={`${styles.statusChip} ${invoice.status === "PAID" ? styles.statusPaid : styles.statusPending}`}>
                            <span className={styles.statusDot} />
                            {invoice.status}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            <AdminBillingReconciliation invoices={invoices} onComplete={load} />
          </AdminSurface>

          <AdminBillingSubscriptions />
          <AdminBillingHistory />
        </div>

        {/* TAB 2: Gói cước & Bảng giá (Pricing & Plan Studio) */}
        <div className={`${styles.tabContent} ${activeTab === "all" || activeTab === "pricing" ? styles.tabContentActive : styles.tabContentHidden}`}>
          <AdminSurface>
            <h2>Bảng giá công bố mới nhất</h2>
            <p>Bảng giá cước dịch vụ Seller được quản lý chặt chẽ theo từng phiên bản (Revision) và lịch có hiệu lực.</p>

            {/* Visual Plan Deck */}
            {plans.length === 0 ? (
              <p>Không có gói đang bán.</p>
            ) : (
              <div className={styles.planDeckGrid}>
                {plans.map(plan => {
                  const isSelected = selectedCode === plan.code;
                  return (
                    <div
                      key={plan.id}
                      className={`${styles.planCard} ${isSelected ? styles.planCardSelected : ""}`}
                      onClick={() => {
                        setSelectedCode(plan.code);
                        setPrice(String(plan.priceVnd));
                        setMonths(String(plan.cycleMonths));
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={e => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedCode(plan.code);
                          setPrice(String(plan.priceVnd));
                          setMonths(String(plan.cycleMonths));
                        }
                      }}
                    >
                      <div className={styles.planCardHeader}>
                        <h3 className={styles.planCardTitle}>{plan.name}</h3>
                        <span className={styles.planCodeBadge}>{plan.code}</span>
                      </div>
                      <div className={styles.planPriceWrapper}>
                        <div className={styles.planPriceBig}>{formatAdminMoney(plan.priceVnd)}</div>
                        <div className={styles.planCycleRate}>
                          Chu kỳ {plan.cycleMonths} tháng
                          {plan.cycleMonths > 1
                            ? ` (~${formatAdminMoney(Math.round(plan.priceVnd / plan.cycleMonths))}/tháng)`
                            : ""}
                        </div>
                      </div>
                      <p className={styles.planSummaryLine}>
                        <strong>{plan.name}</strong>: {formatAdminMoney(plan.priceVnd)} / {plan.cycleMonths} tháng, phiên bản {plan.revision}; có hiệu lực từ {formatAdminDate(plan.effectiveAt)}
                      </p>
                      <div className={styles.planCardMeta}>
                        {isSelected ? (
                          <span className={styles.planSelectedPill}>
                            <Check size={14} weight="bold" /> Đang chọn điều chỉnh
                          </span>
                        ) : (
                          <span style={{ fontSize: "12px", color: "var(--admin-text-secondary)" }}>
                            Nhấn để chọn gói này
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ marginBottom: 14 }}>
              <SelectDropdown
                id="billing-plan"
                label="Chọn gói muốn cập nhật"
                value={selectedCode}
                options={plans.map(plan => ({
                  value: plan.code,
                  label: `${plan.name} (${plan.code})`,
                  hint: `${formatAdminMoney(plan.priceVnd)} / ${plan.cycleMonths} tháng`,
                }))}
                onChange={val => {
                  setSelectedCode(val);
                  const plan = plans.find(p => p.code === val);
                  if (plan) { setPrice(String(plan.priceVnd)); setMonths(String(plan.cycleMonths)); }
                }}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-price"
                label="Giá mới (VND)"
                type="number"
                min="0"
                value={price}
                onChange={e => setPrice(e.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-months"
                label="Số tháng"
                type="number"
                min="1"
                max="120"
                value={months}
                onChange={e => setMonths(e.target.value)}
              />
            </div>
          </AdminSurface>

          <AdminSurface>
            <h2>Công bố phiên bản mới</h2>
            <p>Chọn thời điểm áp dụng. Hóa đơn hiện hữu giữ nguyên bản giá đã xác nhận.</p>
            <p>Thông số đang hiển thị là bản công bố mới nhất, gồm cả phiên bản đã lên lịch.</p>
            {publicationStale && <Button variant="secondary" disabled={saving}
              onClick={() => void reloadPublication()}>Tải lại phiên bản để xem lại</Button>}
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-effective"
                label="Có hiệu lực từ"
                type="datetime-local"
                value={effectiveAt}
                onChange={e => setEffectiveAt(e.target.value)}
              />
              <div className={styles.presetRow}>
                <span className={styles.presetLabel}>Chọn nhanh:</span>
                <Button variant="ghost" size="sm" type="button" className={styles.presetButton} onClick={() => handleSetEffectivePreset(1)}>+1 ngày</Button>
                <Button variant="ghost" size="sm" type="button" className={styles.presetButton} onClick={() => handleSetEffectivePreset(7)}>+7 ngày</Button>
                <Button variant="ghost" size="sm" type="button" className={styles.presetButton} onClick={() => handleSetEffectivePreset(30)}>+30 ngày</Button>
                <Button variant="ghost" size="sm" type="button" className={styles.presetButton} onClick={() => handleSetEffectiveNextMonth()}>Đầu tháng sau</Button>
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
              <Button variant="primary" disabled={saving || publicationStale || !selectedCode}
                onClick={() => void save("price")}>{saving ? "Đang lưu…" : "Công bố giá mới"}</Button>
              <Button variant="secondary" disabled={saving || publicationStale}
                onClick={() => void save("policy")}>{saving ? "Đang lưu…" : "Công bố chính sách mới"}</Button>
            </div>
          </AdminSurface>

          <AdminSurface>
            <h2>Tạo và quản lý nhiều gói</h2>
            <p>Có thể đồng thời bán gói tháng, 3 tháng, 12 tháng. Không cần thay đổi mã nguồn khi bổ sung giá.</p>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-new-code"
                label="Mã gói (chữ in hoa, số, gạch dưới)"
                value={newCode}
                onChange={event => setNewCode(event.target.value.toUpperCase())}
                placeholder="SELLER_YEARLY"
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-new-name"
                label="Tên gói"
                value={newName}
                onChange={event => setNewName(event.target.value)}
                placeholder="CoVie Seller 12 tháng"
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-new-price"
                label="Giá niêm yết (VND)"
                type="number"
                min="1"
                value={newPrice}
                onChange={event => setNewPrice(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-new-cycle"
                label="Chu kỳ (tháng)"
                type="number"
                min="1"
                max="120"
                value={newCycle}
                onChange={event => setNewCycle(event.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Button variant="primary" disabled={saving}
                onClick={() => void createPlan()}>Tạo gói mới</Button>
              <Button variant="secondary" disabled={saving || !selectedCode}
                onClick={() => void retirePlan()}>Ngừng bán gói đã chọn</Button>
            </div>
            <p>Thời điểm có hiệu lực dùng ô nhập phía cuối trang.</p>
          </AdminSurface>

          <AdminSurface>
            <h2>Chính sách mở cửa hàng</h2>
            <p>Bản công bố mới nhất {policy?.revision} — {policy?.onboardingMode === "TRIAL" ? "Dùng thử" : "Thanh toán trước"}.
              Có hiệu lực từ {formatAdminDate(policy?.effectiveAt)}; có thể chưa tới ngày áp dụng.</p>
            <div style={{ marginBottom: 14 }}>
              <SelectDropdown
                id="billing-policy"
                label="Chính sách"
                value={mode}
                options={[
                  { value: "PAY_BEFORE_SELL", label: "Thanh toán trước khi mở bán", hint: "Bắt buộc trả phí trước khi kích hoạt shop" },
                  { value: "TRIAL", label: "Cho phép dùng thử", hint: "Cho phép dùng thử có thời hạn" },
                ]}
                onChange={val => setMode(val)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-trial"
                label="Số ngày dùng thử"
                type="number"
                min="0"
                max="365"
                value={trial}
                onChange={e => setTrial(e.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-grace"
                label="Số ngày ân hạn"
                type="number"
                min="0"
                max="60"
                value={grace}
                onChange={e => setGrace(e.target.value)}
              />
            </div>
          </AdminSurface>
        </div>

        {/* TAB 3: Khuyến mại & Quyền lợi */}
        <div className={`${styles.tabContent} ${activeTab === "all" || activeTab === "promotions" ? styles.tabContentActive : styles.tabContentHidden}`}>
          <AdminSurface>
            <h2>Mã giảm phí thuê bao Seller</h2>
            <p>Áp dụng cho Seller Billing, không giảm giá các đơn hàng buyer. Mã giảm theo % nhập từ 0,01 đến dưới 100%.</p>
            <div style={{ marginBottom: 14 }}>
              <Input
                id="billing-voucher-code"
                label="Mã giảm giá"
                value={voucherCode}
                onChange={event => setVoucherCode(event.target.value.toUpperCase())}
                placeholder="COVIE_SELLER"
                maxLength={32}
              />
            </div>
            <div style={{ marginBottom: 14 }}>
              <SelectDropdown
                id="billing-voucher-plan"
                label="Chỉ áp dụng cho gói"
                value={voucherPlan}
                options={[
                  { value: "", label: "Tất cả gói đang bán" },
                  ...plans.map(plan => ({
                    value: plan.code,
                    label: `${plan.name} (${plan.code})`,
                  })),
                ]}
                onChange={val => setVoucherPlan(val)}
              />
            </div>
            <div style={{ marginBottom: 14 }}>
              <SelectDropdown<"FIXED" | "PERCENT">
                id="billing-voucher-type"
                label="Kiểu giảm"
                value={voucherKind}
                options={[
                  { value: "FIXED", label: "Số tiền VND" },
                  { value: "PERCENT", label: "Phần trăm (%)" },
                ]}
                onChange={val => setVoucherKind(val)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-voucher-value"
                label={`Mức giảm (${voucherKind === "PERCENT" ? "%" : "VND"})`}
                type="number"
                min="0.01"
                step={voucherKind === "PERCENT" ? "0.01" : "1"}
                value={voucherValue}
                onChange={event => setVoucherValue(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-voucher-limit"
                label="Tổng số lượt sử dụng"
                type="number"
                min="1"
                max="100000"
                value={voucherMax}
                onChange={event => setVoucherMax(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-voucher-per-merchant"
                label="Tối đa mỗi cửa hàng"
                type="number"
                min="1"
                max="100"
                value={voucherPerMerchant}
                onChange={event => setVoucherPerMerchant(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-voucher-start"
                label="Bắt đầu"
                type="datetime-local"
                value={voucherStart}
                onChange={event => setVoucherStart(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-voucher-end"
                label="Kết thúc"
                type="datetime-local"
                value={voucherEnd}
                onChange={event => setVoucherEnd(event.target.value)}
              />
            </div>
            <Button variant="primary" type="button"
              disabled={saving} onClick={() => void createVoucher()}>Tạo voucher thuê bao</Button>
            {vouchers.length === 0 ? <p>Chưa có mã giảm phí thuê bao.</p> : (
              <TableContainer className="admin-table-scroll" role="region" aria-label="Danh sách mã giảm giá thuê bao" tabIndex={0}>
                <Table className="admin-data-table">
                  <TableHeader>
                    <TableRow hoverable={false}>
                      <TableHead scope="col">Mã</TableHead>
                      <TableHead scope="col">Giảm</TableHead>
                      <TableHead scope="col">Giới hạn</TableHead>
                      <TableHead scope="col">Trạng thái</TableHead>
                      <TableHead scope="col">Quản lý</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vouchers.map(v => (
                      <TableRow key={v.code}>
                        <TableCell>{v.code}</TableCell>
                        <TableCell>
                          {v.discountType === "PERCENT"
                            ? (v.discountValue / 100).toLocaleString("vi-VN") + "%"
                            : formatAdminMoney(v.discountValue)}
                        </TableCell>
                        <TableCell>{v.maxRedemptions} lượt / {v.perMerchantLimit} mỗi shop</TableCell>
                        <TableCell>{v.enabled ? "Đang bật" : "Ngừng bán"}</TableCell>
                        <TableCell>
                          {v.enabled ? (
                            <Button variant="secondary" size="sm" type="button" disabled={saving} onClick={() => void disableVoucher(v.code)}>
                              Tắt mã
                            </Button>
                          ) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </AdminSurface>

          <AdminSurface>
            <h2>Cấp quyền miễn phí thủ công</h2>
            <p>Chỉ Admin được thực hiện. Backend yêu cầu phê duyệt vận hành riêng và ghi audit; không tạo giao dịch payOS.</p>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-merchant-grant"
                label="Merchant ID"
                value={grantMerchantId}
                onChange={event => setGrantMerchantId(event.target.value)}
                placeholder="UUID cửa hàng"
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-grant-until"
                label="Hạn được cấp quyền"
                type="datetime-local"
                value={grantEnd}
                onChange={event => setGrantEnd(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-grant-reason"
                label="Lý do cấp quyền"
                value={grantReason}
                onChange={event => setGrantReason(event.target.value)}
              />
            </div>
            <Button variant="secondary" disabled={saving}
              onClick={() => void grantFreeAccess()}>Cấp quyền có thời hạn</Button>
          </AdminSurface>
        </div>

        {/* TAB 4: Kế toán & Tranh chấp */}
        <div className={`${styles.tabContent} ${activeTab === "all" || activeTab === "finance" ? styles.tabContentActive : styles.tabContentHidden}`}>
          <AdminSurface>
            <h2>Phân quyền quản trị tài chính</h2>
            <p>READER chỉ xem dữ liệu, OPERATOR tiếp nhận/từ chối hồ sơ, APPROVER có quyền xác nhận hoàn tiền đã thực hiện bên ngoài CoVie. Cần bật chính sách phân quyền sau khi cấp tài khoản phù hợp.</p>
            <div style={{ marginBottom: 12 }}>
              <Input
                id="billing-finance-role-user"
                label="User ID tài khoản Admin khác"
                value={financeRoleUserId}
                placeholder="UUID Admin"
                onChange={event => setFinanceRoleUserId(event.target.value)}
              />
            </div>
            <div style={{ marginBottom: 14 }}>
              <SelectDropdown<FinanceAssignment["role"]>
                id="billing-finance-role"
                label="Vai trò tài chính"
                value={financeRole}
                options={[
                  { value: "READER", label: "READER — chỉ đọc", hint: "Chỉ được xem báo cáo & hóa đơn" },
                  { value: "OPERATOR", label: "OPERATOR — xử lý", hint: "Tiếp nhận và từ chối hồ sơ" },
                  { value: "APPROVER", label: "APPROVER — phê duyệt", hint: "Xác nhận hoàn tiền ngoài CoVie" },
                ]}
                onChange={val => setFinanceRole(val)}
              />
            </div>
            <Button variant="secondary" type="button" disabled={saving}
              onClick={() => void assignFinanceRole()}>Cấp vai trò tài chính</Button>
            {financeAssignments.length === 0 ? <p>Chưa có phân quyền tài chính riêng.</p> : (
              <TableContainer className="admin-table-scroll" role="region" aria-label="Danh sách phân quyền tài chính" tabIndex={0}>
                <Table className="admin-data-table">
                  <TableHeader>
                    <TableRow hoverable={false}>
                      <TableHead scope="col">User ID</TableHead>
                      <TableHead scope="col">Vai trò</TableHead>
                      <TableHead scope="col">Quản lý</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {financeAssignments.map(value => (
                      <TableRow key={value.userId}>
                        <TableCell>{value.userId}</TableCell>
                        <TableCell>{value.role}</TableCell>
                        <TableCell>
                          <Button variant="secondary" size="sm" type="button" disabled={saving} onClick={() => void revokeFinanceRole(value.userId)}>
                            Thu hồi
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            <small>Trước khi bật billing.finance_roles_enabled, cần phân quyền cho Admin tài chính và bật COVIE_BILLING_FINANCE_ROLE_ASSIGNMENT_APPROVED chỉ trong đợt phê duyệt vận hành.</small>
          </AdminSurface>

          <AdminSurface>
            <h2>Yêu cầu hoàn phí và tranh chấp</h2>
            <p>Hoàn tiền thực tế được xác minh ngoài CoVie trước khi Admin xác nhận. Không có API tự chuyển tiền.</p>
            {financeForbidden ? <p>Chưa được cấp quyền xem hồ sơ tài chính.</p> : cases.length === 0 ? <p>Không có hồ sơ cần xem.</p> : (
              <TableContainer className="admin-table-scroll" role="region" aria-label="Danh sách hồ sơ hoàn phí và tranh chấp" tabIndex={0}>
                <Table className="admin-data-table">
                  <TableHeader>
                    <TableRow hoverable={false}>
                      <TableHead scope="col">Hóa đơn</TableHead>
                      <TableHead scope="col">Loại</TableHead>
                      <TableHead scope="col">Lý do</TableHead>
                      <TableHead scope="col">Trạng thái</TableHead>
                      <TableHead scope="col">Xử lý</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cases.map(item => (
                      <TableRow key={item.id}>
                        <TableCell>{item.invoiceId}</TableCell>
                        <TableCell>{item.kind}</TableCell>
                        <TableCell>{item.reason}</TableCell>
                        <TableCell>{item.status}</TableCell>
                        <TableCell>
                          {item.status === "REQUESTED" || item.status === "REVIEWING" ? (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                              <Button variant="secondary" size="sm" disabled={saving} onClick={() => handleOpenResolveCase(item.id, "REVIEWING")}>
                                {item.status === "REQUESTED" ? "Tiếp nhận & kiểm tra" : "Ghi nhận kiểm tra lại"}
                              </Button>
                              <Button variant="secondary" size="sm" disabled={saving} onClick={() => handleOpenResolveCase(item.id, "REJECTED")}>
                                Từ chối
                              </Button>
                              {item.kind === "REFUND" && item.status === "REVIEWING" ? (
                                <Button variant="secondary" size="sm" disabled={saving} onClick={() => handleOpenResolveCase(item.id, "CONFIRMED")}>
                                  Xác nhận đã hoàn
                                </Button>
                              ) : null}
                            </div>
                          ) : "Đã xử lý"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </AdminSurface>
        </div>
      </>
    )}

    {/* Confirmation Alert Dialog */}
    <AlertDialog
      open={confirmDialog.open}
      title={confirmDialog.title}
      description={confirmDialog.description}
      variant={confirmDialog.variant ?? "warning"}
      confirmLabel={confirmDialog.confirmLabel ?? "Xác nhận"}
      cancelLabel={confirmDialog.cancelLabel ?? "Hủy bỏ"}
      confirmLoading={saving}
      onConfirm={() => void confirmDialog.onConfirm()}
      onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
    />

    {/* Resolve Finance Case Modal */}
    <Modal
      isOpen={resolveModal.open}
      onClose={() => setResolveModal((prev) => ({ ...prev, open: false }))}
      title={
        resolveModal.status === "CONFIRMED"
          ? "Xác nhận hoàn tiền ngoài CoVie"
          : resolveModal.status === "REJECTED"
          ? "Từ chối yêu cầu tài chính"
          : "Tiếp nhận & xử lý hồ sơ"
      }
      subtitle={`Hồ sơ ID: ${resolveModal.caseId}`}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", width: "100%" }}>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setResolveModal((prev) => ({ ...prev, open: false }))}
            disabled={saving}
          >
            Hủy bỏ
          </Button>
          <Button
            type="button"
            variant={resolveModal.status === "CONFIRMED" ? "danger" : "primary"}
            onClick={() => void submitResolveCase()}
            loading={saving}
          >
            Xác nhận xử lý
          </Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: "16px", padding: "8px 0" }}>
        {resolveModal.error && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              backgroundColor: "var(--covie-danger-bg)",
              color: "var(--covie-danger)",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            {resolveModal.error}
          </div>
        )}

        <div>
          <label
            style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: 600, color: "var(--covie-text-secondary)" }}
          >
            Kết quả xác minh hoặc lý do xử lý <span style={{ color: "var(--covie-danger)" }}>*</span>
          </label>
          <textarea
            style={{
              width: "100%",
              minHeight: "80px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid var(--covie-border-strong)",
              fontSize: "14px",
              fontFamily: "inherit",
              boxSizing: "border-box",
            }}
            placeholder="Ghi rõ lý do xử lý, kết quả trao đổi với seller hoặc đối soát ngân hàng..."
            value={resolveModal.note}
            onChange={(e) => setResolveModal((prev) => ({ ...prev, note: e.target.value, error: undefined }))}
          />
        </div>

        {resolveModal.status === "CONFIRMED" && (
          <>
            <div>
              <Input
                label="Mã tham chiếu hoàn tiền từ ngân hàng / đối tác (*)"
                placeholder="Ví dụ: REF12345678"
                value={resolveModal.externalReference}
                onChange={(e) =>
                  setResolveModal((prev) => ({ ...prev, externalReference: e.target.value, error: undefined }))
                }
              />
            </div>

            <div
              style={{
                padding: "12px",
                borderRadius: "8px",
                backgroundColor: "var(--covie-warning-bg)",
                border: "1px solid #fef3c7",
                fontSize: "13px",
                color: "var(--covie-warning)",
                lineHeight: "1.5",
              }}
            >
              ⚠️ <strong>Lưu ý quan trọng:</strong> Thao tác này ghi nhận tiền đã hoàn ngoài hệ thống CoVie. Quyền lợi từ hóa đơn liên quan sẽ được tự động thu hồi.
            </div>
          </>
        )}
      </div>
    </Modal>
  </div>;
}
