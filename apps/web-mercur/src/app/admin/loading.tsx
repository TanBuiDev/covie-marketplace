export default function AdminRouteLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6" data-testid="admin-route-loading">
      <span className="sr-only">Đang mở mục quản trị…</span>
      <div aria-hidden className="h-7 w-48 rounded-md bg-muted motion-safe:animate-pulse" />
      <div aria-hidden className="h-28 rounded-lg border bg-muted/40 motion-safe:animate-pulse" />
    </div>
  );
}
