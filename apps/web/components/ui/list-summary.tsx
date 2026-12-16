"use client";

import { Tooltip } from "@/components/ui/tooltip";

export interface ListSummaryProps {
  list: string[];
  n?: number;
  emptyLabel?: string;
  className?: string;
}

/**
 * Ported from 01-mercur@fd2167a
 * (packages/dashboard-shared/src/components/common/list-summary/list-summary.tsx).
 * Renders up to `n` items inline with an accessible tooltip showing the remaining entries.
 */
export function ListSummary({ list, n = 2, emptyLabel = "—", className }: ListSummaryProps) {
  if (!list.length) {
    return (
      <span className={className} style={{ color: "var(--covie-muted)" }}>
        {emptyLabel}
      </span>
    );
  }

  const visible = list.slice(0, n);
  const hidden = list.slice(n);

  return (
    <span
      className={className}
      style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}
    >
      <span>{visible.join(", ")}</span>
      {hidden.length > 0 ? (
        <Tooltip
          content={
            <ul style={{ margin: 0, paddingLeft: "16px", textAlign: "left" }}>
              {hidden.map((item, idx) => (
                <li key={`${item}-${idx}`}>{item}</li>
              ))}
            </ul>
          }
        >
          <span
            tabIndex={0}
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: "1px 7px",
              borderRadius: "9999px",
              fontSize: "12px",
              fontWeight: 600,
              background: "var(--covie-subtle)",
              color: "var(--covie-text-secondary)",
              cursor: "default",
            }}
          >
            +{hidden.length}
          </span>
        </Tooltip>
      ) : null}
    </span>
  );
}
