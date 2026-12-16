"use client";

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
} from "@tanstack/react-table";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowClockwise,
  CaretLeft,
  CaretRight,
  Columns,
  MagnifyingGlass,
  WarningCircle,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import styles from "./data-table.module.css";

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  getRowId?: (row: TData, index: number) => string;
  caption?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchDebounceMs?: number;
  toolbarExtra?: ReactNode;
  enableColumnVisibility?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  isFiltered?: boolean;
  onResetFilters?: () => void;
  onRowClick?: (row: TData) => void;
  /** Server-side pagination info (never fabricated from page subset). */
  pageIndex?: number;
  pageCount?: number;
  totalCount?: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
  onPrevPage?: () => void;
  onNextPage?: () => void;
}

/**
 * Unified CoVie Design System 2.0 DataTable (TanStack Table v8, manual server mode).
 * Provenance:
 * - Server-mode & debounce conventions: 05-kiranism@80255d8 (use-data-table.ts)
 * - Toolbar & column visibility UX: 04-orbynadmin@6c2796f (data-table.tsx)
 * - Operational state separation (loading / empty / filtered-empty / error): 01-mercur@fd2167a
 */
export function DataTable<TData>({
  columns,
  data,
  getRowId,
  caption = "Bảng dữ liệu",
  searchValue,
  onSearchChange,
  searchPlaceholder = "Tìm kiếm...",
  searchDebounceMs = 300,
  toolbarExtra,
  enableColumnVisibility = false,
  isLoading = false,
  isError = false,
  errorMessage = "Không thể tải dữ liệu. Vui lòng thử lại.",
  onRetry,
  emptyTitle = "Chưa có dữ liệu",
  emptyDescription = "Hiện chưa có bản ghi nào trong mục này.",
  emptyAction,
  isFiltered = false,
  onResetFilters,
  onRowClick,
  pageIndex,
  pageCount,
  totalCount,
  hasNextPage,
  hasPrevPage,
  onPrevPage,
  onNextPage,
}: DataTableProps<TData>) {
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [draftSearch, setDraftSearch] = useState(searchValue ?? "");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftSearch(searchValue ?? "");
  }, [searchValue]);

  useEffect(() => {
    if (!onSearchChange) return;
    if (draftSearch === (searchValue ?? "")) return;
    const handle = setTimeout(() => {
      onSearchChange(draftSearch);
    }, searchDebounceMs);
    return () => clearTimeout(handle);
  }, [draftSearch, searchValue, onSearchChange, searchDebounceMs]);

  useEffect(() => {
    if (!columnsOpen) return;
    const onDocClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setColumnsOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setColumnsOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [columnsOpen]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
  });

  const visibleColumnsCount = Math.max(1, table.getVisibleLeafColumns().length);
  const showToolbar = Boolean(onSearchChange || toolbarExtra || enableColumnVisibility);
  const showFooter = Boolean(
    totalCount !== undefined || hasNextPage !== undefined || hasPrevPage !== undefined
  );

  return (
    <div className={styles.wrapper}>
      {showToolbar ? (
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            {onSearchChange ? (
              <div className={styles.searchBox}>
                <SearchInput
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  clearable
                  onClear={() => {
                    setDraftSearch("");
                    onSearchChange("");
                  }}
                  size="sm"
                />
              </div>
            ) : null}
            {toolbarExtra}
          </div>

          {enableColumnVisibility ? (
            <div className={styles.toolbarRight} ref={menuRef}>
              <div className={styles.columnMenuWrap}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-expanded={columnsOpen}
                  onClick={() => setColumnsOpen((o) => !o)}
                  iconLeft={<Columns size={15} weight="bold" aria-hidden="true" />}
                >
                  Cột hiển thị
                </Button>
                {columnsOpen ? (
                  <div className={styles.columnMenu} role="menu" aria-label="Tùy chỉnh cột hiển thị">
                    {table
                      .getAllLeafColumns()
                      .filter((col) => col.getCanHide())
                      .map((col) => (
                        <label key={col.id} className={styles.columnOption}>
                          <input
                            type="checkbox"
                            checked={col.getIsVisible()}
                            onChange={col.getToggleVisibilityHandler()}
                          />
                          <span>
                            {typeof col.columnDef.header === "string" ? col.columnDef.header : col.id}
                          </span>
                        </label>
                      ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className={styles.tableContainer}
        role="region"
        aria-label={caption}
        tabIndex={0}
      >
        <table className={styles.table}>
          <caption className="sr-only">{caption}</caption>
          <thead className={styles.thead}>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th key={header.id} scope="col" className={styles.th}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, rowIdx) => (
                <tr key={`skeleton-${rowIdx}`} className={styles.tr}>
                  {Array.from({ length: visibleColumnsCount }).map((__, cellIdx) => (
                    <td key={`sk-${rowIdx}-${cellIdx}`} className={styles.td}>
                      <Skeleton variant="text" height={16} />
                    </td>
                  ))}
                </tr>
              ))
            ) : isError ? (
              <tr>
                <td colSpan={visibleColumnsCount} className={styles.stateCell}>
                  <div className={styles.stateStack} role="alert">
                    <WarningCircle size={28} weight="duotone" color="var(--covie-danger)" aria-hidden="true" />
                    <p className={styles.stateTitle}>Không thể tải bảng dữ liệu</p>
                    <p className={styles.stateDesc}>{errorMessage}</p>
                    {onRetry ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={onRetry}
                        iconLeft={<ArrowClockwise size={15} weight="bold" aria-hidden="true" />}
                      >
                        Thử lại
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumnsCount} className={styles.stateCell}>
                  <div className={styles.stateStack}>
                    <MagnifyingGlass size={26} weight="duotone" color="var(--covie-muted)" aria-hidden="true" />
                    <p className={styles.stateTitle}>
                      {isFiltered ? "Không tìm thấy kết quả phù hợp" : emptyTitle}
                    </p>
                    <p className={styles.stateDesc}>
                      {isFiltered
                        ? "Hãy điều chỉnh từ khóa hoặc xóa bộ lọc để xem toàn bộ danh sách."
                        : emptyDescription}
                    </p>
                    {isFiltered && onResetFilters ? (
                      <Button type="button" variant="secondary" size="sm" onClick={onResetFilters}>
                        Đặt lại bộ lọc
                      </Button>
                    ) : (
                      emptyAction ?? null
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={`${styles.tr} ${onRowClick ? styles.trClickable : ""}`}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className={styles.td}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showFooter ? (
        <div className={styles.footer}>
          <span className="tabular-nums">
            {totalCount !== undefined
              ? `Tổng cộng ${totalCount.toLocaleString("vi-VN")} bản ghi`
              : `Đang hiển thị ${data.length.toLocaleString("vi-VN")} bản ghi`}
            {pageIndex !== undefined && pageCount !== undefined && pageCount > 0
              ? ` · Trang ${pageIndex + 1} / ${pageCount}`
              : ""}
          </span>

          {onPrevPage || onNextPage ? (
            <div className={styles.paginationActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!hasPrevPage || isLoading}
                onClick={onPrevPage}
                iconLeft={<CaretLeft size={14} weight="bold" aria-hidden="true" />}
              >
                Trước
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!hasNextPage || isLoading}
                onClick={onNextPage}
                iconRight={<CaretRight size={14} weight="bold" aria-hidden="true" />}
              >
                Sau
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
