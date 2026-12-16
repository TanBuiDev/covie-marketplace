import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";

export type AdminNeedSummary = {
  id: string;
  buyerUserId: string;
  buyerDisplayName: string;
  needType: "PRODUCT" | "SERVICE";
  categoryId: string;
  categoryName: string;
  title: string;
  requestedQuantity?: number | null;
  locationAreaId?: string | null;
  locationAreaName: string;
  searchRadiusMeters: number;
  requestStatus: "ACTIVE" | "FULFILLED" | "EXPIRED" | "CANCELLED";
  moderationStatus: string;
  expiresAt: string;
  fulfilledOrderId?: string | null;
  responseCount: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminNeedResponseItem = {
  id: string;
  merchantProfileId: string;
  merchantName: string;
  merchantLocationId: string;
  merchantLocationName: string;
  responseStatus: "ACTIVE" | "WITHDRAWN";
  note?: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  withdrawnAt?: string | null;
};

export type AdminNeedDetail = {
  id: string;
  buyerUserId: string;
  buyerDisplayName: string;
  needType: "PRODUCT" | "SERVICE";
  categoryId: string;
  categoryName: string;
  title: string;
  queryText: string;
  description?: string | null;
  requestedQuantity?: number | null;
  locationAreaId?: string | null;
  locationAreaName: string;
  searchRadiusMeters: number;
  requestStatus: "ACTIVE" | "FULFILLED" | "EXPIRED" | "CANCELLED";
  moderationStatus: string;
  expiresAt: string;
  fulfilledOrderId?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  responses: AdminNeedResponseItem[];
};

export type AdminNeedPage = {
  items: AdminNeedSummary[];
  total: number;
  page: number;
  size: number;
};

export type AdminNeedFilters = {
  status?: string;
  needType?: string;
  categoryId?: string;
  q?: string;
  sort?: string;
};

export async function fetchAdminNeeds(filters: AdminNeedFilters, page: number = 0, size: number = 20): Promise<AdminNeedPage> {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  if (filters.status) params.set("status", filters.status);
  if (filters.needType) params.set("needType", filters.needType);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.sort) params.set("sort", filters.sort);

  const response = await requestBrowserApi("GET", `/api/v1/admin/need-requests?${params.toString()}`);
  if (!response.ok) throw await readApiError(response);
  const raw = (await response.json()) as Record<string, unknown>;
  return {
    items: (raw.items ?? raw.content ?? []) as AdminNeedSummary[],
    total: Number(raw.total ?? raw.totalElements ?? 0),
    page: Number(raw.page ?? raw.number ?? 0),
    size: Number(raw.size ?? 20),
  };
}

export async function fetchAdminNeedDetail(id: string): Promise<AdminNeedDetail> {
  const response = await requestBrowserApi("GET", `/api/v1/admin/need-requests/${encodeURIComponent(id)}`);
  if (!response.ok) throw await readApiError(response);
  return response.json() as Promise<AdminNeedDetail>;
}
