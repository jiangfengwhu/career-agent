import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Message({
  from,
  children,
  className,
}: {
  from: 'user' | 'assistant';
  children: ReactNode;
  className?: string;
}) {
  return (
    <article
      aria-label={from === 'user' ? '你的提问' : '职策结构化方案'}
      className={cn(
        'w-full flex flex-col gap-3 glass-enter',
        from === 'user' ? 'items-end' : 'items-stretch',
        className,
      )}
    >
      {children}
    </article>
  );
}

export function MessageContent({
  from,
  children,
  className,
}: {
  from: 'user' | 'assistant';
  children: ReactNode;
  className?: string;
}) {
  if (from === 'user') {
    return (
      <div
        className={cn(
          'max-w-[88%] sm:max-w-[75%] rounded-2xl rounded-tr-sm px-5 py-3.5 glass-panel border-sky-500/25 dark:border-sky-400/20 text-slate-900 dark:text-slate-50 text-[15px] leading-[1.7] whitespace-pre-wrap',
          className,
        )}
      >
        {children}
      </div>
    );
  }
  return <div className={cn('w-full flex flex-col gap-4', className)}>{children}</div>;
}

export function MessageActions({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2 pt-1', className)}>
      {children}
    </div>
  );
}

export function MessageAction({
  className,
  children,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white/70 border border-slate-900/10 hover:bg-white hover:text-slate-950 hover:border-slate-900/20 dark:text-slate-300 dark:bg-white/[0.04] dark:border-white/[0.09] dark:hover:bg-white/[0.10] dark:hover:text-white dark:hover:border-white/[0.18] transition-all duration-200 cursor-pointer disabled:opacity-40',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
