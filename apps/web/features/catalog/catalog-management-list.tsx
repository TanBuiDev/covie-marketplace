"use client";

import type { components } from "@covie/api-client";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { DisplayId } from "@/components/ui/display-id";
import { SearchInput } from "@/components/ui/input";
import { StatusChip, type StatusTone } from "@/components/ui/status-chip";
import {
  ArrowRight,
  ListBullets,
  Package,
  PlusCircle,
  SquaresFour,
  Tag,
  Wrench,
} from "@phosphor-icons/react";

type CatalogSummary = components["schemas"]["CatalogItemManagementSummaryResponse"];
type CatalogView = "PRODUCT" | "SERVICE" | "RESALE";
type StatusFilter = "ALL" | "ACTIVE" | "DRAFT" | "PAUSED";
type DisplayMode = "grid" | "table";

function listingTypeLabel(item: CatalogSummary) {
  if (item.type === "SERVICE") return "Dịch vụ";
  if (item.listingKind === "RESALE") return "Thanh lý";
  return "Sản phẩm";
}

function listingStatus(status?: CatalogSummary["listingStatus"]): { label: string; tone: StatusTone } {
  switch (status) {
    case "DRAFT":
      return { label: "Bản nháp", tone: "neutral" };
    case "ACTIVE":
      return { label: "Đang hiển thị", tone: "success" };
    case "PAUSED":
      return { label: "Tạm dừng", tone: "warning" };
    case "DELETED":
      return { label: "Đã xóa", tone: "neutral" };
    default:
      return { label: "Trạng thái đã được cập nhật", tone: "neutral" };
  }
}

function matchesView(item: CatalogSummary, view: CatalogView) {
  if (view === "SERVICE") return item.type === "SERVICE";
  if (view === "RESALE") return item.listingKind === "RESALE";
  return item.type === "PRODUCT" && item.listingKind !== "RESALE";
}

function ItemTypeIcon({ item }: { item: CatalogSummary }) {
  if (item.type === "SERVICE") return <Wrench size={24} weight="duotone" />;
  if (item.listingKind === "RESALE") return <Tag size={24} weight="duotone" />;
  return <Package size={24} weight="duotone" />;
}

/**
 * Seller Catalog Management List upgraded with Mercur (01-mercur@fd2167a) operational patterns:
 * - Segmented item-kind switcher (Product / Service / Resale) + status filter bar
 * - Dual Grid / TanStack DataTable operational view with DisplayId & StatusChip
 * - Preserves all CoVie catalog routes, statuses, and authorization scopes.
 */
