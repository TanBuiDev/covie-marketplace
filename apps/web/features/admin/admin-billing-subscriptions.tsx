"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { components } from "@covie/api-client";
import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/input";
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Storefront, MagnifyingGlass, Info, Receipt } from "@phosphor-icons/react";
import { AdminSurface, formatAdminDate, formatAdminMoney } from "./admin-ui";
import styles from "./admin-billing-screen.module.css";

type Subscription = Required<components["schemas"]["Subscription"]>;
type Invoice = Required<components["schemas"]["Invoice"]>;
type Query = { merchantId: string; offset: number };
const pageSize = 20;

export function AdminBillingSubscriptions() {
  const [merchantId, setMerchantId] = useState("");
  const [query, setQuery] = useState<Query>();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [invoiceQuery, setInvoiceQuery] = useState<Query>();
  const [invoices, setInvoices] = useState<Invoice[]>();
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const sequence = useRef(0);
  const invoiceSequence = useRef(0);
  useEffect(() => () => { sequence.current += 1; invoiceSequence.current += 1; }, []);

  function clearInvoices() {
    invoiceSequence.current += 1;
    setInvoiceQuery(undefined); setInvoices(undefined); setInvoiceLoading(false); setInvoiceError("");
  }

  function changeMerchant(value: string) {
    sequence.current += 1;
    setMerchantId(value); setQuery(undefined); setSubscriptions(undefined); setLoading(false); setError("");
    clearInvoices();
  }

  async function load(nextQuery: Query) {
    if (nextQuery.merchantId && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(nextQuery.merchantId)) {
      setError("Merchant ID phải là UUID hợp lệ hoặc để trống để xem danh sách.");
      return;
    }
    const requestSequence = ++sequence.current;
    setQuery(nextQuery); setSubscriptions(undefined); setLoading(true); setError(""); clearInvoices();
    const scope = nextQuery.merchantId ? `&merchantId=${encodeURIComponent(nextQuery.merchantId)}` : "";
    try {
      const response = await requestBrowserApi("GET", `/api/v1/admin/billing/subscriptions?limit=${pageSize}&offset=${nextQuery.offset}${scope}`);
      if (!response.ok) throw await readApiError(response);
      const rows = await response.json() as Subscription[];
      if (sequence.current === requestSequence) setSubscriptions(rows);
    } catch (cause) {
      if (sequence.current === requestSequence) setError(cause instanceof Error ? cause.message : "Không tải được thuê bao.");
    } finally { if (sequence.current === requestSequence) setLoading(false); }
  }

  async function loadInvoices(nextQuery: Query) {
    const requestSequence = ++invoiceSequence.current;
    setInvoiceQuery(nextQuery); setInvoices(undefined); setInvoiceLoading(true); setInvoiceError("");
    try {
      const response = await requestBrowserApi("GET", `/api/v1/admin/billing/invoices?merchantId=${encodeURIComponent(nextQuery.merchantId)}&limit=${pageSize}&offset=${nextQuery.offset}`);
      if (!response.ok) throw await readApiError(response);
      const rows = await response.json() as Invoice[];
      if (invoiceSequence.current === requestSequence) setInvoices(rows);
    } catch (cause) {
      if (invoiceSequence.current === requestSequence) setInvoiceError(cause instanceof Error ? cause.message : "Không tải được hóa đơn liên quan.");
    } finally { if (invoiceSequence.current === requestSequence) setInvoiceLoading(false); }
  }

  return <AdminSurface>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
      <div className={styles.reconciliationIcon} style={{ background: "rgba(124, 58, 237, 0.1)", color: "#7c3aed" }}>
        <Storefront size={20} weight="duotone" />
      </div>
      <div>
        <h2 style={{ margin: 0 }}>Tra cứu thuê bao Seller</h2>
        <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--admin-text-secondary, #64748b)" }}>
          Trạng thái lưu hiện tại, không phải quyết định quyền bán hoặc lịch sử đầy đủ các lần chuyển trạng thái.
          OWNER là membership đang ACTIVE, không khẳng định trạng thái tài khoản hay chủ sở hữu lịch sử.
        </p>
      </div>
    </div>

    <div className={styles.consoleSearchCard} style={{ marginTop: 14 }}>
      <div className={styles.consoleSearchRow}>
        <div style={{ flex: 1, minWidth: 280, maxWidth: 560 }}>
          <SearchInput
            id="billing-subscription-merchant"
            label="Merchant ID tra cứu thuê bao"
            value={merchantId}
            onChange={event => changeMerchant(event.target.value)}
            onSearch={() => void load({ merchantId: merchantId.trim(), offset: 0 })}
            placeholder="UUID cửa hàng (bỏ trống để tải danh sách phân trang)..."
            clearable
            onClear={() => changeMerchant("")}
          />
        </div>
        <div style={{ alignSelf: "flex-end", marginBottom: 2 }}>
          <Button
            variant="primary"
            size="md"
            disabled={loading}
            iconLeft={<MagnifyingGlass size={16} />}
            onClick={() => void load({ merchantId: merchantId.trim(), offset: 0 })}
          >
            Tra cứu thuê bao
          </Button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: "1px dashed var(--covie-border)", paddingTop: 10 }}>
        <p style={{ margin: 0, fontSize: "12px", color: "var(--covie-muted)" }}>
          Để trống Merchant ID để xem danh sách phân trang; nhập UUID để tra cứu chính xác trên máy chủ.
        </p>
        <p style={{ margin: 0, fontSize: "12px", color: "var(--covie-muted)", display: "flex", alignItems: "center", gap: 4 }}>
          <Info size={14} style={{ color: "var(--covie-info)", flexShrink: 0 }} />
          <span>
            <Link href="/admin/audit" style={{ color: "var(--covie-accent)", fontWeight: 600, textDecoration: "underline" }}>
              Tra cứu nhật ký quản trị
            </Link>: dùng loại BILLING_SUBSCRIPTION và Merchant ID để tìm sự kiện vòng đời đã ghi; dùng loại BILLING_INVOICE và ID hóa đơn cho sự kiện thanh toán.
          </span>
        </p>
      </div>
    </div>

    {loading && <p role="status">Đang tải thuê bao…</p>}
    {error && <><p role="alert" className="admin-error">{error}</p>{query && <Button variant="secondary" size="sm"
      onClick={() => void load(query)}>Thử lại thuê bao</Button>}</>}
    {subscriptions && query && <>
      {subscriptions.length === 0 ? <p>Không có thuê bao trong trang này.</p> :
        <TableContainer role="region" aria-label="Danh sách thuê bao Seller" tabIndex={0}>
          <Table style={{ whiteSpace: "nowrap" }}>
            <TableHeader>
              <TableRow hoverable={false}>
                {["Cửa hàng", "Gói", "Trạng thái lưu", "Hết kỳ", "Hết ân hạn", "Ngừng gia hạn", "Membership OWNER đang ACTIVE", "Chứng từ"].map(title => (
                  <TableHead key={title} scope="col">{title}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {subscriptions.map(entry => (
                <TableRow key={entry.merchantId}>
                  <TableCell>
                    <strong>{entry.merchantName}</strong><br />
                    <span className={styles.merchantCell}>{entry.merchantId}</span>
                  </TableCell>
                  <TableCell><span className={styles.codeCell}>{entry.planCode}</span></TableCell>
                  <TableCell>
                    <span className={`${styles.statusChip} ${entry.status === "ACTIVE" ? styles.statusPaid : styles.statusPending}`}>
                      <span className={styles.statusDot} />
                      {entry.status}
                    </span>
                  </TableCell>
                  <TableCell>{formatAdminDate(entry.periodEnd)}</TableCell>
                  <TableCell>{formatAdminDate(entry.graceUntil)}</TableCell>
                  <TableCell>{entry.cancelAtPeriodEnd ? "Có" : "Không"}</TableCell>
                  <TableCell>
                    {entry.currentOwnerUserIds ? (
                      entry.currentOwnerUserIds.length ? (
                        <span className={styles.merchantCell}>{entry.currentOwnerUserIds.join(", ")}</span>
                      ) : "Không có membership OWNER đang ACTIVE"
                    ) : "Chưa có dữ liệu OWNER"}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Xem hóa đơn của ${entry.merchantId}`}
                      onClick={() => void loadInvoices({ merchantId: entry.merchantId, offset: 0 })}
                      iconLeft={<Receipt size={14} />}
                    >
                      Xem hóa đơn
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>}
      <div className="admin-filter-actions" style={{ flexWrap: "wrap", marginTop: 12 }}>
        <Button variant="secondary" size="sm" disabled={loading || query.offset === 0}
          onClick={() => void load({ ...query, offset: Math.max(0, query.offset - pageSize) })}>Trang thuê bao trước</Button>
        <Button variant="secondary" size="sm" disabled={loading || subscriptions.length < pageSize}
          onClick={() => void load({ ...query, offset: query.offset + pageSize })}>Trang thuê bao tiếp</Button>
      </div>
    </>}
    {invoiceQuery && <>
      <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--covie-border)" }}>
        <h3 style={{ overflowWrap: "anywhere", margin: "0 0 4px" }}>Hóa đơn liên quan: {invoiceQuery.merchantId}</h3>
        <p style={{ margin: "0 0 12px", fontSize: "13px", color: "var(--admin-text-secondary, #64748b)" }}>
          Chỉ hiển thị chứng từ đã lưu; không phải dòng thời gian đầy đủ của thuê bao. Không có thao tác tiền tại đây.
        </p>
        {invoiceLoading && <p role="status">Đang tải hóa đơn liên quan…</p>}
        {invoiceError && <><p role="alert" className="admin-error">{invoiceError}</p><Button variant="secondary" size="sm"
          onClick={() => void loadInvoices(invoiceQuery)}>Thử lại hóa đơn liên quan</Button></>}
        {invoices && <>
          {invoices.length === 0 ? <p>Không có hóa đơn liên quan trong trang này.</p> :
            <TableContainer role="region" aria-label="Hóa đơn liên quan của thuê bao" tabIndex={0}>
              <Table>
                <TableHeader>
                  <TableRow hoverable={false}>
                    {["Hóa đơn", "Trạng thái", "Số tiền", "Tạo lúc", "Thanh toán lúc"].map(title => (
                      <TableHead key={title} scope="col">{title}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map(entry => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <strong>{entry.invoiceNumber}</strong><br />
                        <span className={styles.merchantCell}>{entry.id}</span>
                      </TableCell>
                      <TableCell>
                        <span className={`${styles.statusChip} ${entry.status === "PAID" ? styles.statusPaid : styles.statusPending}`}>
                          <span className={styles.statusDot} />
                          {entry.status}
                        </span>
                      </TableCell>
                      <TableCell><strong>{formatAdminMoney(entry.amountVnd)}</strong></TableCell>
                      <TableCell>{formatAdminDate(entry.createdAt)}</TableCell>
                      <TableCell>{formatAdminDate(entry.paidAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>}
          <div className="admin-filter-actions" style={{ flexWrap: "wrap", marginTop: 12 }}>
            <Button variant="secondary" size="sm" disabled={invoiceLoading || invoiceQuery.offset === 0}
              onClick={() => void loadInvoices({ ...invoiceQuery, offset: Math.max(0, invoiceQuery.offset - pageSize) })}>Trang hóa đơn trước</Button>
            <Button variant="secondary" size="sm" disabled={invoiceLoading || invoices.length < pageSize}
              onClick={() => void loadInvoices({ ...invoiceQuery, offset: invoiceQuery.offset + pageSize })}>Trang hóa đơn tiếp</Button>
          </div>
        </>}
      </div>
    </>}
  </AdminSurface>;
}
