import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";

export type AdminShopSummary = {
  id: string;
  merchantProfileId: string;
  merchantName: string;
  name: string;
  addressText: string;
  locationAreaId?: string | null;
  locationAreaName: string;
  locationStatus: "ACTIVE" | "INACTIVE";
  pickupEnabled: boolean;
  sellerDeliveryEnabled: boolean;
  serviceEnabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminShopDetail = {
  id: string;
  merchantProfileId: string;
  merchantName: string;
  name: string;
  addressText: string;
  locationAreaId?: string | null;
  locationAreaName: string;
  locationStatus: "ACTIVE" | "INACTIVE";
  pinSource: string;
  timezone: string;
  pickupEnabled: boolean;
  sellerDeliveryEnabled: boolean;
  serviceEnabled: boolean;
  minimumDeliveryOrder?: number | null;
  currencyCode: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminShopPage = {
  items: AdminShopSummary[];
  total: number;
  page: number;
  size: number;
};

export type AdminShopFilters = {
  status?: string;
  merchantId?: string;
  locationAreaId?: string;
  q?: string;
  sort?: string;
};

export async function fetchAdminShops(filters: AdminShopFilters, page: number = 0, size: number = 20): Promise<AdminShopPage> {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  if (filters.status) params.set("status", filters.status);
  if (filters.merchantId) params.set("merchantId", filters.merchantId);
  if (filters.locationAreaId) params.set("locationAreaId", filters.locationAreaId);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.sort) params.set("sort", filters.sort);

  const response = await requestBrowserApi("GET", `/api/v1/admin/shops?${params.toString()}`);
  if (!response.ok) throw await readApiError(response);
  const raw = (await response.json()) as Record<string, unknown>;
  return {
    items: (raw.items ?? raw.content ?? []) as AdminShopSummary[],
    total: Number(raw.total ?? raw.totalElements ?? 0),
    page: Number(raw.page ?? raw.number ?? 0),
    size: Number(raw.size ?? 20),
  };
}

export async function fetchAdminShopDetail(id: string): Promise<AdminShopDetail> {
  const response = await requestBrowserApi("GET", `/api/v1/admin/shops/${encodeURIComponent(id)}`);
  if (!response.ok) throw await readApiError(response);
  return response.json() as Promise<AdminShopDetail>;
}
