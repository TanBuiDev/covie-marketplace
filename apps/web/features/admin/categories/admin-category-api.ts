import { requestBrowserApi } from "@/lib/api/api-client";
import { readApiError } from "@/lib/api/api-error";

export type CategoryCatalogType = "PRODUCT" | "SERVICE" | "BOTH";
export type CategoryStatus = "ACTIVE" | "INACTIVE" | "DELETED";
export type CategoryAttributeType = "TEXT" | "NUMBER" | "BOOLEAN" | "SINGLE_SELECT" | "MULTI_SELECT";

export interface CategoryAttributeOption {
  id: string;
  value: string;
  sortOrder: number;
}

export interface CategoryAttributeDefinition {
  id: string;
  name: string;
  attributeKey: string;
  dataType: CategoryAttributeType;
  required: boolean;
  filterable: boolean;
  sortOrder: number;
  options: CategoryAttributeOption[];
}

export interface AdminCategorySummary {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  catalogType: CategoryCatalogType;
  status: CategoryStatus;
  sortOrder: number;
  attributeCount: number;
}

export interface AdminCategoryDetail {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  catalogType: CategoryCatalogType;
  status: CategoryStatus;
  sortOrder: number;
  attributes: CategoryAttributeDefinition[];
  children: AdminCategorySummary[];
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await requestBrowserApi(method, path, body);
  if (!response.ok) {
    throw await readApiError(response);
  }
  if (response.status === 204) {
    return undefined as unknown as T;
  }
  return response.json() as Promise<T>;
}

export async function fetchAdminCategories(): Promise<AdminCategorySummary[]> {
  return request<AdminCategorySummary[]>("GET", "/api/v1/admin/categories");
}

export async function fetchAdminCategoryDetail(id: string): Promise<AdminCategoryDetail> {
  return request<AdminCategoryDetail>("GET", `/api/v1/admin/categories/${encodeURIComponent(id)}`);
}

export async function createAdminCategory(data: {
  name: string;
  slug?: string;
  catalogType?: CategoryCatalogType;
  parentId?: string | null;
  sortOrder?: number;
}): Promise<AdminCategorySummary> {
  return request<AdminCategorySummary>("POST", "/api/v1/admin/categories", data);
}

export async function updateAdminCategory(
  id: string,
  data: {
    name: string;
    slug?: string;
    catalogType?: CategoryCatalogType;
    parentId?: string | null;
    status?: CategoryStatus;
    sortOrder?: number;
  }
): Promise<AdminCategorySummary> {
  return request<AdminCategorySummary>("PUT", `/api/v1/admin/categories/${encodeURIComponent(id)}`, data);
}

export async function deleteAdminCategory(id: string): Promise<void> {
  return request<void>("DELETE", `/api/v1/admin/categories/${encodeURIComponent(id)}`);
}

export async function createCategoryAttribute(
  categoryId: string,
  data: {
    name: string;
    attributeKey?: string;
    dataType: CategoryAttributeType;
    isRequired: boolean;
    isFilterable: boolean;
    sortOrder?: number;
    options?: string[];
  }
): Promise<CategoryAttributeDefinition> {
  return request<CategoryAttributeDefinition>(
    "POST",
    `/api/v1/admin/categories/${encodeURIComponent(categoryId)}/attributes`,
    data
  );
}

export async function updateCategoryAttribute(
  attributeId: string,
  data: {
    name: string;
    attributeKey?: string;
    dataType: CategoryAttributeType;
    isRequired: boolean;
    isFilterable: boolean;
    sortOrder?: number;
  }
): Promise<CategoryAttributeDefinition> {
  return request<CategoryAttributeDefinition>(
    "PUT",
    `/api/v1/admin/categories/attributes/${encodeURIComponent(attributeId)}`,
    data
  );
}

export async function deleteCategoryAttribute(attributeId: string): Promise<void> {
  return request<void>("DELETE", `/api/v1/admin/categories/attributes/${encodeURIComponent(attributeId)}`);
}

export async function addAttributeOption(
  attributeId: string,
  optionValue: string,
  sortOrder = 0
): Promise<CategoryAttributeOption> {
  return request<CategoryAttributeOption>(
    "POST",
    `/api/v1/admin/categories/attributes/${encodeURIComponent(attributeId)}/options`,
    { optionValue, sortOrder }
  );
}

export async function deleteAttributeOption(optionId: string): Promise<void> {
  return request<void>("DELETE", `/api/v1/admin/categories/attributes/options/${encodeURIComponent(optionId)}`);
}
