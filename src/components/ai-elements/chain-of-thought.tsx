import {
  createContext,
  useCallback,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  Dot,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Loader } from './loader';
import { Shimmer } from './shimmer';

interface ChainOfThoughtContextValue {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  contentId: string;
}

const ChainOfThoughtContext = createContext<ChainOfThoughtContextValue | null>(null);

function useChainOfThought() {
  const ctx = useContext(ChainOfThoughtContext);
  if (!ctx) {
    throw new Error('ChainOfThought components must be used inside <ChainOfThought>');
  }
  return ctx;
}

export interface ChainOfThoughtProps extends ComponentProps<'div'> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Official shadcn/ui AI Elements <ChainOfThought> compound root:
 * Visualizes step-by-step AI reasoning & execution timeline with collapsible glass container.
 */
export function ChainOfThought({
  className,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: ChainOfThoughtProps) {
  const contentId = useId();
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const setIsOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  return (
    <ChainOfThoughtContext.Provider value={{ isOpen, setIsOpen, contentId }}>
      <div
        className={cn(
          'not-prose w-full rounded-2xl glass-panel overflow-hidden transition-colors duration-200',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </ChainOfThoughtContext.Provider>
  );
}

export interface ChainOfThoughtHeaderProps extends ComponentProps<'button'> {
  isStreaming?: boolean;
  trailing?: ReactNode;
  icon?: LucideIcon;
}

export function ChainOfThoughtHeader({
  className,
  children,
  isStreaming = false,
  trailing,
  icon: Icon = Brain,
  ...props
}: ChainOfThoughtHeaderProps) {
  const { isOpen, setIsOpen, contentId } = useChainOfThought();
  const labelText = typeof children === 'string' ? children : null;

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={contentId}
      onClick={() => setIsOpen(!isOpen)}
      className={cn(
        'flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs transition-colors cursor-pointer',
        isStreaming
          ? 'text-slate-900 bg-sky-500/[0.06] dark:text-slate-100 dark:bg-sky-400/[0.05]'
          : 'text-slate-700 hover:text-slate-950 hover:bg-slate-900/[0.03] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.025]',
        className,
      )}
      {...props}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {isStreaming ? (
          <Loader size={15} className="text-sky-600 dark:text-sky-300" />
        ) : (
          <Icon className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
        )}
        <span className="min-w-0 truncate font-medium">
          {isStreaming && labelText ? (
            <Shimmer>{labelText}</Shimmer>
          ) : (
            children ?? '思维推演过程'
          )}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {trailing}
        <ChevronDown
          className={cn(
            'w-4 h-4 text-slate-500 dark:text-slate-400 transition-transform duration-200 ease-[var(--ease-glass)]',
            isOpen ? 'rotate-180 text-slate-900 dark:text-slate-200' : 'rotate-0',
          )}
          aria-hidden="true"
        />
      </div>
    </button>
  );
}

export function ChainOfThoughtContent({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  const { isOpen, contentId } = useChainOfThought();

  return (
    <div
      id={contentId}
      role="region"
      aria-hidden={!isOpen}
      {...(!isOpen ? ({ inert: '' } as Record<string, string>) : {})}
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-glass)] motion-reduce:duration-0',
        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="overflow-hidden">
        <div
          className={cn(
            'px-4 pt-3.5 pb-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex flex-col',
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export interface ChainOfThoughtStepProps extends ComponentProps<'div'> {
  icon?: LucideIcon;
  label: ReactNode;
  description?: ReactNode;
  status?: 'complete' | 'active' | 'pending';
}

export function ChainOfThoughtStep({
  className,
  icon: Icon = Dot,
  label,
  description,
  status = 'complete',
  children,
  ...props
}: ChainOfThoughtStepProps) {
  const labelIsString = typeof label === 'string';

  return (
    <div
      className={cn(
        'group/step flex gap-3 text-xs transition-opacity duration-200',
        status === 'pending' && 'opacity-50',
        className,
      )}
      {...props}
    >
      {/* Signature shadcn AI Elements vertical rail + node icon */}
      <div className="relative flex flex-col items-center shrink-0">
        <div
          className={cn(
            'w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-200',
            status === 'complete' &&
              'bg-emerald-500/12 border-emerald-600/30 text-emerald-700 dark:bg-emerald-400/15 dark:border-emerald-400/35 dark:text-emerald-300',
            status === 'active' &&
              'bg-sky-500/14 border-sky-600/35 text-sky-700 shadow-[0_0_14px_-4px_rgba(2,132,199,0.45)] dark:bg-sky-400/18 dark:border-sky-400/45 dark:text-sky-200 dark:shadow-[0_0_16px_-4px_rgba(56,189,248,0.6)]',
            status === 'pending' &&
              'bg-slate-900/[0.04] border-slate-900/12 text-slate-400 dark:bg-white/[0.04] dark:border-white/12 dark:text-slate-500',
          )}
        >
          {status === 'active' ? (
            <Loader size={12} className="text-sky-600 dark:text-sky-300" />
          ) : status === 'complete' ? (
            <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
          ) : (
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </div>

        {/* Vertical timeline rail connecting steps (hidden automatically on last step) */}
        <div
          aria-hidden="true"
          className={cn(
            'w-px flex-1 min-h-4 my-1 group-last/step:hidden transition-colors duration-300',
            status === 'complete'
              ? 'bg-emerald-500/35 dark:bg-emerald-400/30'
              : status === 'active'
                ? 'bg-gradient-to-b from-sky-500/50 to-slate-900/10 dark:from-sky-400/50 dark:to-white/10'
                : 'bg-slate-900/10 dark:bg-white/10',
          )}
        />
      </div>

      {/* Step textual body + optional desensitized search/framework badges */}
      <div className="flex-1 min-w-0 pb-4 group-last/step:pb-0.5 flex flex-col gap-1 pt-0.5">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'active' && labelIsString ? (
            <Shimmer className="font-semibold text-[13px] leading-snug">{label}</Shimmer>
          ) : (
            <span
              className={cn(
                'font-semibold text-[13px] leading-snug',
                status === 'complete'
                  ? 'text-slate-900 dark:text-slate-100'
                  : status === 'active'
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400',
              )}
            >
              {label}
            </span>
          )}
          {status === 'complete' && (
            <span className="text-[10px] font-medium text-emerald-700/85 dark:text-emerald-300/80">已完成</span>
          )}
        </div>

        {description && (
          <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{description}</div>
        )}

        {children}
      </div>
    </div>
  );
}

export function ChainOfThoughtSearchResults({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center gap-1.5 pt-1.5', className)}
      {...props}
    />
  );
}

export function ChainOfThoughtSearchResult({
  className,
  children,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-sky-500/10 border border-sky-600/20 text-sky-700 dark:bg-sky-400/10 dark:border-sky-400/25 dark:text-sky-200',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
