"use client";

import type { MouseEvent } from "react";
import { Moon, Sun } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme/theme-provider";

export interface ThemeToggleProps {
  className?: string;
  size?: "sm" | "md";
  showLabel?: boolean;
}

/**
 * Unified accessible theme toggle button using CoVie <Button> + Phosphor icons
 * and circular View Transition reveal from click coordinates (or button center on keyboard).
 */
export function ThemeToggle({ className, size = "sm", showLabel = false }: ThemeToggleProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const isKeyboard = event.clientX === 0 && event.clientY === 0;
    if (isKeyboard) {
      const rect = event.currentTarget.getBoundingClientRect();
      toggleTheme({
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      });
    } else {
      toggleTheme({ clientX: event.clientX, clientY: event.clientY });
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      className={className}
      onClick={handleClick}
      aria-label={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      title={isDark ? "Giao diện sáng" : "Giao diện tối"}
      iconLeft={
        isDark ? (
          <Sun size={18} weight="duotone" aria-hidden="true" />
        ) : (
          <Moon size={18} weight="duotone" aria-hidden="true" />
        )
      }
    >
      {showLabel ? (isDark ? "Sáng" : "Tối") : null}
    </Button>
  );
}
