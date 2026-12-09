import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SuggestionsProps {
  items: string[];
  onSelect: (prompt: string) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}

/**
 * shadcn/ui AI Elements Suggestions component:
 * One-click frosted glass follow-up pills to refine or role-play the advisory plan.
 */
export function Suggestions({
  items,
  onSelect,
  disabled = false,
  label = '继续贴身打磨方案',
  className,
}: SuggestionsProps) {
  if (items.length === 0) return null;

  return (
    <section aria-label={label} className={cn('flex flex-col gap-3', className)}>
      <div className="text-xs font-medium text-slate-600 dark:text-slate-400 px-1">{label}</div>
      <div className="flex flex-wrap gap-2.5">
        {items.map((text) => (
          <button
            key={text}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(text)}
            className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium text-slate-800 dark:text-slate-200 glass-card-blur glass-card-hover cursor-pointer disabled:opacity-40 text-left"
          >
            <span>{text}</span>
            <ArrowUpRight
              className="w-3.5 h-3.5 text-sky-600/85 dark:text-sky-400/80 group-hover:text-sky-600 dark:group-hover:text-sky-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
