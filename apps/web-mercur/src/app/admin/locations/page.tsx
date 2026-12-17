'use client';

import { AdminZonesManager } from '@/components/admin-core/zones-manager';

/** Preserves legacy /admin/locations route alias seamlessly on OrbynAdmin Core */
export default function AdminLocationsPage() {
  return <AdminZonesManager />;
}
