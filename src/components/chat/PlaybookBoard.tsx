import { useId, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Lightbulb,
  MessageSquareQuote,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { WorkplacePlaybook } from '@/types/agent';
import { Plan } from '@/components/ai-elements/plan';
import { Suggestions } from '@/components/ai-elements/suggestion';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface PlaybookBoardProps {
  playbook: WorkplacePlaybook;
  isStreaming?: boolean;
  onSelectFollowUp?: (prompt: string) => void;
  disableFollowUps?: boolean;
  compact?: boolean;
}

const URGENCY_META: Record<
  WorkplacePlaybook['urgency'],
  { label: string; variant: 'success' | 'warning' | 'error' }
> = {
  calm: { label: '从容铺垫', variant: 'success' },
  timely: { label: '尽快对齐', variant: 'warning' },
  urgent: { label: '优先止损', variant: 'error' },
};

/**
 * Structured Executive Workplace Solution UI:
 * Replaces flat markdown walls with 5 high-clarity, scannable glassmorphic modules:
 * 1. Diagnosis Hero Card (core verdict + root cause)
 * 2. Interactive Action Plan (ai-elements Plan)
 * 3. Ready-to-Send Script Deck (tabbed copyable scripts + psychological rationale)
 * 4. Do's & Don'ts Contrast Bento
 * 5. Contextual Follow-Up Suggestions (ai-elements Suggestions)
 */
export function PlaybookBoard({
  playbook,
  isStreaming = false,
  onSelectFollowUp,
  disableFollowUps = false,
  compact = false,
}: PlaybookBoardProps) {
  const [activeScriptIdx, setActiveScriptIdx] = useState(0);
  const [copiedScriptId, setCopiedScriptId] = useState<string | null>(null);
  const tabBaseId = useId();

  // Lightweight conversational card for greetings
  if (playbook.mode === 'chat') {
    return (
      <div className="flex flex-col gap-5">
        <div className="glass-panel rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-300">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>职策 · 职场决策顾问</span>
          </div>
          <p className="text-[15px] text-slate-800 dark:text-slate-100 leading-[1.8]">
            {playbook.conversationalNote || playbook.coreVerdict}
          </p>
        </div>

        {onSelectFollowUp && playbook.followUps.length > 0 && (
          <Suggestions
            items={playbook.followUps}
            onSelect={onSelectFollowUp}
            disabled={disableFollowUps || isStreaming}
            label="你可以直接从这些局面聊起"
          />
        )}
      </div>
    );
  }

  const urgencyInfo = URGENCY_META[playbook.urgency] ?? URGENCY_META.timely;
  const safeScriptIdx = Math.min(activeScriptIdx, Math.max(0, playbook.scripts.length - 1));
  const activeScript = playbook.scripts[safeScriptIdx];

  const handleCopyScript = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScriptId(id);
      setTimeout(() => setCopiedScriptId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className={cn('flex flex-col', compact ? 'gap-4' : 'gap-5')}>
      {/* MODULE 1: Diagnosis Hero Card */}
      <section
        aria-label="局面定性与核心判断"
        className="glass-hero-card rounded-2xl p-5 sm:p-7 flex flex-col gap-5 glass-enter"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant={urgencyInfo.variant}>
              <Compass className="w-3 h-3" aria-hidden="true" />
              {urgencyInfo.label}
            </Badge>
            <span className="text-xs font-medium text-sky-800 dark:text-sky-200/90 tracking-wide">
              {playbook.title}
            </span>
          </div>

          {playbook.situationTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {playbook.situationTags.map((tag) => (
                <span
                  key={tag}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-slate-900/[0.05] border border-slate-900/10 text-slate-700 dark:bg-white/[0.07] dark:border-white/[0.12] dark:text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Core Verdict (Instant 3-second takeaway) */}
        {playbook.coreVerdict && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-sky-700 dark:text-sky-300/80">
              核心判断
            </span>
            <h2 className="text-lg sm:text-[1.25rem] font-semibold text-slate-950 dark:text-white leading-[1.5] tracking-tight">
              {playbook.coreVerdict}
            </h2>
          </div>
        )}

        {/* Root-Cause Diagnosis */}
        {playbook.diagnosis && (
          <div className="pt-4 border-t border-slate-900/10 dark:border-white/12 flex flex-col gap-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              局势拆解
            </span>
            <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-[1.82]">
              {playbook.diagnosis}
            </p>
          </div>
        )}
      </section>

      {/* MODULE 2: Interactive Action Plan (shadcn AI Elements Plan) */}
      {playbook.actionPlan.length > 0 && <Plan steps={playbook.actionPlan} />}

      {/* MODULE 3: Ready-to-Send Communication Scripts */}
      {playbook.scripts.length > 0 && activeScript && (
        <section
          aria-label="可直接使用的沟通话术"
          className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col gap-5 glass-enter"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/12 border border-sky-600/20 dark:bg-sky-400/12 dark:border-sky-400/25 flex items-center justify-center text-sky-600 dark:text-sky-300 shrink-0">
                <MessageSquareQuote className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">可直接落地的参考话术</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">已按不同沟通场景备好版本，按需微调即可发出</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyScript(activeScript.id, activeScript.content)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500/12 text-sky-700 border border-sky-600/25 hover:bg-sky-500/20 dark:bg-sky-400/16 dark:text-sky-200 dark:border-sky-400/35 dark:hover:bg-sky-400/25 transition-all cursor-pointer"
            >
              {copiedScriptId === activeScript.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                  <span>已复制这段话术</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>一键复制话术</span>
                </>
              )}
            </button>
          </div>

          {/* Scenario tabs when multiple scripts exist */}
          {playbook.scripts.length > 1 && (
            <div role="tablist" aria-label="选择话术场景" className="glass-tablist">
              {playbook.scripts.map((sc, idx) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  id={`${tabBaseId}-tab-${idx}`}
                  aria-selected={safeScriptIdx === idx}
                  onClick={() => setActiveScriptIdx(idx)}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          )}

          {/* Active script glass body */}
          <div
            role="tabpanel"
            aria-labelledby={
              playbook.scripts.length > 1 ? `${tabBaseId}-tab-${safeScriptIdx}` : undefined
            }
            className="flex flex-col gap-4"
          >
            <div className="rounded-xl bg-slate-900/[0.035] border border-slate-900/10 border-l-[3px] border-l-sky-500 dark:bg-slate-950/55 dark:border-white/12 dark:border-l-sky-400 p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-sky-700 dark:text-sky-300">{activeScript.label}</span>
                <Badge variant="default" className="text-[11px]">
                  语气：{activeScript.tone}
                </Badge>
              </div>
              <p className="text-[15px] text-slate-900 dark:text-slate-50 leading-[1.85] whitespace-pre-wrap">
                “{activeScript.content}”
              </p>
            </div>

            {activeScript.whyItWorks && (
              <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-slate-900/[0.035] border border-slate-900/[0.08] text-xs text-slate-700 dark:bg-white/[0.035] dark:border-white/[0.08] dark:text-slate-300 leading-relaxed">
                <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">生效逻辑：</span>
                  {activeScript.whyItWorks}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* MODULE 4: Do's & Don'ts Pitfalls Contrast Bento */}
      {(playbook.pitfalls.doList.length > 0 || playbook.pitfalls.dontList.length > 0) && (
        <section
          aria-label="加分动作与避坑红线"
          className={cn(
            'grid grid-cols-1 gap-4 glass-enter',
            !compact && 'md:grid-cols-2',
          )}
        >
          {playbook.pitfalls.doList.length > 0 && (
            <div className="glass-emerald rounded-2xl p-5 flex flex-col gap-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>加分动作（推荐坚持）</span>
              </div>
              <ul className="flex flex-col gap-2.5">
                {playbook.pitfalls.doList.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {playbook.pitfalls.dontList.length > 0 && (
            <div className="glass-rose rounded-2xl p-5 flex flex-col gap-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>避坑红线（切忌踩雷）</span>
              </div>
              <ul className="flex flex-col gap-2.5">
                {playbook.pitfalls.dontList.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="mt-1 w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* MODULE 5: One-Click Contextual Follow-up Suggestions */}
      {!isStreaming && onSelectFollowUp && playbook.followUps.length > 0 && (
        <Suggestions
          items={playbook.followUps}
          onSelect={onSelectFollowUp}
          disabled={disableFollowUps}
        />
      )}
    </div>
  );
}
