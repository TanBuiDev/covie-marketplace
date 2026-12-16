/**
 * Ported & hardened from 05-kiranism@80255d8 (src/lib/theme-transition.ts).
 * Animates light/dark theme change with a circular reveal from pointer coordinates
 * using the View Transitions API, with full reduced-motion guard, overlap protection,
 * keyboard center fallback, and graceful fallback when API is unsupported.
 */

let transitionInFlight = false;

export interface ThemeTransitionOrigin {
  clientX: number;
  clientY: number;
}

export function startThemeTransition(
  apply: () => void,
  origin?: ThemeTransitionOrigin | null
): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    apply();
    return;
  }

  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished?: Promise<unknown> };
  };

  if (prefersReducedMotion || typeof doc.startViewTransition !== "function" || transitionInFlight) {
    apply();
    return;
  }

  const root = document.documentElement;
  const x = origin && Number.isFinite(origin.clientX) ? `${Math.round(origin.clientX)}px` : "50%";
  const y = origin && Number.isFinite(origin.clientY) ? `${Math.round(origin.clientY)}px` : "50%";
  root.style.setProperty("--theme-x", x);
  root.style.setProperty("--theme-y", y);

  transitionInFlight = true;
  try {
    const transition = doc.startViewTransition(() => {
      apply();
    });
    if (transition?.finished && typeof transition.finished.finally === "function") {
      void transition.finished.finally(() => {
        transitionInFlight = false;
      });
    } else {
      transitionInFlight = false;
    }
  } catch {
    transitionInFlight = false;
    apply();
  }
}
