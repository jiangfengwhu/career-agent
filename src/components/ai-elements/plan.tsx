import { useState } from 'react';
import { Check, Clock, ListChecks } from 'lucide-react';
import type { PlaybookStep } from '@/types/agent';
import { cn } from '@/lib/utils';

interface PlanProps {
  steps: PlaybookStep[];
  className?: string;
}

/**
 * shadcn/ui AI Elements Plan component:
 * Interactive, checkable action roadmap so users feel empowered to execute step by step.
 */
export function Plan({ steps, className }: PlanProps) {
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());

  if (steps.length === 0) return null;

  const toggleStep = (id: string) => {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const doneCount = completedIds.size;

  return (
    <section
      aria-label="破局行动路线图"
      className={cn('glass-panel rounded-2xl p-5 sm:p-6 flex flex-col gap-5', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-500/12 border border-sky-600/20 dark:bg-sky-400/12 dark:border-sky-400/25 flex items-center justify-center text-sky-600 dark:text-sky-300 shrink-0">
            <ListChecks className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
              破局行动路线图
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">按时间节奏逐项推进，点击即可勾选准备进度</p>
          </div>
        </div>

        <span className="text-xs font-mono px-3 py-1 rounded-full bg-slate-900/[0.05] border border-slate-900/10 text-slate-700 dark:bg-white/[0.06] dark:border-white/[0.10] dark:text-slate-300">
          {doneCount} / {steps.length} 已就绪
        </span>
      </div>

      <ol className="flex flex-col gap-3.5">
        {steps.map((step, idx) => {
          const checked = completedIds.has(step.id);
          return (
            <li key={step.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleStep(step.id)}
                className={cn(
                  'w-full text-left rounded-xl p-4 sm:p-5 border transition-all duration-200 cursor-pointer flex items-start gap-4',
                  checked
                    ? 'bg-emerald-500/[0.08] border-emerald-500/30 dark:bg-emerald-400/[0.07] dark:border-emerald-400/30'
                    : 'bg-white/60 border-slate-900/[0.08] hover:bg-white/90 hover:border-slate-900/[0.16] dark:bg-white/[0.035] dark:border-white/[0.09] dark:hover:bg-white/[0.065] dark:hover:border-white/[0.18]',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 text-xs font-mono font-semibold transition-colors',
                    checked
                      ? 'bg-emerald-500 border-emerald-400 text-white dark:bg-emerald-400 dark:border-emerald-300 dark:text-slate-950'
                      : 'bg-sky-500/[0.08] border-sky-600/20 text-sky-700 dark:bg-white/[0.05] dark:border-white/20 dark:text-sky-300',
                  )}
                >
                  {checked ? <Check className="w-3.5 h-3.5 stroke-[2.6]" /> : `0${idx + 1}`}
                </span>

                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={cn(
                        'text-[15px] font-semibold leading-snug transition-colors',
                        checked
                          ? 'text-emerald-700 dark:text-emerald-200 line-through opacity-80'
                          : 'text-slate-900 dark:text-slate-50',
                      )}
                    >
                      {step.title}
                    </span>
                    {step.timing && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-500/10 border border-sky-600/20 text-sky-700 dark:bg-sky-400/12 dark:border-sky-400/20 dark:text-sky-300">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {step.timing}
                      </span>
                    )}
                  </div>
                  <p
                    className={cn(
                      'text-sm leading-relaxed',
                      checked
                        ? 'text-slate-500 dark:text-slate-400'
                        : 'text-slate-700 dark:text-slate-300',
                    )}
                  >
                    {step.detail}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
