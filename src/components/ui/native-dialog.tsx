import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import {
  bindDialogLightDismissFallback,
  closeDialogGracefully,
  cn,
} from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface NativeDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'default' | 'wide' | 'sheet';
  headerExtra?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function NativeDialog({
  open,
  onClose,
  title,
  subtitle,
  variant = 'default',
  headerExtra,
  children,
  footer,
  className,
}: NativeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const closingRef = useRef(false);

  const requestClose = () => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open || closingRef.current) return;
    closingRef.current = true;
    void closeDialogGracefully(dialog).finally(() => {
      closingRef.current = false;
    });
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.removeAttribute('data-closing');
        dialog.showModal();
      }
    } else if (dialog.open) {
      void closeDialogGracefully(dialog);
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      requestClose();
    };

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    const unbindFallback = bindDialogLightDismissFallback(dialog, requestClose);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      unbindFallback();
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={cn(
        'glass-dialog',
        variant === 'wide' && 'glass-dialog-wide',
        variant === 'sheet' && 'glass-dialog-sheet',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-900/10 dark:border-white/10 shrink-0">
        <div className="min-w-0 flex flex-col gap-1">
          <h1
            id={titleId}
            className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-snug"
          >
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {headerExtra}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={requestClose}
            aria-label="关闭窗口"
            className="rounded-full"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto glass-scroll px-5 sm:px-6 py-5 sm:py-6 min-h-0">
        {children}
      </div>

      {footer && (
        <div className="px-5 sm:px-6 py-4 border-t border-slate-900/10 bg-slate-100/60 dark:border-white/10 dark:bg-slate-950/35 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {footer}
        </div>
      )}
    </dialog>
  );
}
