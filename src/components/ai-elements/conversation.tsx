import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ConversationContextValue {
  isAtBottom: boolean;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
}

const ConversationContext = createContext<ConversationContextValue>({
  isAtBottom: true,
  scrollToBottom: () => {},
});

interface ConversationProps {
  children: ReactNode;
  className?: string;
  autoScrollKey?: string | number;
  reducedMotion?: boolean;
}

export function Conversation({
  children,
  className,
  autoScrollKey,
  reducedMotion = false,
}: ConversationProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickBottomRef = useRef(true);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
    stickBottomRef.current = nearBottom;
    setIsAtBottom(nearBottom);
  }, []);

  const scrollToBottom = useCallback(
    (behavior?: ScrollBehavior) => {
      const el = scrollRef.current;
      if (!el) return;
      stickBottomRef.current = true;
      setIsAtBottom(true);
      el.scrollTo({
        top: el.scrollHeight,
        behavior: behavior ?? (reducedMotion ? 'auto' : 'smooth'),
      });
    },
    [reducedMotion],
  );

  useEffect(() => {
    if (!stickBottomRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [autoScrollKey, reducedMotion]);

  return (
    <ConversationContext.Provider value={{ isAtBottom, scrollToBottom }}>
      {/* Relative container sits strictly above PromptInput so absolute scroll button NEVER covers input! */}
      <div className={cn('relative flex-1 min-h-0 flex flex-col overflow-hidden', className)}>
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto glass-scroll min-h-0"
        >
          {children}
        </div>
        <ConversationScrollButton />
      </div>
    </ConversationContext.Provider>
  );
}

export function ConversationContent({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'w-full mx-auto px-4 sm:px-6 lg:px-8 pt-14 lg:pt-8 pb-14 flex flex-col gap-8',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ConversationScrollButton({ className }: { className?: string }) {
  const { isAtBottom, scrollToBottom } = useContext(ConversationContext);
  if (isAtBottom) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3.5 z-20 flex justify-center px-4">
      <button
        type="button"
        onClick={() => scrollToBottom('smooth')}
        aria-label="滚动至最新回复"
        className={cn(
          'pointer-events-auto inline-flex w-fit whitespace-nowrap items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-slate-800 dark:text-slate-100 glass-panel hover:border-sky-500/45 dark:hover:border-sky-400/45 transition-all cursor-pointer glass-enter shadow-lg',
          className,
        )}
      >
        <ArrowDown className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
        <span>回到底部</span>
      </button>
    </div>
  );
}
