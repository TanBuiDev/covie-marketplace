"use client";

import {
  forwardRef,
  useMemo,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from "react";
import {
  CaretDown,
  CaretUp,
  CaretUpDown,
  CaretLeft,
  CaretRight,
  Database,
} from "@phosphor-icons/react";
import styles from "./table.module.css";

/* ==========================================================================
   1. Table Primitives
   ========================================================================== */

export interface TableContainerProps extends HTMLAttributes<HTMLDivElement> {
  bordered?: boolean;
  shadow?: boolean;
  className?: string;
  children: ReactNode;
}

export const TableContainer = forwardRef<HTMLDivElement, TableContainerProps>(
  function TableContainer(
    { bordered = true, shadow = false, className = "", children, ...props },
    ref
  ) {
    return (
      <div
        ref={ref}
        className={`${styles.container} ${bordered ? styles.bordered : ""} ${
          shadow ? styles.shadow : ""
        } ${className}`.trim()}
        {...props}
      >
        {children}
      </div>
    );
  }
);

export type TableDensity = "dense" | "normal" | "spacious";

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  density?: TableDensity;
  hoverable?: boolean;
  striped?: boolean;
  className?: string;
  children: ReactNode;
}

export const Table = forwardRef<HTMLTableElement, TableProps>(function Table(
  {
    density = "normal",
    hoverable = true,
    striped = false,
    className = "",
    children,
    ...props
  },
  ref
) {
  const densityClass =
    density === "dense"
      ? styles.dense
      : density === "spacious"
      ? styles.spacious
      : styles.normal;

  return (
    <table
      ref={ref}
      className={`${styles.table} ${densityClass} ${
        hoverable ? styles.hoverableTable : ""
      } ${className}`.trim()}
      {...props}
    >
      {children}
    </table>
  );
});

export interface TableHeaderProps
  extends HTMLAttributes<HTMLTableSectionElement> {
  sticky?: boolean;
  className?: string;
  children: ReactNode;
}

export const TableHeader = forwardRef<
  HTMLTableSectionElement,
  TableHeaderProps
>(function TableHeader(
  { sticky = false, className = "", children, ...props },
  ref
) {
  return (
    <thead
      ref={ref}
      className={`${styles.header} ${sticky ? styles.stickyHeader : ""} ${className}`.trim()}
      {...props}
    >
      {children}
    </thead>
  );
});

export interface TableBodyProps extends HTMLAttributes<HTMLTableSectionElement> {
  className?: string;
  children: ReactNode;
}

export const TableBody = forwardRef<HTMLTableSectionElement, TableBodyProps>(
  function TableBody({ className = "", children, ...props }, ref) {
    return (
      <tbody ref={ref} className={`${styles.body} ${className}`.trim()} {...props}>
        {children}
      </tbody>
    );
  }
);

export interface TableFooterProps
  extends HTMLAttributes<HTMLTableSectionElement> {
  className?: string;
  children: ReactNode;
}

export const TableFooter = forwardRef<
  HTMLTableSectionElement,
  TableFooterProps
>(function TableFooter({ className = "", children, ...props }, ref) {
  return (
    <tfoot ref={ref} className={className} {...props}>
      {children}
    </tfoot>
  );
});

export interface TableRowProps extends HTMLAttributes<HTMLTableRowElement> {
  selected?: boolean;
  interactive?: boolean;
  hoverable?: boolean;
  striped?: boolean;
  className?: string;
  children: ReactNode;
}

export const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(
  function TableRow(
    {
      selected = false,
      interactive = false,
      hoverable = true,
      striped = false,
      className = "",
      children,
      ...props
    },
    ref
  ) {
    return (
      <tr
        ref={ref}
        className={`${styles.row} ${hoverable ? styles.hoverable : ""} ${
          striped ? styles.striped : ""
        } ${selected ? styles.selected : ""} ${
          interactive ? styles.interactive : ""
        } ${className}`.trim()}
        {...props}
      >
        {children}
      </tr>
    );
  }
);

export interface TableHeadProps
  extends ThHTMLAttributes<HTMLTableCellElement> {
  align?: "left" | "center" | "right";
  sortable?: boolean;
  sorted?: "asc" | "desc" | false;
  onSort?: () => void;
  className?: string;
  children?: ReactNode;
}

