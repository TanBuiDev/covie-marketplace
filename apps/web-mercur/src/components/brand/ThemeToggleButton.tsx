'use client';

import React, { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

export const COVIE_THEME_KEY = 'covie_theme';

type ThemeMode = 'light' | 'dark';

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function subscribeTheme(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getClientThemeSnapshot(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function getServerThemeSnapshot(): ThemeMode {
  return 'light';
}

function applyTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
    root.dataset.theme = 'dark';
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.dataset.theme = 'light';
    root.style.colorScheme = 'light';
  }
  notifyListeners();
}

/**
 * Lightweight, zero-provider Light/Dark theme switcher synced with localStorage
 * and the pre-hydration inline script in layout.tsx (prevents theme/logo flash).
 */
export function ThemeToggleButton({ className = '' }: { className?: string }) {
  const mode = useSyncExternalStore(subscribeTheme, getClientThemeSnapshot, getServerThemeSnapshot);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (e: MediaQueryListEvent) => {
      try {
        if (!localStorage.getItem(COVIE_THEME_KEY)) {
          applyTheme(e.matches ? 'dark' : 'light');
        }
      } catch {
        // Ignore storage restrictions
      }
    };
    mq.addEventListener('change', onSystemChange);
    return () => mq.removeEventListener('change', onSystemChange);
  }, []);

  const toggle = useCallback(() => {
    const next: ThemeMode = getClientThemeSnapshot() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem(COVIE_THEME_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const isDark = mode === 'dark';

  return (
    <button
      type="button"
      onClick={toggle}
      data-testid="theme-toggle-btn"
      aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      title={isDark ? 'Giao diện sáng' : 'Giao diện tối'}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B] ${className}`}
    >
      {isDark ? (
        <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
