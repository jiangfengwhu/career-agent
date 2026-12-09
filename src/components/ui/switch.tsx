import { useId } from 'react';
import { cn } from '@/lib/utils';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  id?: string;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  id: customId,
  className,
}: SwitchProps) {
  const autoId = useId();
  const id = customId ?? autoId;
  const descId = `${id}-desc`;

  return (
    <div className={cn('flex items-start justify-between gap-5', className)}>
      <div className="min-w-0 flex flex-col gap-1">
        <label
          htmlFor={id}
          className="text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer select-none block"
        >
          {label}
        </label>
        {description && (
          <p id={descId} className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {description}
          </p>
        )}
      </div>
      <label
        htmlFor={id}
        className="relative inline-flex items-center cursor-pointer shrink-0 min-h-8 py-1"
      >
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          aria-describedby={description ? descId : undefined}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            'relative inline-flex h-6 w-11 items-center rounded-full border transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-500 dark:peer-focus-visible:outline-sky-400',
            checked
              ? 'bg-sky-500 border-sky-400/60 shadow-[0_0_14px_rgba(14,165,233,0.35)] dark:bg-sky-400 dark:border-sky-300/60 dark:shadow-[0_0_16px_rgba(56,189,248,0.4)]'
              : 'bg-slate-900/12 border-slate-900/15 dark:bg-white/10 dark:border-white/18',
          )}
        >
          <span
            className={cn(
              'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[var(--ease-glass)]',
              checked ? 'translate-x-[21px]' : 'translate-x-[2px]',
            )}
          />
        </span>
      </label>
    </div>
  );
}
