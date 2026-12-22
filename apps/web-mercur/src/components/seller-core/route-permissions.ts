/**
 * Ported (L1) from Mercur packages/vendor/src/lib/permissions/route-permissions.ts
 * & can-reach-route.ts (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004).
 *
 * Permission values are authoritative from CoVie Spring Boot `MerchantCapability`
 * and `MerchantAccessPolicy.allows(MerchantRole, MerchantCapability)`.
 */

export type MerchantRoleCode = 'OWNER' | 'MANAGER' | 'STAFF';

export type MerchantCapabilityCode =
  | 'VIEW_MERCHANT'
  | 'EDIT_PROFILE'
  | 'MANAGE_MEMBERS'
  | 'GRANT_OWNER'
  | 'MANAGE_LOCATIONS'
  | 'MANAGE_HOURS_CONTACTS'
  | 'MANAGE_CATALOG_STRUCTURE'
  | 'PUBLISH_CATALOG'
  | 'MANAGE_LOCATION_OFFER'
  | 'UPLOAD_MERCHANT_MEDIA'
  | 'VIEW_ORDERS'
  | 'PROCESS_ORDERS'
  | 'VIEW_NEEDS'
  | 'RESPOND_TO_NEEDS';

const STAFF_CAPABILITIES = new Set<MerchantCapabilityCode>([
  'VIEW_MERCHANT',
  'MANAGE_LOCATION_OFFER',
  'UPLOAD_MERCHANT_MEDIA',
  'VIEW_ORDERS',
  'PROCESS_ORDERS',
  'VIEW_NEEDS',
  'RESPOND_TO_NEEDS',
]);

/** Mirrors backend `MerchantAccessPolicy.allows(role, capability)` exactly. */
export function merchantRoleAllows(
  role: string | undefined | null,
  capability: MerchantCapabilityCode
): boolean {
  const normalized = (role || '').toUpperCase();
  if (normalized === 'OWNER') return true;
  if (normalized === 'MANAGER') return capability !== 'GRANT_OWNER';
  if (normalized === 'STAFF') return STAFF_CAPABILITIES.has(capability);
  return false;
}

export function getMerchantCapabilities(role: string | undefined | null): Set<MerchantCapabilityCode> {
  const all: MerchantCapabilityCode[] = [
    'VIEW_MERCHANT',
    'EDIT_PROFILE',
    'MANAGE_MEMBERS',
    'GRANT_OWNER',
    'MANAGE_LOCATIONS',
    'MANAGE_HOURS_CONTACTS',
    'MANAGE_CATALOG_STRUCTURE',
    'PUBLISH_CATALOG',
    'MANAGE_LOCATION_OFFER',
    'UPLOAD_MERCHANT_MEDIA',
    'VIEW_ORDERS',
    'PROCESS_ORDERS',
    'VIEW_NEEDS',
    'RESPOND_TO_NEEDS',
  ];
  return new Set(all.filter((cap) => merchantRoleAllows(role, cap)));
}

/**
 * Route permission registry keyed by canonical `/seller/...` path prefix.
 * Paths absent from this map are accessible to any authenticated merchant member.
 */
export const SELLER_ROUTE_PERMISSIONS: Record<
  string,
  MerchantCapabilityCode | MerchantCapabilityCode[]
> = {
  '/seller': 'VIEW_MERCHANT',
  '/seller/calendar':'VIEW_ORDERS',
  '/seller/orders': 'VIEW_ORDERS',
  '/seller/support': 'VIEW_ORDERS',
  '/seller/messages': 'PROCESS_ORDERS',
  '/seller/needs': 'VIEW_NEEDS',
  '/seller/catalog': 'VIEW_MERCHANT',
  '/seller/catalog/new': 'MANAGE_CATALOG_STRUCTURE',
  '/seller/inventory': 'MANAGE_LOCATION_OFFER',
  '/seller/promotions': 'MANAGE_CATALOG_STRUCTURE',
  '/seller/ads': 'MANAGE_CATALOG_STRUCTURE',
  '/seller/locations': 'MANAGE_LOCATIONS',
  '/seller/billing': 'EDIT_PROFILE',
  '/seller/reputation': 'VIEW_MERCHANT',
  '/seller/notices': 'VIEW_MERCHANT',
  '/seller/settings': 'EDIT_PROFILE',
  '/seller/team': 'MANAGE_MEMBERS',
};

export function getSellerRoutePermission(
  pathname: string
): MerchantCapabilityCode | MerchantCapabilityCode[] | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/seller';
  if (SELLER_ROUTE_PERMISSIONS[clean]) {
    return SELLER_ROUTE_PERMISSIONS[clean];
  }
  // Match longest prefix for nested dynamic routes like `/seller/orders/[orderId]`
  const prefixes = Object.keys(SELLER_ROUTE_PERMISSIONS)
    .filter((p) => p !== '/seller' && clean.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length);
  return prefixes.length > 0 ? SELLER_ROUTE_PERMISSIONS[prefixes[0]] : 'VIEW_MERCHANT';
}

/** Mirrors Mercur `canReachRoute(permissions, path)` (all required capabilities must match). */
export function canReachSellerRoute(
  role: string | undefined | null,
  pathname: string
): boolean {
  const required = getSellerRoutePermission(pathname);
  if (!required) return true;
  if (Array.isArray(required)) {
    return required.every((cap) => merchantRoleAllows(role, cap));
  }
  return merchantRoleAllows(role, required);
}
