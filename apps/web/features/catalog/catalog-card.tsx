import Link from "next/link";
import Image from "next/image";
import type { components } from "@covie/api-client";
import { locationToSearchParams, type DiscoveryLocation } from "@/features/location/location-context";

type CatalogItem = components["schemas"]["CatalogItemSummaryResponse"];

function price(item: CatalogItem) {
  if (!item.priceFrom?.amount) return "Giá liên hệ";
  return `${new Intl.NumberFormat("vi-VN").format(item.priceFrom.amount)} ${item.priceFrom.currency ?? "VND"}`;
}

export function CatalogCard({ item, location }: { item: CatalogItem; location?: DiscoveryLocation }) {
  const query = locationToSearchParams(location).toString();
  const href = `/items/${item.id}${query ? `?${query}` : ""}`;
  return (
    <article
      style={{
        borderRadius: "16px",
        border: "1px solid var(--covie-border)",
        backgroundColor: "var(--covie-surface)",
        overflow: "hidden",
        boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        transition: "transform 0.2s ease, box-shadow 0.2s ease",
      }}
    >
      {item.primaryMedia?.url ? (
        <div style={{ position: "relative", width: "100%", aspectRatio: "4/3", overflow: "hidden", backgroundColor: "var(--covie-subtle)" }}>
          <Image src={item.primaryMedia.url} alt={item.name ?? "Hình ảnh sản phẩm"} fill sizes="240px" style={{ objectFit: "cover" }} unoptimized />
        </div>
      ) : (
        <div style={{ width: "100%", aspectRatio: "4/3", backgroundColor: "var(--covie-surface-muted)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--covie-muted)", fontSize: "12px" }}>
          Chưa có ảnh
        </div>
      )}
      <div style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "6px", flex: 1 }}>
        <h2 style={{ margin: 0, fontSize: "14px", fontWeight: 700, lineHeight: 1.4 }}>
          <Link href={href} style={{ color: "inherit", textDecoration: "none" }}>{item.name ?? "Sản phẩm"}</Link>
        </h2>
        <strong style={{ color: "var(--covie-accent)", fontSize: "15px" }}>{price(item)}</strong>
        <p style={{ margin: 0, fontSize: "12px", color: "var(--covie-muted)" }}>{item.merchant?.name ?? "Người bán"}</p>
        {item.resolvedLocation?.name && (
          <p style={{ margin: 0, fontSize: "11.5px", color: "var(--covie-muted)" }}>
            {item.resolvedLocation.name}
            {item.resolvedLocation.distanceMeters != null ? ` · ${Math.round(item.resolvedLocation.distanceMeters)} m` : ""}
          </p>
        )}
      </div>
    </article>
  );
}
