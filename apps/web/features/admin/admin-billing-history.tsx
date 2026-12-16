"use client";

import { useEffect, useRef, useState } from "react";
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
import { ClockCounterClockwise, Tag, ShieldCheck, MagnifyingGlass } from "@phosphor-icons/react";
import { AdminSurface, formatAdminDate, formatAdminMoney } from "./admin-ui";
import styles from "./admin-billing-screen.module.css";

type PriceHistory = Required<components["schemas"]["PriceHistory"]>;
type PolicyHistory = Required<components["schemas"]["PolicyHistory"]>;
type Query = { kind: "price" | "policy"; code: string; offset: number };
type History = { kind: "price"; items: PriceHistory[] } | { kind: "policy"; items: PolicyHistory[] };
const pageSize = 20;

export function AdminBillingHistory() {
  const [code, setCode] = useState("");
  const [query, setQuery] = useState<Query>();
  const [history, setHistory] = useState<History>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  useEffect(() => () => { sequence.current += 1; }, []);

  async function load(nextQuery: Query) {
    if (nextQuery.kind === "price" && !/^[A-Z0-9_]{1,60}$/.test(nextQuery.code)) {
      setError("Nhập mã gói hợp lệ để tra cứu lịch sử.");
      return;
    }
    const requestSequence = ++sequence.current;
    setQuery(nextQuery); setHistory(undefined); setLoading(true); setError("");
    const route = nextQuery.kind === "price"
      ? `/api/v1/admin/billing/plans/${encodeURIComponent(nextQuery.code)}/prices/history`
      : "/api/v1/admin/billing/policy/history";
    try {
      const response = await requestBrowserApi("GET", `${route}?limit=${pageSize}&offset=${nextQuery.offset}`);
      if (!response.ok) throw await readApiError(response);
      const result: History = nextQuery.kind === "price"
        ? { kind: "price", items: await response.json() as PriceHistory[] }
        : { kind: "policy", items: await response.json() as PolicyHistory[] };
      if (sequence.current === requestSequence) setHistory(result);
    } catch (cause) {
      if (sequence.current === requestSequence) setError(cause instanceof Error ? cause.message : "Không tải được lịch sử công bố.");
    } finally {
      if (sequence.current === requestSequence) setLoading(false);
    }
  }

  function changeCode(value: string) {
    sequence.current += 1;
    setCode(value); setQuery(undefined); setHistory(undefined); setLoading(false); setError("");
  }

  return <AdminSurface>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
      <div className={styles.reconciliationIcon} style={{ background: "rgba(4, 120, 87, 0.1)", color: "var(--covie-accent)" }}>
        <ClockCounterClockwise size={20} weight="duotone" />
      </div>
      <div>
        <h2 style={{ margin: 0 }}>Lịch sử công bố Billing</h2>
        <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--admin-text-secondary, #64748b)" }}>
          Chỉ đọc các phiên bản đã công bố, gồm lịch áp dụng tương lai và gói đã ngừng bán. Không sửa hoặc khôi phục từ lịch sử.
        </p>
      </div>
    </div>

    <div className={styles.consoleSearchCard} style={{ marginTop: 14 }}>
      <div className={styles.consoleSearchRow}>
        <div style={{ flex: 1, minWidth: 280, maxWidth: 560 }}>
          <SearchInput
            id="billing-history-code"
            label="Mã gói tra cứu lịch sử"
            value={code}
            onChange={event => changeCode(event.target.value)}
            onSearch={() => void load({ kind: "price", code: code.trim(), offset: 0 })}
            placeholder="Ví dụ: MONTHLY, SELLER_YEARLY (hoặc để trống xem chính sách)..."
            clearable
            onClear={() => changeCode("")}
          />
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignSelf: "flex-end", marginBottom: 2 }}>
          <Button
            variant="primary"
            size="md"
            disabled={loading}
            iconLeft={<Tag size={16} />}
            onClick={() => void load({ kind: "price", code: code.trim(), offset: 0 })}
          >
            Xem lịch sử giá
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={loading}
            iconLeft={<ShieldCheck size={16} />}
            onClick={() => void load({ kind: "policy", code: "", offset: 0 })}
          >
            Xem lịch sử chính sách
          </Button>
        </div>
      </div>
    </div>

    {loading && <p role="status">Đang tải lịch sử…</p>}
    {error && <><p role="alert" className="admin-error">{error}</p>{query && <Button variant="secondary" size="sm"
      onClick={() => void load(query)}>Thử lại lịch sử</Button>}</>}
    {history && query && <>
      <h3 style={{ overflowWrap: "anywhere", marginTop: 16 }}>
        {query.kind === "price" ? `Lịch sử giá: ${query.code}` : "Lịch sử chính sách mở cửa hàng"}
      </h3>
      {history.items.length === 0 ? <p>Không có phiên bản trong trang này.</p> :
        <TableContainer role="region" aria-label="Lịch sử phiên bản Billing" tabIndex={0}>
          <Table>
            <TableHeader>
              <TableRow hoverable={false}>
                <TableHead scope="col">Phiên bản</TableHead>
                <TableHead scope="col">Thông số</TableHead>
                <TableHead scope="col">Công bố lúc</TableHead>
                <TableHead scope="col">Có hiệu lực từ</TableHead>
                <TableHead scope="col">Gói</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.kind === "price"
                ? history.items.map(entry => (
                    <TableRow key={entry.version.id}>
                      <TableCell><span className={styles.codeCell}>v{entry.version.revision}</span></TableCell>
                      <TableCell><strong>{formatAdminMoney(entry.version.priceVnd)}</strong> / {entry.version.cycleMonths} tháng</TableCell>
                      <TableCell>{formatAdminDate(entry.publishedAt)}</TableCell>
                      <TableCell>{formatAdminDate(entry.version.effectiveAt)}</TableCell>
                      <TableCell>
                        <span className={`${styles.statusChip} ${entry.retired ? styles.statusNeutral : styles.statusPaid}`}>
                          <span className={styles.statusDot} />
                          {entry.retired ? "Đã ngừng bán" : "Chưa ngừng bán"}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                : history.items.map(entry => (
                    <TableRow key={entry.version.id}>
                      <TableCell><span className={styles.codeCell}>v{entry.version.revision}</span></TableCell>
                      <TableCell>{entry.version.onboardingMode}; dùng thử {entry.version.trialDays} ngày; ân hạn {entry.version.graceDays} ngày</TableCell>
                      <TableCell>{formatAdminDate(entry.publishedAt)}</TableCell>
                      <TableCell>{formatAdminDate(entry.version.effectiveAt)}</TableCell>
                      <TableCell><span className={styles.codeCell}>Toàn hệ thống</span></TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </TableContainer>}
      <div className="admin-filter-actions" style={{ flexWrap: "wrap", marginTop: 12 }}>
        <Button variant="secondary" size="sm" disabled={loading || query.offset === 0}
          onClick={() => void load({ ...query, offset: Math.max(0, query.offset - pageSize) })}>Trang lịch sử trước</Button>
        <Button variant="secondary" size="sm" disabled={loading || history.items.length < pageSize}
          onClick={() => void load({ ...query, offset: query.offset + pageSize })}>Trang lịch sử tiếp</Button>
      </div>
    </>}
  </AdminSurface>;
}
