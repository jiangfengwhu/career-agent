import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium leading-none transition-colors duration-200',
  {
    variants: {
      variant: {
        default:
          'border-slate-900/10 bg-slate-900/[0.05] text-slate-700 dark:border-white/12 dark:bg-white/[0.07] dark:text-slate-200',
        accent:
          'border-sky-600/25 bg-sky-500/10 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/12 dark:text-sky-300',
        outline:
          'border-slate-900/14 bg-transparent text-slate-600 dark:border-white/16 dark:text-slate-300',
        success:
          'border-emerald-600/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/12 dark:text-emerald-300',
        warning:
          'border-amber-600/25 bg-amber-500/12 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/12 dark:text-amber-300',
        error:
          'border-rose-600/25 bg-rose-500/10 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/12 dark:text-rose-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
