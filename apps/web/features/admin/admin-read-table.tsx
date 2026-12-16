"use client";

import { useEffect, useState } from "react";
import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";
import { AdminTable } from "./admin-table";
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";

export function AdminReadTable({
  title,
  path,
  columns,
}: {
  title: string;
  path: string;
  columns: string[];
}) {
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    requestBrowserApi("GET", path)
      .then(async r => {
        if (!r.ok) throw await readApiError(r);
        return r.json();
      })
      .then(p => setItems(p.items ?? []))
      .catch(e => setError(e instanceof Error ? e.message : "Unable to load data"));
  }, [path]);

  return (
    <AdminTable title={title}>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <TableContainer className="admin-table-scroll">
          <Table className="admin-data-table">
            <TableHeader>
              <TableRow>
                {columns.map(column => (
                  <TableHead key={column}>{column}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, index) => (
                <TableRow key={String(item.id ?? index)}>
                  {columns.map(column => (
                    <TableCell key={column}>{String(item[column] ?? "")}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </AdminTable>
  );
}
