import { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Check,
  Compass,
  FileText,
  Layers,
  Sparkles,
  Target,
} from 'lucide-react';
import type { AgentPhase, WorkplacePlaybook } from '@/types/agent';
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtSearchResult,
  ChainOfThoughtSearchResults,
  ChainOfThoughtStep,
} from '@/components/ai-elements/chain-of-thought';
import {
  Reasoning,
  ReasoningTrigger,
} from '@/components/ai-elements/reasoning';
import { Loader } from '@/components/ai-elements/loader';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { cn } from '@/lib/utils';

export interface AgentExecutionTimelineProps {
  phase: AgentPhase;
  phaseLabel?: string;
  usedCorpus?: boolean;
  frameworkCount?: number;
  primaryDomain?: string;
  playbook?: WorkplacePlaybook | null;
  startedAt?: number;
  latencyMs?: number;
}

const STAGE_ORDER: Record<AgentPhase, number> = {
  idle: -1,
  preparing: 0,
  routing: 1,
  reading: 2,
  composing: 3,
  done: 4,
  error: 4,
  aborted: 4,
};

export function getStreamingSubStage(
  playbook: WorkplacePlaybook | null | undefined,
  fallback?: string,
): string {
  if (!playbook) return fallback || '正在构建结构化破局方案…';
  if (playbook.mode === 'chat') return '正在整理回复…';
  if (playbook.actionPlan.length === 0) return '正在编排分步破局行动路线图…';
  if (playbook.scripts.length === 0) return '正在打磨可直接复制的场景逐字话术…';
  if (playbook.pitfalls.doList.length === 0 && playbook.pitfalls.dontList.length === 0) {
    return '正在提炼加分动作与避坑红线…';
  }
  return '正在收尾并生成后续追问演练方向…';
}