export const TableHead = forwardRef<HTMLTableCellElement, TableHeadProps>(
  function TableHead(
    {
      align = "left",
      sortable = false,
      sorted = false,
      onSort,
      className = "",
      children,
      ...props
    },
    ref
  ) {
    const alignClass =
      align === "center"
        ? styles.alignCenter
        : align === "right"
        ? styles.alignRight
        : styles.alignLeft;

    if (sortable) {
      return (
        <th
          ref={ref}
          className={`${styles.head} ${styles.headSortable} ${alignClass} ${className}`.trim()}
          onClick={onSort}
          aria-sort={
            sorted === "asc"
              ? "ascending"
              : sorted === "desc"
              ? "descending"
              : undefined
          }
          {...props}
        >
          <button
            type="button"
            className={styles.sortButton}
            onClick={e => {
              e.stopPropagation();
              onSort?.();
            }}
          >
            <span>{children}</span>
            <span
              className={`${styles.sortIcon} ${
                sorted ? styles.sortIconActive : ""
              }`}
              aria-hidden="true"
            >
              {sorted === "asc" ? (
                <CaretUp size={14} weight="bold" />
              ) : sorted === "desc" ? (
                <CaretDown size={14} weight="bold" />
              ) : (
                <CaretUpDown size={14} />
              )}
            </span>
          </button>
        </th>
      );
    }

    return (
      <th
        ref={ref}
        className={`${styles.head} ${alignClass} ${className}`.trim()}
        {...props}
      >
        {children}
      </th>
    );
  }
);

export interface TableCellProps
  extends TdHTMLAttributes<HTMLTableCellElement> {
  align?: "left" | "center" | "right";
  noWrap?: boolean;
  className?: string;
  children?: ReactNode;
}

export const TableCell = forwardRef<HTMLTableCellElement, TableCellProps>(
  function TableCell(
    {
      align = "left",
      noWrap = false,
      className = "",
      children,
      ...props
    },
    ref
  ) {
    const alignClass =
      align === "center"
        ? styles.alignCenter
        : align === "right"
        ? styles.alignRight
        : styles.alignLeft;

    return (
      <td
        ref={ref}
        className={`${styles.cell} ${alignClass} ${
          noWrap ? styles.noWrap : ""
        } ${className}`.trim()}
        {...props}
      >
        {children}
      </td>
    );
  }
);

