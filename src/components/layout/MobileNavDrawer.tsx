import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function MobileNavDrawer({ open, onClose, children }: MobileNavDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const slideClosed = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    let cancelled = false;
    async function openDrawer() {
      if (!dialog || !scroller) return;
      if (!dialog.open) dialog.showModal();
      if (!CSS.supports('scroll-initial-target', 'nearest')) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' as ScrollBehavior });
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        );
      }
      if (!cancelled) {
        scroller.scrollTo({ left: 0, behavior: 'auto' });
      }
    }

    if (open) {
      void openDrawer();
    } else if (dialog.open) {
      slideClosed();
    }

    return () => {
      cancelled = true;
    };
  }, [open, slideClosed]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 320);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && dialog.open) {
          dialog.close();
          onCloseRef.current();
        }
      },
      { root: dialog, threshold: [visibleThreshold, 1] },
    );
    observer.observe(sheet);

    let onScroll: (() => void) | null = null;
    if (!CSS.supports('animation-timeline: scroll()')) {
      onScroll = () => {
        const width = Math.max(1, sheet.offsetWidth);
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
        dialog.style.setProperty('--drawer-backdrop', String(ratio));
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
    }

    const onDialogClick = (e: MouseEvent) => {
      if (!sheet.contains(e.target as Node)) slideClosed();
    };
    const onCancel = (e: Event) => {
      if (e.cancelable) {
        e.preventDefault();
        slideClosed();
      }
    };
    const onNativeClose = () => onCloseRef.current();

    dialog.addEventListener('click', onDialogClick);
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('close', onNativeClose);

    return () => {
      observer.disconnect();
      if (onScroll) scroller.removeEventListener('scroll', onScroll);
      dialog.removeEventListener('click', onDialogClick);
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('close', onNativeClose);
    };
  }, [slideClosed]);

  return (
    <dialog ref={dialogRef} className="nav-drawer" aria-label="咨询记录与菜单">
      <div ref={scrollerRef} className="nav-drawer-scroller">
        <nav ref={sheetRef} className="nav-drawer-sheet" aria-label="历史咨询导航">
          <div className="flex items-center justify-between px-4 h-14 border-b border-slate-900/10 dark:border-white/10">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-md bg-gradient-to-br from-sky-500 to-blue-600 text-white dark:from-sky-400 dark:to-blue-600 dark:text-slate-950 text-[11px] font-serif font-bold inline-flex items-center justify-center"
              >
                职
              </span>
              <span className="font-serif font-semibold text-base tracking-tight text-slate-950 dark:text-white">
                职策
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={slideClosed}
              aria-label="关闭咨询档案抽屉"
              className="rounded-full"
              autoFocus
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col">{children}</div>
        </nav>
      </div>
    </dialog>
  );
}
