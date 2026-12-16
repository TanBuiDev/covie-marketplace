"use client";

import { useState, type ReactNode } from "react";
import { User } from "@phosphor-icons/react";
import styles from "./avatar.module.css";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";
export type AvatarShape = "circle" | "rounded";
export type AvatarStatus = "online" | "offline" | "busy" | "away";

export interface AvatarProps {
  src?: string | null;
  alt?: string;
  name?: string;
  size?: AvatarSize;
  shape?: AvatarShape;
  status?: AvatarStatus;
  fallbackIcon?: ReactNode;
  className?: string;
  id?: string;
}

const colorPalette = [
  "#047857", // CoVie Emerald
  "#0284c7", // Sky
  "#7c3aed", // Violet
  "#db2777", // Pink
  "#ea580c", // Orange
  "#0891b2", // Cyan
  "#4f46e5", // Indigo
];

function getBackgroundColor(str?: string): string {
  if (!str) return colorPalette[0] ?? "#047857";
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colorPalette.length;
  return colorPalette[index] ?? "#047857";
}

export function getInitials(name?: string): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0] ?? "";
  if (parts.length === 1) {
    return first.substring(0, 2).toUpperCase();
  }
  const last = parts[parts.length - 1] ?? "";
  return ((first[0] ?? "") + (last[0] ?? "")).toUpperCase();
}

export function Avatar({
  src,
  alt,
  name,
  size = "md",
  shape = "circle",
  status,
  fallbackIcon,
  className,
  id,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageError = Boolean(src && failedSrc === src);

  const sizeClass = {
    xs: styles.sizeXs,
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg,
    xl: styles.sizeXl,
  }[size];

  const shapeClass = shape === "circle" ? styles.shapeCircle : styles.shapeRounded;

  const statusClass = status
    ? {
        online: styles.statusOnline,
        busy: styles.statusBusy,
        away: styles.statusAway,
        offline: styles.statusOffline,
      }[status]
    : undefined;

  const initials = getInitials(name);
  const bgColor = getBackgroundColor(name || alt);
  const showImage = Boolean(src && !imageError);

  const iconSizeMap: Record<AvatarSize, number> = {
    xs: 14,
    sm: 18,
    md: 22,
    lg: 26,
    xl: 34,
  };

  return (
    <div
      id={id}
      className={`${styles.avatarContainer} ${sizeClass} ${shapeClass} ${
        className || ""
      }`}
      data-testid="avatar-container"
    >
      <div
        className={styles.avatar}
        style={{ backgroundColor: showImage ? "transparent" : bgColor }}
      >
        {showImage ? (
          <img
            src={src || undefined}
            alt={alt || name || "Avatar"}
            className={styles.image}
            onError={() => setFailedSrc(src ?? null)}
          />
        ) : initials ? (
          <span className={styles.initials}>{initials}</span>
        ) : fallbackIcon ? (
          <span className={styles.fallbackIcon}>{fallbackIcon}</span>
        ) : (
          <span className={styles.fallbackIcon}>
            <User size={iconSizeMap[size]} weight="bold" />
          </span>
        )}
      </div>

      {status && (
        <span
          className={`${styles.statusBadge} ${statusClass}`}
          aria-label={`Trạng thái: ${status}`}
          data-testid={`avatar-status-${status}`}
        />
      )}
    </div>
  );
}
