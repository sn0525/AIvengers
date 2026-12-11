'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useWorkspaceDrawer } from './WorkspaceDrawerProvider';
import { cn } from '@/lib/utils/cn';

type DrawerPanelProps = {
  side: 'left' | 'right';
  id: string;
  label: string;
  children: ReactNode;
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DrawerPanel({
  side,
  id,
  label,
  children,
}: DrawerPanelProps) {
  const { leftOpen, rightOpen, closeLeft, closeRight } = useWorkspaceDrawer();
  const isOpen = side === 'left' ? leftOpen : rightOpen;
  const close = side === 'left' ? closeLeft : closeRight;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const breakpoint =
      side === 'left' ? '(min-width: 1024px)' : '(min-width: 1280px)';
    if (window.matchMedia(breakpoint).matches) return;

    const panel = panelRef.current;
    const trigger = document.querySelector<HTMLElement>(
      `[aria-controls="${id}"]`,
    );
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;

      const focusable = panel.querySelectorAll<HTMLElement>(
        FOCUSABLE_SELECTOR,
      );
      const first = focusable.item(0);
      const last = focusable.item(focusable.length - 1);
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
        return;
      }
      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      (trigger ?? previouslyFocused)?.focus();
    };
  }, [close, id, isOpen, side]);

  return (
    <>
      {isOpen ? (
        <button
          type="button"
          tabIndex={-1}
          data-drawer-backdrop={side}
          aria-label={`背景をクリックして${label}を閉じる`}
          onClick={close}
          className={cn(
            'fixed inset-x-0 top-16 bottom-[30px] z-40 bg-ink/30',
            side === 'left' ? 'lg:hidden' : 'xl:hidden',
          )}
        />
      ) : null}
      <div
        ref={panelRef}
        id={id}
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label={isOpen ? label : undefined}
        tabIndex={isOpen ? -1 : undefined}
        className={cn(
          'flex flex-col bg-surface transition-transform duration-200 ease-out',
          side === 'left'
            ? [
                'fixed top-16 bottom-[30px] left-0 z-50 w-[272px] max-w-[85vw] bg-rail',
                isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
                'lg:static lg:z-auto lg:w-[272px] lg:max-w-none lg:visible lg:translate-x-0',
              ]
            : [
                'fixed top-16 bottom-[30px] right-0 z-50 w-[356px] max-w-[90vw] bg-surface',
                isOpen ? 'visible translate-x-0' : 'invisible translate-x-full',
                'xl:static xl:z-auto xl:w-[356px] xl:max-w-none xl:visible xl:translate-x-0',
              ],
        )}
      >
        {children}
      </div>
    </>
  );
}
