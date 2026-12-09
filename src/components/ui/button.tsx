import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium cursor-pointer select-none transition-[background-color,border-color,color,transform,box-shadow,opacity] duration-200 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-slate-900 text-white hover:bg-slate-800 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.35)] dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 dark:shadow-[0_8px_24px_-8px_rgba(255,255,255,0.35)] active:scale-[0.985]',
        accent:
          'bg-gradient-to-b from-sky-500 to-blue-600 text-white font-semibold hover:brightness-105 shadow-[0_10px_24px_-8px_rgba(2,132,199,0.5)] dark:from-sky-400 dark:to-blue-500 dark:text-slate-950 dark:shadow-[0_10px_28px_-8px_rgba(56,189,248,0.55)] active:scale-[0.985]',
        glass:
          'bg-white/75 text-slate-800 border border-slate-900/10 hover:bg-white hover:border-slate-900/20 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] dark:bg-white/[0.07] dark:text-slate-100 dark:border-white/[0.14] dark:hover:bg-white/[0.12] dark:hover:border-white/[0.24] dark:shadow-none backdrop-blur-md active:scale-[0.985]',
        outline:
          'bg-transparent text-slate-700 border border-slate-900/14 hover:bg-slate-900/[0.05] hover:border-slate-900/24 dark:text-slate-200 dark:border-white/[0.16] dark:hover:bg-white/[0.07] dark:hover:border-white/[0.26] active:scale-[0.985]',
        ghost:
          'bg-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-900/[0.06] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.08]',
        destructive:
          'bg-rose-500/10 text-rose-700 border border-rose-500/25 hover:bg-rose-500/18 dark:text-rose-300 dark:border-rose-400/25 dark:hover:bg-rose-500/20',
      },
      size: {
        default: 'min-h-10 px-4 py-2.5',
        sm: 'min-h-8 px-3.5 py-1.5 text-xs',
        lg: 'min-h-11 px-5 py-2.5 text-sm',
        icon: 'min-h-10 min-w-10 p-2.5',
        'icon-sm': 'min-h-8 min-w-8 p-2',
      },
    },
    defaultVariants: {
      variant: 'glass',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
