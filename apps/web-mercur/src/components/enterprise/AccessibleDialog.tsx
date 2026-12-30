'use client';

import React, { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { NotificationSlot } from './NotificationHost';

const emptySubscribe = () => () => {};

interface AccessibleDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  /** Address editor uses a compact responsive panel with explicit theme contrast. */
  addressEditor?: boolean;
  testId?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AccessibleDialog({
  open,
  onClose,
  title,
  icon,
  maxWidthClass = 'max-w-[440px]',
  addressEditor = false,
  testId,
  children,
  footer,
}: AccessibleDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  // Sync rendered state during render when opening so the portal mounts immediately without cascading effects
  if (open && !rendered) {
    setRendered(true);
  }

  // Manage trigger capture, slide-in/slide-out animation (220ms open / 170ms close), and initial focus
  useEffect(() => {
    if (!isClient) return;
    if (open) {
      if (!wasOpenRef.current) {
        previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
        wasOpenRef.current = true;
      }
      const raf = requestAnimationFrame(() => {
        setVisible(true);
        closeBtnRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const raf = requestAnimationFrame(() => {
        setVisible(false);
      });
      const timer = setTimeout(() => {
        setRendered(false);
      }, prefersReduced ? 0 : 175);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    }
  }, [open, isClient]);

  // Body scroll lock + background inert + Escape & Tab focus trap + focus restoration
  useEffect(() => {
    if (!open) return;

    const appShell = document.getElementById('covie-app-shell');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (appShell) {
      appShell.setAttribute('inert', '');
      appShell.setAttribute('aria-hidden', 'true');
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !panelRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (appShell) {
        appShell.removeAttribute('inert');
        appShell.removeAttribute('aria-hidden');
      }
      const prev = previouslyFocusedRef.current;
      if (prev && typeof prev.focus === 'function') {
        requestAnimationFrame(() => {
          if (document.contains(prev)) {
            prev.focus();
          }
        });
      }
    };
  }, [open, onClose]);

  if (!isClient || !rendered) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-[rgb(26_30_26/42%)] backdrop-blur-xs transition-opacity ${
          visible ? 'opacity-100 duration-[220ms]' : 'opacity-0 duration-[170ms]'
        }`}
      />

      <div
        ref={panelRef}
        className={`relative z-10 flex h-full w-full ${maxWidthClass} flex-col bg-white ${addressEditor ? 'dark:bg-stone-900 dark:text-stone-100' : ''} shadow-2xl transition-transform ease-out ${
          visible ? 'translate-x-0 duration-[220ms]' : 'translate-x-full duration-[170ms]'
        }`}
      >
        <div className={'flex items-center justify-between border-b border-[#DEDAD1] py-3.5 '+(addressEditor?'px-4 sm:px-6 dark:border-stone-700':'px-6')}>
          <div className="flex items-center gap-2.5">
            {icon}
            <h2 id={titleId} className={'text-[17px] font-semibold text-[#252824] '+(addressEditor?'dark:text-stone-100':'')}>
              {title}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={`Đóng ${title}`}
            data-testid={testId ? `${testId}-close` : 'dialog-close'}
            className={'inline-flex h-11 w-11 items-center justify-center rounded-full text-[#555C54] transition-colors duration-150 hover:bg-[#F1EEE8] hover:text-[#252824] '+(addressEditor?'dark:text-stone-200 dark:hover:bg-stone-800 dark:hover:text-white':'')}
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <NotificationSlot active={open} className="shrink-0 px-4 sm:px-6"/>
        <div className={'flex-1 min-h-0 overflow-y-auto py-5 '+(addressEditor?'px-4 sm:px-6':'px-6')}>{children}</div>

        {footer && (
          <div className="border-t border-[#DEDAD1] bg-[#FAF8F4] px-6 py-4">{footer}</div>
        )}
      </div>
    </div>,
    document.body
  );
}
