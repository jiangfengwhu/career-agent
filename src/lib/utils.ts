import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

let cachedSupportsDisplayTransition: boolean | undefined;

/**
 * Reliably probes whether the browser actually transitions `display: none`
 * (Firefox 129+ parses `transition-behavior: allow-discrete` without transitioning display).
 */
export function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) return cachedSupportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

export function supportsTopLayerExit(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

/**
 * Smoothly closes a native <dialog> element with animated exit across Chromium, Firefox & Safari.
 */
export async function closeDialogGracefully(dialog: HTMLDialogElement | null): Promise<void> {
  if (!dialog || !dialog.open) return;

  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => setTimeout(resolve, 600)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }

  if (dialog.open) {
    dialog.close();
  }
}

/**
 * Fallback light-dismiss for browsers without native `<dialog closedby="any">`.
 */
export function bindDialogLightDismissFallback(
  dialog: HTMLDialogElement,
  onRequestClose: () => void,
): () => void {
  if ('closedBy' in HTMLDialogElement.prototype) {
    return () => {};
  }
  const isOutside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  const onDown = (e: PointerEvent) => {
    pressedOutside = isOutside(e);
  };
  const onUp = (e: PointerEvent) => {
    if (pressedOutside && isOutside(e)) {
      onRequestClose();
    }
    pressedOutside = false;
  };
  dialog.addEventListener('pointerdown', onDown);
  dialog.addEventListener('pointerup', onUp);
  return () => {
    dialog.removeEventListener('pointerdown', onDown);
    dialog.removeEventListener('pointerup', onUp);
  };
}

/**
 * Wraps SPA view updates in the native View Transitions API with graceful fallback
 * and optional accessibility focus routing after the transition completes.
 */
export function runViewTransition(updateDom: () => void, focusTargetId?: string): void {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const routeFocus = () => {
    if (!focusTargetId) return;
    requestAnimationFrame(() => {
      const target = document.getElementById(focusTargetId);
      target?.focus({ preventScroll: true });
    });
  };

  if (
    typeof document === 'undefined' ||
    !('startViewTransition' in document) ||
    typeof document.startViewTransition !== 'function' ||
    prefersReduced
  ) {
    updateDom();
    routeFocus();
    return;
  }

  const transition = document.startViewTransition(() => {
    updateDom();
  });
  transition.finished.finally(routeFocus);
}
