"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import styles from "./command-palette.module.css";

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  href?: string;
  keywords?: string[];
  icon?: ReactNode;
  onSelect?: () => void;
}

export interface CommandPaletteProps {
  items: CommandPaletteItem[];
  scopeLabel: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onNavigate?: (href: string) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/**
 * Unified Ctrl/Cmd+K Command Palette for Seller & Admin workspaces.
 * Ported conceptually from 05-kiranism@80255d8 (KBar/nav-rbac) without adding KBar dependency.
 * - Scoped strictly to caller-supplied authorized items (never exposes unauthorized routes).
 * - Ignores keyboard shortcuts while typing inside form inputs.
 */
export function CommandPalette({
  items,
  scopeLabel,
  open: controlledOpen,
  onOpenChange,
  onNavigate,
}: CommandPaletteProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  useEffect(() => {
    const handleGlobalKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (!isOpen && isEditableTarget(event.target)) return;
        event.preventDefault();
        setOpen(!isOpen);
      }
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  });

  useEffect(() => {
    if (!isOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => inputRef.current?.focus(), 10);
    return () => {
      clearTimeout(timer);
      prevFocus?.focus?.();
    };
  }, [isOpen]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi-VN");
    if (!normalized) return items;
    return items.filter((item) => {
      const hay = [item.label, item.group, ...(item.keywords ?? [])]
        .join(" ")
        .toLocaleLowerCase("vi-VN");
      return hay.includes(normalized);
    });
  }, [items, query]);

  const clampedActive = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const grouped = useMemo(() => {
    const map = new Map<string, CommandPaletteItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  function execute(item: CommandPaletteItem) {
    setOpen(false);
    setQuery("");
    if (item.onSelect) {
      item.onSelect();
    } else if (item.href) {
      if (onNavigate) {
        onNavigate(item.href);
      } else if (typeof window !== "undefined") {
        window.location.assign(item.href);
      }
    }
  }

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Điều hướng nhanh — ${scopeLabel}`}
        className={styles.dialog}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (filtered.length > 0) setActiveIndex((clampedActive + 1) % filtered.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (filtered.length > 0) {
              setActiveIndex((clampedActive - 1 + filtered.length) % filtered.length);
            }
          } else if (e.key === "Enter" && filtered[clampedActive]) {
            e.preventDefault();
            execute(filtered[clampedActive]);
          }
        }}
      >
        <div className={styles.inputRow}>
          <MagnifyingGlass size={18} weight="bold" color="var(--covie-muted)" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className={styles.input}
            placeholder={`Tìm nhanh trong ${scopeLabel}...`}
            aria-label={`Tìm nhanh trong ${scopeLabel}`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
          <span className={styles.kbd}>ESC</span>
        </div>

        <div className={styles.list} role="listbox" aria-label="Kết quả lệnh">
          {filtered.length === 0 ? (
            <div className={styles.empty}>Không tìm thấy chức năng phù hợp.</div>
          ) : (
            grouped.map(([groupName, groupItems]) => (
              <div key={groupName}>
                <div className={styles.groupTitle}>{groupName}</div>
                {groupItems.map((item) => {
                  const idx = filtered.indexOf(item);
                  const active = idx === clampedActive;
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      variant="ghost"
                      size="sm"
                      fullWidth
                      role="option"
                      aria-selected={active}
                      className={`${styles.item} ${active ? styles.itemActive : ""}`}
                      iconLeft={item.icon}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => execute(item)}
                    >
                      <span>{item.label}</span>
                      <span className={styles.itemMeta}>{groupName}</span>
                    </Button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className={styles.footer}>
          <span>{scopeLabel}</span>
          <span>↑↓ chọn · Enter mở · Esc đóng</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
