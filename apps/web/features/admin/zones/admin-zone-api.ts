import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";

export type LocationAreaType = "COMMUNITY" | "ZONE" | "CLUSTER" | "BUILDING" | "WARD";
export type LocationAreaStatus = "ACTIVE" | "INACTIVE" | "DELETED";

export type AdminLocationArea = {
  id: string;
  name: string;
  slug: string;
  areaType: LocationAreaType;
  parentId: string | null;
  parentName: string | null;
  sortOrder: number;
  status: LocationAreaStatus;
  createdAt: string;
  updatedAt: string;
};

export type CreateLocationAreaInput = {
  name: string;
  slug: string;
  areaType: LocationAreaType;
  parentId?: string | null;
  sortOrder?: number;
};

export type UpdateLocationAreaInput = {
  name: string;
  slug: string;
  areaType: LocationAreaType;
  parentId?: string | null;
  sortOrder?: number;
};

export async function fetchAdminLocationAreas(parentId?: string | null): Promise<AdminLocationArea[]> {
  const query = parentId !== undefined && parentId !== null ? `?parentId=${encodeURIComponent(parentId)}` : "";
  const response = await requestBrowserApi("GET", `/api/v1/admin/location-areas${query}`);
  if (!response.ok) {
    throw await readApiError(response);
  }
  return response.json();
}

export async function createAdminLocationArea(payload: CreateLocationAreaInput): Promise<AdminLocationArea> {
  const response = await requestBrowserApi("POST", "/api/v1/admin/location-areas", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await readApiError(response);
  }
  return response.json();
}

export async function updateAdminLocationArea(
  id: string,
  payload: UpdateLocationAreaInput
): Promise<AdminLocationArea> {
  const response = await requestBrowserApi("PUT", `/api/v1/admin/location-areas/${encodeURIComponent(id)}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await readApiError(response);
  }
  return response.json();
}

export async function updateAdminLocationAreaStatus(
  id: string,
  status: LocationAreaStatus
): Promise<AdminLocationArea> {
  const response = await requestBrowserApi("PATCH", `/api/v1/admin/location-areas/${encodeURIComponent(id)}/status`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!response.ok) {
    throw await readApiError(response);
  }
  return response.json();
}
