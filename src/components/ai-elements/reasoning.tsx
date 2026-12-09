import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Brain, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Loader } from './loader';
import { Shimmer } from './shimmer';

interface ReasoningContextValue {
  isStreaming: boolean;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  durationSec: number;
  contentId: string;
}

const ReasoningContext = createContext<ReasoningContextValue | null>(null);

function useReasoning() {
  const ctx = useContext(ReasoningContext);
  if (!ctx) {
    throw new Error('Reasoning components must be used inside <Reasoning>');
  }
  return ctx;
}

export interface ReasoningProps extends ComponentProps<'div'> {
  isStreaming?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  duration?: number;
  startedAt?: number;
  autoCollapseDelayMs?: number;
}

/**
 * Official shadcn/ui AI Elements <Reasoning> compound component:
 * Auto-opens while streaming, tracks live elapsed duration, and smoothly
 * collapses once generation completes (respecting manual user toggles).
 */
export function Reasoning({
  className,
  isStreaming = false,
  open,
  defaultOpen = true,
  onOpenChange,
  duration: durationProp,
  startedAt,
  autoCollapseDelayMs = 800,
  children,
  ...props
}: ReasoningProps) {
  const contentId = useId();
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const [elapsedSec, setElapsedSec] = useState<number>(durationProp ?? 0);
  const userToggledRef = useRef(false);
  const wasStreamingRef = useRef(isStreaming);

  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const setIsOpen = useCallback(
    (next: boolean) => {
      userToggledRef.current = true;
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  // Live duration tracker while streaming
  useEffect(() => {
    if (durationProp !== undefined) {
      setElapsedSec(durationProp);
      return;
    }
    if (!isStreaming) return;
    const base = startedAt ?? Date.now();
    const tick = () => setElapsedSec(Math.max(0, (Date.now() - base) / 1000));
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [isStreaming, durationProp, startedAt]);

  // Auto-open on stream start; smoothly auto-collapse shortly after stream ends
  useEffect(() => {
    if (isStreaming) {
      wasStreamingRef.current = true;
      if (!userToggledRef.current && !isControlled) {
        setInternalOpen(true);
      }
      return;
    }
    if (wasStreamingRef.current && !userToggledRef.current && !isControlled) {
      const t = setTimeout(() => {
        setInternalOpen(false);
      }, autoCollapseDelayMs);
      return () => clearTimeout(t);
    }
  }, [isStreaming, isControlled, autoCollapseDelayMs]);

  return (
    <ReasoningContext.Provider
      value={{
        isStreaming,
        isOpen,
        setIsOpen,
        durationSec: durationProp ?? elapsedSec,
        contentId,
      }}
    >
      <div
        className={cn(
          'rounded-2xl glass-panel overflow-hidden transition-colors duration-200',
          isStreaming ? 'border-sky-500/30 dark:border-sky-400/25' : 'border-slate-900/10 dark:border-white/10',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </ReasoningContext.Provider>
  );
}

export interface ReasoningTriggerProps extends ComponentProps<'button'> {
  streamingLabel?: string;
  completedLabel?: string;
  trailing?: ReactNode;
  collapsible?: boolean;
}

export function ReasoningTrigger({
  className,
  streamingLabel = '正在推演分析…',
  completedLabel,
  trailing,
  collapsible = true,
  children,
  ...props
}: ReasoningTriggerProps) {
  const { isStreaming, isOpen, setIsOpen, durationSec, contentId } = useReasoning();

  const formattedDuration = `${durationSec.toFixed(1)}s`;
  const resolvedDoneLabel =
    completedLabel ?? `深度思考已完成（耗时 ${Math.max(1, Math.round(durationSec))} 秒）`;

  if (!collapsible) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          'flex w-full items-center justify-between gap-3 px-4 py-3 text-xs text-slate-700 dark:text-slate-300',
          className,
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isStreaming ? (
            <Loader size={15} className="text-sky-600 dark:text-sky-300" />
          ) : (
            <Brain className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
          )}
          {children ??
            (isStreaming ? (
              <Shimmer className="font-medium truncate">{streamingLabel}</Shimmer>
            ) : (
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{resolvedDoneLabel}</span>
            ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {trailing}
          <span className="font-mono text-[11px] text-sky-700 dark:text-sky-300/90 tabular-nums">
            {formattedDuration}
          </span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={contentId}
      onClick={() => setIsOpen(!isOpen)}
      className={cn(
        'flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer',
        className,
      )}
      {...props}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {isStreaming ? (
          <Loader size={15} className="text-sky-600 dark:text-sky-300" />
        ) : (
          <Brain className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
        )}
        {children ??
          (isStreaming ? (
            <Shimmer className="font-medium truncate">{streamingLabel}</Shimmer>
          ) : (
            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{resolvedDoneLabel}</span>
          ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {trailing}
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          {formattedDuration}
        </span>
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

export function ReasoningContent({
  className,
  children,
  ...props
}: ComponentProps<'div'>) {
  const { isOpen, contentId } = useReasoning();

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
            'px-4 pb-4 pt-1 border-t border-slate-900/[0.08] dark:border-white/[0.07] text-xs text-slate-700 dark:text-slate-300 leading-relaxed',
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
