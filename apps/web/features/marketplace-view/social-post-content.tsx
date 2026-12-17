"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CaretLeft,
  CaretRight,
  ImageBroken,
  ImageSquare,
  PlayCircle,
  X,
} from "@phosphor-icons/react";
import type { components } from "@covie/api-client";
import styles from "./marketplace-view.module.css";
import { SocialVideo } from "./social-video";

type Media = components["schemas"]["SocialPreviewMedia"];

function Caption({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const long = text.length > 240 || text.split("\n").length > 4;
  return (
    <div className={styles.postCaption}>
      <p id={id} className={long && !expanded ? styles.captionClamped : undefined}>{text}</p>
      {long && (
        <button
          type="button"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Thu gọn nội dung" : "Xem thêm nội dung"}
        </button>
      )}
    </div>
  );
}

function Gallery({
  media,
  name,
  href,
  kind,
  layout = "slider",
}: {
  media: Media[];
  name: string;
  href?: string;
  kind?: string;
  layout?: "collage" | "slider";
}) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Set<number>>(() => new Set());
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swipedAt = useRef(0);

  const current = media[index];
  const video = current?.mimeType?.startsWith("video/") === true;
  const mixed = media.some((entry) => entry.mimeType?.startsWith("video/"));
  const label = mixed ? "Nội dung" : "Ảnh";
  const multiple = media.length > 1;

  const move = (direction: number) =>
    setIndex((value) => Math.max(0, Math.min(media.length - 1, value + direction)));

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      else if (e.key === "ArrowLeft") setLightboxIndex((i) => Math.max(0, i - 1));
      else if (e.key === "ArrowRight") setLightboxIndex((i) => Math.min(media.length - 1, i + 1));
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, media.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lightboxOpen]);

  // Single media fallback content
  const singleContent = (
    <>
      {video && current?.url ? (
        <SocialVideo key={current.id ?? current.url} url={current.url} name={name} />
      ) : current?.url && !failed.has(index) ? (
        <>
          <div
            className={styles.mediaBackdrop}
            style={{ backgroundImage: `url(${current.url})` }}
            aria-hidden="true"
          />
          <Image
            src={current.url}
            alt={`${name} — Ảnh ${index + 1}/${media.length}`}
            fill
            sizes="(min-width: 1024px) 480px, 100vw"
            unoptimized
            onError={() => setFailed((previous) => new Set(previous).add(index))}
          />
        </>
      ) : (
        <span className={styles.mediaFallback}>
          {current ? <ImageBroken size={32} aria-hidden="true" /> : <ImageSquare size={32} aria-hidden="true" />}
          <span>{current ? "Không tải được ảnh" : "Chưa có ảnh"}</span>
        </span>
      )}
      {kind && <span className={styles.kind}>{kind}</span>}
    </>
  );

  // Facebook Collage Grid rendering for multiple items
  const renderCollageContent = () => {
    const visibleCount = Math.min(media.length, 4);
    const gridClass =
      media.length === 2
        ? styles.collageGrid2
        : media.length === 3
        ? styles.collageGrid3
        : media.length === 4
        ? styles.collageGrid4
        : styles.collageGrid5;
    const remainingCount = media.length - 3;

    return (
      <div className={styles.collageContainer}>
        <div className={`${styles.collageGrid} ${gridClass}`}>
          {media.slice(0, visibleCount).map((entry, i) => {
            const isEntryVideo = entry.mimeType?.startsWith("video/") === true;
            const isLastWithOverlay = i === 3 && media.length >= 5;

            return (
              <div
                key={entry.id ?? entry.url ?? i}
                className={`${styles.collageCell} ${styles[`cell${i}`]}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (Date.now() - swipedAt.current < 500) {
                    return;
                  }
                  setLightboxIndex(i);
                  setLightboxOpen(true);
                }}
              >
                {isEntryVideo && entry.url ? (
                  <div style={{ position: "relative", width: "100%", height: "100%", background: "#0f172a" }}>
                    <video
                      src={entry.url}
                      preload="metadata"
                      muted
                      playsInline
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <span className={styles.videoThumbnailBadge} aria-label="Có video">
                      <PlayCircle size={20} weight="fill" />
                    </span>
                  </div>
                ) : entry.url && !failed.has(i) ? (
                  <Image
                    src={entry.url}
                    alt={`${name} — Ảnh ${i + 1}/${media.length}`}
                    fill
                    sizes="(min-width: 1024px) 360px, 50vw"
                    unoptimized
                    onError={() => setFailed((prev) => new Set(prev).add(i))}
                  />
                ) : (
                  <span className={styles.mediaFallback}>
                    <ImageBroken size={24} aria-hidden="true" />
                    <span>Không tải được ảnh</span>
                  </span>
                )}
                {isLastWithOverlay && (
                  <div className={styles.moreOverlay}>
                    <span>+{remainingCount}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {kind && <span className={styles.kind}>{kind}</span>}
      </div>
    );
  };

  const safeAriaName = name.replace(/[<>&"']/g, "");
  const isCollageActive = layout === "collage" && multiple && index === 0;

  return (
    <section
      className={styles.postGallery}
      role="region"
      aria-label={`${mixed ? "Ảnh và video" : "Ảnh"} ${safeAriaName}`}
      tabIndex={multiple ? 0 : undefined}
      onKeyDown={(event) => {
        if (!multiple || event.target !== event.currentTarget || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }}
      onTouchStart={(event) => {
        if (video && (event.target as HTMLElement).closest("video,button")) {
          start.current = null;
          return;
        }
        const touch = event.touches[0];
        start.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onTouchEnd={(event) => {
        const touch = event.changedTouches[0];
        const origin = start.current;
        start.current = null;
        if (!multiple || !touch || !origin) return;
        const horizontal = touch.clientX - origin.x;
        if (Math.abs(horizontal) < 40 || Math.abs(horizontal) < Math.abs(touch.clientY - origin.y) * 1.5) return;
        move(horizontal < 0 ? 1 : -1);
        swipedAt.current = Date.now();
      }}
    >
      <div className={styles.mediaWrapper}>
        {href && !video ? (
          <Link
            className={styles.media}
            href={href}
            aria-label={`Xem ${safeAriaName}`}
            onClick={(event) => {
              if (video || (event.target as HTMLElement).closest("video,button")) return;
              event.preventDefault();
              if (Date.now() - swipedAt.current < 500) return;
              setLightboxIndex(index);
              setLightboxOpen(true);
            }}
          >
            {isCollageActive ? renderCollageContent() : singleContent}
          </Link>
        ) : (
          <div
            className={styles.media}
            onClick={(event) => {
              if (video || (event.target as HTMLElement).closest("video,button")) return;
              if (Date.now() - swipedAt.current < 500) return;
              setLightboxIndex(index);
              setLightboxOpen(true);
            }}
          >
            {isCollageActive ? renderCollageContent() : singleContent}
          </div>
        )}

        {multiple && (
          <>
            <button
              type="button"
              className={`${styles.navOverlay} ${styles.navOverlayPrev}`}
              aria-label={`${label} trước`}
              disabled={index === 0}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                move(-1);
              }}
            >
              <CaretLeft size={18} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`${styles.navOverlay} ${styles.navOverlayNext}`}
              aria-label={`${label} tiếp theo`}
              disabled={index === media.length - 1}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                move(1);
              }}
            >
              <CaretRight size={18} weight="bold" aria-hidden="true" />
            </button>
            <div className={styles.mediaBadgeOverlay} aria-live="polite">
              {label} {index + 1}/{media.length}
            </div>
          </>
        )}
      </div>

      {/* Lightbox Modal Album Viewer */}
      {lightboxOpen && typeof document !== "undefined" && createPortal(
        <div
          className={styles.lightboxModal}
          role="dialog"
          aria-modal="true"
          aria-label={`Toàn cảnh ${name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
        >
          <div className={styles.lightboxHeader}>
            <div className={styles.lightboxTitleInfo}>
              <span className={styles.lightboxTitle}>{name}</span>
              <span className={styles.lightboxCount}>
                {label} {lightboxIndex + 1} / {media.length}
              </span>
            </div>
            <div className={styles.lightboxActions}>
              {href && (
                <Link
                  href={href}
                  className={styles.lightboxCta}
                  onClick={() => setLightboxOpen(false)}
                >
                  Xem & Đặt
                </Link>
              )}
              <button
                type="button"
                className={styles.lightboxClose}
                aria-label="Đóng xem ảnh"
                onClick={() => setLightboxOpen(false)}
              >
                <X size={20} weight="bold" />
              </button>
            </div>
          </div>
          <div
            className={styles.lightboxBody}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false);
            }}
          >
            {media.length > 1 && (
              <button
                type="button"
                className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
                aria-label={`Toàn cảnh: ${label.toLowerCase()} trước`}
                disabled={lightboxIndex === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((i) => Math.max(0, i - 1));
                }}
              >
                <CaretLeft size={24} weight="bold" />
              </button>
            )}
            <div className={styles.lightboxMedia} onClick={(e) => e.stopPropagation()}>
              {media[lightboxIndex]?.mimeType?.startsWith("video/") && media[lightboxIndex]?.url ? (
                <video
                  src={media[lightboxIndex]?.url}
                  controls
                  autoPlay
                  playsInline
                  style={{ maxWidth: "100%", maxHeight: "75vh" }}
                />
              ) : media[lightboxIndex]?.url ? (
                <Image
                  src={media[lightboxIndex]?.url ?? ""}
                  alt={`${name} — Ảnh ${lightboxIndex + 1}/${media.length}`}
                  fill
                  sizes="90vw"
                  unoptimized
                />
              ) : (
                <span className={styles.mediaFallback}>
                  <ImageBroken size={48} aria-hidden="true" />
                  <span>Không tải được ảnh</span>
                </span>
              )}
            </div>
            {media.length > 1 && (
              <button
                type="button"
                className={`${styles.lightboxNav} ${styles.lightboxNext}`}
                aria-label={`Toàn cảnh: ${label.toLowerCase()} tiếp theo`}
                disabled={lightboxIndex === media.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((i) => Math.min(media.length - 1, i + 1));
                }}
              >
                <CaretRight size={24} weight="bold" />
              </button>
            )}
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}

export function SocialPostContent({
  caption,
  media,
  name,
  href,
  kind,
  layout = "slider",
}: {
  caption?: string;
  media: Media[];
  name: string;
  href?: string;
  kind?: string;
  layout?: "collage" | "slider";
}) {
  const videoEnabled = process.env.NEXT_PUBLIC_COVIE_SOCIAL_V2_VIDEO_ENABLED === "true";
  const gallery = videoEnabled ? media : media.filter((entry) => !entry.mimeType?.startsWith("video/"));
  return (
    <>
      <Gallery
        key={JSON.stringify(gallery) + layout}
        media={gallery}
        name={name}
        href={href}
        kind={kind}
        layout={layout}
      />
      {caption && <Caption key={caption} text={caption} />}
    </>
  );
}