export function CatalogManagementList({
  merchantId,
  items,
}: {
  merchantId: string;
  items: CatalogSummary[];
}) {
  const [view, setView] = useState<CatalogView>("PRODUCT");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [displayMode, setDisplayMode] = useState<DisplayMode>("grid");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredByType = useMemo(() => items.filter((item) => matchesView(item, view)), [items, view]);
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return filteredByType.filter((item) => {
      if (statusFilter !== "ALL" && item.listingStatus !== statusFilter) return false;
      if (q && !(item.name ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filteredByType, searchQuery, statusFilter]);

  const createHref = `/seller/${encodeURIComponent(merchantId)}/catalog/new`;

  const tableColumns = useMemo<ColumnDef<CatalogSummary, unknown>[]>(
    () => [
      {
        id: "name",
        header: "Tên mặt hàng",
        cell: ({ row }) => {
          const item = row.original;
          const detailHref = item.id
            ? `/seller/${encodeURIComponent(merchantId)}/catalog/${encodeURIComponent(item.id)}`
            : createHref;
          return (
            <Link href={detailHref} style={{ fontWeight: 700, textDecoration: "none", color: "var(--covie-text)" }}>
              {item.name ?? "Nội dung catalog"}
            </Link>
          );
        },
      },
      {
        id: "id",
        header: "Mã",
        cell: ({ row }) => (row.original.id ? <DisplayId id={row.original.id} /> : "—"),
      },
      {
        id: "kind",
        header: "Loại",
        cell: ({ row }) => listingTypeLabel(row.original),
      },
      {
        id: "status",
        header: "Trạng thái",
        cell: ({ row }) => {
          const presentation = listingStatus(row.original.listingStatus);
          return <StatusChip label={presentation.label} tone={presentation.tone} />;
        },
      },
      {
        id: "actions",
        header: "Thao tác",
        cell: ({ row }) => {
          const item = row.original;
          if (!item.id) return null;
          const detailHref = `/seller/${encodeURIComponent(merchantId)}/catalog/${encodeURIComponent(item.id)}`;
          return (
            <Button
              href={detailHref}
              variant="ghost"
              size="sm"
              iconRight={<ArrowRight size={13} weight="bold" aria-hidden="true" />}
            >
              Chỉnh sửa
            </Button>
          );
        },
      },
    ],
    [merchantId, createHref]
  );

  return (
    <section className="seller-catalog-management" aria-label="Catalog của cửa hàng">
      {/* TOOLBAR */}
      <div className="seller-catalog-toolbar">
        <div className="seller-segmented" role="group" aria-label="Lọc loại nội dung">
          {(
            [
              ["PRODUCT", "Sản phẩm"],
              ["SERVICE", "Dịch vụ"],
              ["RESALE", "Thanh lý"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant={view === value ? "primary" : "ghost"}
              size="sm"
              aria-pressed={view === value}
              onClick={() => setView(value)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div role="group" aria-label="Chế độ hiển thị danh sách" style={{ display: "inline-flex", gap: "4px" }}>
            <Button
              type="button"
              variant={displayMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={displayMode === "grid"}
              aria-label="Hiển thị dạng thẻ"
              onClick={() => setDisplayMode("grid")}
            >
              <SquaresFour size={16} weight="duotone" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant={displayMode === "table" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={displayMode === "table"}
              aria-label="Hiển thị dạng bảng"
              onClick={() => setDisplayMode("table")}
            >
              <ListBullets size={16} weight="bold" aria-hidden="true" />
            </Button>
          </div>

          <Button
            href={createHref}
            variant="primary"
            size="md"
            className="seller-catalog-add"
            iconLeft={<PlusCircle size={18} weight="bold" aria-hidden="true" />}
          >
            Thêm nội dung
          </Button>
        </div>
      </div>

      {/* SEARCH & STATUS FILTER BAR (WHEN ITEMS EXIST) */}
      {filteredByType.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "16px" }}>
          <div style={{ flex: "1 1 260px", maxWidth: "420px" }}>
            <SearchInput
              placeholder="Tìm kiếm theo tên mặt hàng…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm mặt hàng"
              clearable
              onClear={() => setSearchQuery("")}
              size="md"
            />
          </div>

          <div role="group" aria-label="Lọc trạng thái hiển thị" style={{ display: "inline-flex", flexWrap: "wrap", gap: "6px" }}>
            {(
              [
                ["ALL", "Tất cả"],
                ["ACTIVE", "Đang hiển thị"],
                ["DRAFT", "Bản nháp"],
                ["PAUSED", "Tạm dừng"],
              ] as const
            ).map(([statusKey, label]) => (
              <Button
                key={statusKey}
                type="button"
                variant={statusFilter === statusKey ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={statusFilter === statusKey}
                onClick={() => setStatusFilter(statusKey)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {/* LIST / TABLE / EMPTY STATES */}
      {!filteredByType.length ? (
        <div className="seller-catalog-empty-wrapper">
          <div className="state-card" aria-live="polite">
            <div className="seller-empty-icon" aria-hidden="true">
              {view === "SERVICE" ? (
                <Wrench size={40} weight="duotone" />
              ) : view === "RESALE" ? (
                <Tag size={40} weight="duotone" />
              ) : (
                <Package size={40} weight="duotone" />
              )}
            </div>
            <h2>{`Chưa có ${view === "PRODUCT" ? "sản phẩm" : view === "SERVICE" ? "dịch vụ" : "nội dung thanh lý"}`}</h2>
            <p>Nội dung thuộc nhóm này sẽ xuất hiện tại đây sau khi được tạo.</p>
            <div className="state-card__action">
              <Button href={createHref} variant="primary" size="md">
                Thêm nội dung
              </Button>
            </div>
          </div>
        </div>
      ) : displayMode === "table" ? (
        <DataTable
          caption="Danh sách mặt hàng của cửa hàng"
          columns={tableColumns}
          data={filtered}
          getRowId={(row, i) => row.id ?? String(i)}
          enableColumnVisibility
          isFiltered={Boolean(searchQuery.trim() || statusFilter !== "ALL")}
          onResetFilters={() => {
            setSearchQuery("");
            setStatusFilter("ALL");
          }}
          totalCount={filtered.length}
        />
      ) : !filtered.length ? (
        <div className="seller-catalog-empty-search">
          <p>Không tìm thấy mặt hàng nào khớp với bộ lọc hiện tại.</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("ALL");
            }}
          >
            Đặt lại bộ lọc
          </Button>
        </div>
      ) : (
        <ul className="seller-catalog-list">
          {filtered.map((item) => {
            if (!item.id) return null;
            const presentation = listingStatus(item.listingStatus);
            const detailHref = `/seller/${encodeURIComponent(merchantId)}/catalog/${encodeURIComponent(item.id)}`;
            const iconTone =
              item.type === "SERVICE" ? "purple" : item.listingKind === "RESALE" ? "amber" : "emerald";

            return (
              <li className="seller-catalog-card" key={item.id}>
                <Link className="seller-catalog-card__head" href={detailHref}>
                  <div className={`seller-catalog-thumb seller-catalog-thumb--${iconTone}`} aria-hidden="true">
                    <ItemTypeIcon item={item} />
                  </div>
                  <div className="seller-catalog-card__main">
                    <strong className="seller-catalog-card__name">{item.name ?? "Nội dung catalog"}</strong>
                    <div className="seller-catalog-card__meta-tags">
                      <span className="seller-catalog-card__kind-tag">{listingTypeLabel(item)}</span>
                    </div>
                  </div>
                </Link>
                <div className="seller-catalog-card__footer">
                  <StatusChip label={presentation.label} tone={presentation.tone} />
                  <Button
                    href={detailHref}
                    variant="ghost"
                    size="sm"
                    className="seller-catalog-card__action-link"
                    iconRight={<ArrowRight size={13} weight="bold" aria-hidden="true" />}
                  >
                    Chỉnh sửa
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