function useElapsedSeconds(active: boolean, startedAt?: number, finalLatencyMs?: number): string {
  const [elapsedMs, setElapsedMs] = useState<number>(() => finalLatencyMs ?? 0);

  useEffect(() => {
    if (!active) {
      if (finalLatencyMs && finalLatencyMs > 0) {
        setElapsedMs(finalLatencyMs);
      }
      return;
    }
    const base = startedAt ?? Date.now();
    const tick = () => setElapsedMs(Math.max(0, Date.now() - base));
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [active, startedAt, finalLatencyMs]);

  if (!active && (!finalLatencyMs || finalLatencyMs <= 0)) {
    return '';
  }
  return `${(elapsedMs / 1000).toFixed(1)}s`;
}

function resolveStepStatus(
  stepIdx: number,
  currentIdx: number,
  isActive: boolean,
  isDone: boolean,
): 'complete' | 'active' | 'pending' {
  if (isDone) return 'complete';
  if (currentIdx > stepIdx) return 'complete';
  if (currentIdx === stepIdx && isActive) return 'active';
  return 'pending';
}

/**
 * Composes official shadcn/ui AI Elements (<ChainOfThought>, <Reasoning>, <Shimmer>, <Loader>)
 * to present the real-time multi-stage Agent execution process with strictly desensitized signals.
 */
export function AgentExecutionTimeline({
  phase,
  phaseLabel,
  usedCorpus,
  frameworkCount = 0,
  primaryDomain,
  playbook,
  startedAt,
  latencyMs,
}: AgentExecutionTimelineProps) {
  const isActive =
    phase === 'preparing' ||
    phase === 'routing' ||
    phase === 'reading' ||
    phase === 'composing';
  const isDone = phase === 'done';
  const hasPlaybook = Boolean(playbook);

  const [isOpen, setIsOpen] = useState<boolean>(isActive && !hasPlaybook);
  const userToggledRef = useRef(false);

  const elapsed = useElapsedSeconds(isActive, startedAt, latencyMs);
  const currentIdx = STAGE_ORDER[phase] ?? 0;

  // Keep open while initial stages run; smoothly auto-collapse once playbook cards stream in or finish
  useEffect(() => {
    if (userToggledRef.current) return;

    if (isActive && !hasPlaybook) {
      setIsOpen(true);
      return;
    }

    if (hasPlaybook || !isActive) {
      const delay = isDone ? 650 : 350;
      const timer = setTimeout(() => {
        if (!userToggledRef.current) {
          setIsOpen(false);
        }
      }, delay);
      return () => clearTimeout(timer);
    }
  }, [isActive, hasPlaybook, isDone]);

  const handleOpenChange = (next: boolean) => {
    userToggledRef.current = true;
    setIsOpen(next);
  };

  // Bare / ungrounded model path -> uses shadcn AI Elements <Reasoning>
  if (usedCorpus === false) {
    return (
      <Reasoning
        isStreaming={isActive}
        startedAt={startedAt}
        duration={!isActive && latencyMs ? latencyMs / 1000 : undefined}
        className="glass-enter"
      >
        <ReasoningTrigger
          collapsible={false}
          streamingLabel={phaseLabel || '通用裸模型正在直接生成回答…'}
          completedLabel="通用裸模型直出 · 未注入专项语料"
          trailing={
            !isActive ? (
              <Layers className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            ) : undefined
          }
        />
      </Reasoning>
    );
  }

  const domainTag =
    primaryDomain && primaryDomain !== '通用职场咨询' ? primaryDomain : undefined;

  const activeHeaderText = hasPlaybook
    ? getStreamingSubStage(playbook, phaseLabel)
    : phaseLabel || '正在分析你的职场局势…';

  const completedHeaderText =
    phase === 'error'
      ? '执行流程中途受阻'
      : phase === 'aborted'
        ? '已手动停止本次推演'
        : frameworkCount > 0
          ? `已完成 4 步专项推演 · 融合 ${frameworkCount} 项职场决策框架${domainTag ? ` · ${domainTag}` : ''}`
          : '已完成 4 步职场局势推演';

  const step1Status = resolveStepStatus(0, currentIdx, isActive, isDone);
  const step2Status = resolveStepStatus(1, currentIdx, isActive, isDone);
  const step3Status = resolveStepStatus(2, currentIdx, isActive, isDone);
  const step4Status = resolveStepStatus(3, currentIdx, isActive, isDone);

  const showStrategyTags =
    (step2Status === 'complete' || isDone) && (frameworkCount > 0 || Boolean(domainTag));

  const playbookModules: Array<{ label: string; ready: boolean }> =
    playbook && playbook.mode === 'playbook'
      ? [
          { label: '核心判断', ready: Boolean(playbook.coreVerdict) },
          { label: '行动路线', ready: playbook.actionPlan.length > 0 },
          { label: '场景话术', ready: playbook.scripts.length > 0 },
          {
            label: '避坑红线',
            ready:
              playbook.pitfalls.doList.length > 0 || playbook.pitfalls.dontList.length > 0,
          },
        ]
      : [];

  return (
    <ChainOfThought
      open={isOpen}
      onOpenChange={handleOpenChange}
      className={cn(
        'glass-enter',
        isActive
          ? 'border-sky-500/35 dark:border-sky-400/30'
          : 'border-slate-900/10 dark:border-white/10',
      )}
    >
      <ChainOfThoughtHeader
        icon={isDone ? Sparkles : Brain}
        isStreaming={isActive}
        trailing={
          elapsed ? (
            <span
              className={cn(
                'font-mono text-[11px] tabular-nums px-2 py-0.5 rounded-full border',
                isActive
                  ? 'bg-sky-500/12 border-sky-600/25 text-sky-700 dark:bg-sky-400/12 dark:border-sky-400/25 dark:text-sky-200'
                  : 'bg-slate-900/[0.04] border-slate-900/10 text-slate-600 dark:bg-white/[0.04] dark:border-white/10 dark:text-slate-400',
              )}
            >
              {elapsed}
            </span>
          ) : null
        }
      >
        {isActive ? activeHeaderText : completedHeaderText}
      </ChainOfThoughtHeader>

      <ChainOfThoughtContent>
        <ChainOfThoughtStep
          icon={Compass}
          label="拆解职场局势"
          description="梳理核心矛盾、涉及角色立场与你最在意的结果"
          status={step1Status}
        />

        <ChainOfThoughtStep
          icon={Target}
          label="匹配专项决策策略"
          description="结合你的真实处境，动态检索并筛选最契合的职场决策框架"
          status={step2Status}
        >
          {showStrategyTags && (
            <ChainOfThoughtSearchResults>
              {frameworkCount > 0 && (
                <ChainOfThoughtSearchResult>
                  <Sparkles className="w-3 h-3 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                  <span>已融合 {frameworkCount} 项职场专项框架</span>
                </ChainOfThoughtSearchResult>
              )}
              {domainTag && (
                <ChainOfThoughtSearchResult>{domainTag}</ChainOfThoughtSearchResult>
              )}
            </ChainOfThoughtSearchResults>
          )}
        </ChainOfThoughtStep>

        <ChainOfThoughtStep
          icon={Layers}
          label="深度推演博弈路径"
          description="结合组织现实约束推演沟通分寸、筹码结构与潜在雷区"
          status={step3Status}
        />

        <ChainOfThoughtStep
          icon={FileText}
          label="编排结构化破局方案"
          description={
            step4Status === 'active'
              ? getStreamingSubStage(playbook, phaseLabel)
              : '整合核心定性、分步行动路线、可直接复制的话术与避坑红线'
          }
          status={step4Status}
        >
          {playbookModules.length > 0 && (
            <ChainOfThoughtSearchResults>
              {playbookModules.map((mod) => (
                <ChainOfThoughtSearchResult
                  key={mod.label}
                  className={cn(
                    mod.ready
                      ? 'bg-emerald-500/10 border-emerald-600/25 text-emerald-700 dark:bg-emerald-400/10 dark:border-emerald-400/25 dark:text-emerald-200'
                      : 'bg-slate-900/[0.04] border-slate-900/10 text-slate-500 dark:bg-white/[0.04] dark:border-white/10 dark:text-slate-400',
                  )}
                >
                  {mod.ready ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Loader size={10} className="text-sky-600 dark:text-sky-300" />
                  )}
                  <span>{mod.label}</span>
                </ChainOfThoughtSearchResult>
              ))}
            </ChainOfThoughtSearchResults>
          )}
        </ChainOfThoughtStep>
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}

/**
 * Live bottom progress indicator shown right below emerging Playbook cards while later modules stream in.
 * Built with official shadcn/ui AI Elements <Loader> + <Shimmer>.
 */
export function StreamingModuleStatus({
  playbook,
  phaseLabel,
  startedAt,
}: {
  playbook: WorkplacePlaybook | null | undefined;
  phaseLabel?: string;
  startedAt?: number;
}) {
  const elapsed = useElapsedSeconds(true, startedAt);
  const label = getStreamingSubStage(playbook, phaseLabel);

  return (
    <div
      role="status"
      aria-live="polite"
      className="glass-panel rounded-xl px-4 py-3 border-sky-500/30 dark:border-sky-400/25 flex items-center justify-between gap-3 text-xs glass-enter"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Loader size={15} className="text-sky-600 dark:text-sky-300" />
        <Shimmer className="font-medium truncate">{label}</Shimmer>
      </div>
      <span className="font-mono text-[11px] text-sky-700 dark:text-sky-300/90 tabular-nums shrink-0">
        {elapsed}
      </span>
    </div>
  );
}
