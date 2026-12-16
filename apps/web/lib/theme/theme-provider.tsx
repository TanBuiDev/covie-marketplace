"use client";

/**
 * Unified CoVie Theme & Density Provider.
 * Ported & adapted from 05-kiranism@80255d8 (active-theme.tsx) + 04-orbynadmin@6c2796f (theme-config.ts).
 * - Strict allowlist for mode ("light" | "dark" | "system") and density ("comfortable" | "compact").
 * - Single source of truth across Public, Buyer, Seller, and Admin.
 * - Non-sensitive preference persistence only; zero token/auth storage interaction.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { startThemeTransition, type ThemeTransitionOrigin } from "./theme-transition";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type LayoutDensity = "comfortable" | "compact";

const THEME_STORAGE_KEY = "covie_theme_mode";
const DENSITY_STORAGE_KEY = "covie_layout_density";

const ALLOWED_MODES: ReadonlySet<string> = new Set<ThemeMode>(["light", "dark", "system"]);
const ALLOWED_DENSITIES: ReadonlySet<string> = new Set<LayoutDensity>(["comfortable", "compact"]);

function readStoredMode(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && ALLOWED_MODES.has(raw)) return raw as ThemeMode;
  } catch {
    // Storage may be unavailable in restricted contexts
  }
  return "light";
}

function readStoredDensity(): LayoutDensity {
  if (typeof window === "undefined") return "comfortable";
  try {
    const raw = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (raw && ALLOWED_DENSITIES.has(raw)) return raw as LayoutDensity;
  } catch {
    // Storage may be unavailable
  }
  return "comfortable";
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeSystemTheme(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener?.("change", callback);
  return () => mq.removeEventListener?.("change", callback);
}

export interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  density: LayoutDensity;
  setMode: (next: ThemeMode, origin?: ThemeTransitionOrigin | null) => void;
  toggleTheme: (origin?: ThemeTransitionOrigin | null) => void;
  setDensity: (next: LayoutDensity) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => readStoredMode());
  const [density, setDensityState] = useState<LayoutDensity>(() => readStoredDensity());
  const systemTheme = useSyncExternalStore<ResolvedTheme>(
    subscribeSystemTheme,
    getSystemTheme,
    () => "light"
  );

  const resolvedTheme: ResolvedTheme = mode === "system" ? systemTheme : mode;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", resolvedTheme);
    root.setAttribute("data-density", density);
  }, [resolvedTheme, density]);

  const setMode = useCallback((next: ThemeMode, origin?: ThemeTransitionOrigin | null) => {
    if (!ALLOWED_MODES.has(next)) return;
    const apply = () => {
      setModeState(next);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage write error
      }
      const resolved: ResolvedTheme = next === "system" ? getSystemTheme() : next;
      document.documentElement.setAttribute("data-theme", resolved);
    };
    startThemeTransition(apply, origin);
  }, []);

  const toggleTheme = useCallback(
    (origin?: ThemeTransitionOrigin | null) => {
      const next: ThemeMode = resolvedTheme === "dark" ? "light" : "dark";
      setMode(next, origin);
    },
    [resolvedTheme, setMode]
  );

  const setDensity = useCallback((next: LayoutDensity) => {
    if (!ALLOWED_DENSITIES.has(next)) return;
    setDensityState(next);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // Ignore storage write error
    }
    document.documentElement.setAttribute("data-density", next);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolvedTheme, density, setMode, toggleTheme, setDensity }),
    [mode, resolvedTheme, density, setMode, toggleTheme, setDensity]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      mode: "light",
      resolvedTheme: "light",
      density: "comfortable",
      setMode: () => {},
      toggleTheme: () => {},
      setDensity: () => {},
    };
  }
  return ctx;
}

/**
 * Inline SSR bootstrap script string to apply saved theme/density before first paint
 * (zero FOUC, strict allowlist validation).
 */
export const THEME_INIT_SCRIPT = `
(function(){
  try {
    var m = localStorage.getItem('${THEME_STORAGE_KEY}');
    var d = localStorage.getItem('${DENSITY_STORAGE_KEY}');
    var resolved = 'light';
    if (m === 'dark' || m === 'light') { resolved = m; }
    else if (m === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) { resolved = 'dark'; }
    document.documentElement.setAttribute('data-theme', resolved);
    if (d === 'compact' || d === 'comfortable') { document.documentElement.setAttribute('data-density', d); }
  } catch (e) {}
})();
`.trim();