export interface TableEmptyProps extends HTMLAttributes<HTMLTableRowElement> {
  colSpan: number;
  title?: string;
  description?: string;
  message?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function TableEmpty({
  colSpan,
  title,
  description,
  message,
  icon = <Database size={24} weight="duotone" />,
  action,
  className = "",
  ...props
}: TableEmptyProps) {
  const displayTitle = title ?? message ?? "Không có dữ liệu";
  const displayDesc =
    description ??
    (message ? undefined : "Chưa có bản ghi nào phù hợp với bộ lọc hiện tại.");

  return (
    <tr className={`${styles.row} ${className}`.trim()} {...props}>
      <td colSpan={colSpan} className={styles.emptyCell}>
        <div className={styles.emptyContent}>
          {icon && <div className={styles.emptyIcon}>{icon}</div>}
          {displayTitle && <h4 className={styles.emptyTitle}>{displayTitle}</h4>}
          {displayDesc && (
            <p className={styles.emptyDescription}>{displayDesc}</p>
          )}
          {action && <div className={styles.emptyAction}>{action}</div>}
        </div>
      </td>
    </tr>
  );
}

export interface TableLoadingProps extends HTMLAttributes<HTMLTableRowElement> {
  colSpan: number;
  rows?: number;
  count?: number;
  className?: string;
}

export function TableLoading({
  colSpan,
  rows,
  count,
  className = "",
  ...props
}: TableLoadingProps) {
  const rowCount = count ?? rows ?? 4;
  return (
    <>
      {Array.from({ length: rowCount }).map((_, index) => (
        <tr
          key={index}
          className={`${styles.skeletonRow} ${className}`.trim()}
          {...props}
        >
          <td colSpan={colSpan} className={styles.skeletonCell}>
            <div
              className={styles.skeletonBar}
              style={{
                width: `${Math.max(40, 95 - index * 12)}%`,
              }}
            />
          </td>
        </tr>
      ))}
    </>
  );
}

export interface TablePaginationProps {
  page: number; // 0-based index
  pageSize: number;
  total: number;
  onPageChange: (newPage: number) => void;
  onPageSizeChange?: (newSize: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

export function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  className = "",
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startItem = total === 0 ? 0 : page * pageSize + 1;
  const endItem = Math.min((page + 1) * pageSize, total);

  return (
    <div className={`${styles.pagination} ${className}`.trim()}>
      <div className={styles.paginationInfo}>
        Hiển thị <strong>{startItem} - {endItem}</strong> trong{" "}
        <strong>{total.toLocaleString("vi-VN")}</strong> bản ghi
      </div>

      <div className={styles.paginationControls}>
        {onPageSizeChange && pageSizeOptions.length > 0 && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", marginRight: "8px" }}>
            <span>Số dòng:</span>
            <select
              className={styles.pageSizeSelect}
              value={pageSize}
              onChange={e => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          className={styles.paginationBtn}
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
        >
          <CaretLeft size={14} weight="bold" />
        </button>

        <span style={{ padding: "0 8px", fontSize: "12.5px" }}>
          Trang <strong>{page + 1}</strong> / {totalPages}
        </span>

        <button
          type="button"
          className={styles.paginationBtn}
          disabled={page >= totalPages - 1}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang sau"
        >
          <CaretRight size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. High-Level <DataTable<T>> Component
   ========================================================================== */

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  accessor?: (item: T, index: number) => ReactNode;
  align?: "left" | "center" | "right";
  width?: string | number;
  sortable?: boolean;
  noWrap?: boolean;
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  keyExtractor?: (item: T, index: number) => string;
  loading?: boolean;
  loadingRows?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: ReactNode;
  emptyAction?: ReactNode;
  hoverable?: boolean;
  striped?: boolean;
  density?: TableDensity;
  bordered?: boolean;
  shadow?: boolean;
  stickyHeader?: boolean;
  className?: string;
  containerClassName?: string;
  onRowClick?: (item: T, index: number) => void;
  // Sorting
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  onSortChange?: (sortBy: string, sortOrder: "asc" | "desc") => void;
  // Pagination
  pagination?: {
    page: number; // 0-based
    pageSize: number;
    total: number;
    onPageChange: (newPage: number) => void;
    onPageSizeChange?: (newSize: number) => void;
    pageSizeOptions?: number[];
  };
}

export function DataTable<T extends Record<string, unknown> | object>({
  columns,
  data,
  keyExtractor,
  loading = false,
  loadingRows = 4,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  emptyAction,
  hoverable = true,
  striped = false,
  density = "normal",
  bordered = true,
  shadow = false,
  stickyHeader = false,
  className = "",
  containerClassName = "",
  onRowClick,
  sortBy: controlledSortBy,
  sortOrder: controlledSortOrder,
  onSortChange,
  pagination,
}: DataTableProps<T>) {
  // Local sorting if not controlled
  const [internalSortBy, setInternalSortBy] = useState<string | undefined>(
    controlledSortBy
  );
  const [internalSortOrder, setInternalSortOrder] = useState<"asc" | "desc">(
    controlledSortOrder ?? "asc"
  );

  const activeSortBy = controlledSortBy ?? internalSortBy;
  const activeSortOrder = controlledSortOrder ?? internalSortOrder;

  const handleSort = (columnKey: string) => {
    let nextOrder: "asc" | "desc" = "asc";
    if (activeSortBy === columnKey) {
      nextOrder = activeSortOrder === "asc" ? "desc" : "asc";
    }

    if (onSortChange) {
      onSortChange(columnKey, nextOrder);
    } else {
      setInternalSortBy(columnKey);
      setInternalSortOrder(nextOrder);
    }
  };

  // Sorted data if client-side sort
  const displayData = useMemo(() => {
    if (!activeSortBy || onSortChange) return data;
    return [...data].sort((a, b) => {
      const aVal = (a as Record<string, unknown>)[activeSortBy];
      const bVal = (b as Record<string, unknown>)[activeSortBy];

      if (aVal === bVal) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      const compare = String(aVal).localeCompare(String(bVal), "vi", {
        numeric: true,
      });
      return activeSortOrder === "asc" ? compare : -compare;
    });
  }, [data, activeSortBy, activeSortOrder, onSortChange]);

  return (
    <TableContainer
      bordered={bordered}
      shadow={shadow}
      className={containerClassName}
    >
      <Table
        density={density}
        hoverable={hoverable}
        striped={striped}
        className={className}
      >
        <TableHeader sticky={stickyHeader}>
          <TableRow hoverable={false}>
            {columns.map(col => {
              const isSorted = activeSortBy === col.key ? activeSortOrder : false;
              return (
                <TableHead
                  key={col.key}
                  align={col.align}
                  sortable={col.sortable}
                  sorted={isSorted}
                  onSort={() => handleSort(col.key)}
                  style={col.width ? { width: col.width } : undefined}
                  className={col.className}
                >
                  {col.header}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>

        <TableBody>
          {loading ? (
            <TableLoading colSpan={columns.length} rows={loadingRows} />
          ) : displayData.length === 0 ? (
            <TableEmpty
              colSpan={columns.length}
              title={emptyTitle}
              description={emptyDescription}
              icon={emptyIcon}
              action={emptyAction}
            />
          ) : (
            displayData.map((item, rowIndex) => {
              const key = keyExtractor
                ? keyExtractor(item, rowIndex)
                : (item as { id?: string }).id ?? String(rowIndex);

              return (
                <TableRow
                  key={key}
                  interactive={Boolean(onRowClick)}
                  onClick={() => onRowClick?.(item, rowIndex)}
                >
                  {columns.map(col => {
                    const content = col.accessor
                      ? col.accessor(item, rowIndex)
                      : (item as Record<string, unknown>)[col.key] != null
                      ? String((item as Record<string, unknown>)[col.key])
                      : "—";

                    return (
                      <TableCell
                        key={col.key}
                        align={col.align}
                        noWrap={col.noWrap}
                        className={col.className}
                      >
                        {content}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      {pagination && (
        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          total={pagination.total}
          onPageChange={pagination.onPageChange}
          onPageSizeChange={pagination.onPageSizeChange}
          pageSizeOptions={pagination.pageSizeOptions}
        />
      )}
    </TableContainer>
  );
}
