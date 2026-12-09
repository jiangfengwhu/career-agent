import { useId, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Columns2,
  Copy,
  Layers,
  RefreshCw,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { BotAvatar } from 'bot-avatars';
import { BorderBeam } from 'border-beam';
import type { ChatMessage } from '@/types/agent';
import { formatPlaybookAsMarkdown } from '@/services/playbookParser';
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
} from '@/components/ai-elements/message';
import { Loader } from '@/components/ai-elements/loader';
import { Shimmer } from '@/components/ai-elements/shimmer';
import {
  AgentExecutionTimeline,
  StreamingModuleStatus,
} from '@/components/chat/AgentExecutionTimeline';
import { PlaybookBoard } from '@/components/chat/PlaybookBoard';
import { MarkdownContent } from '@/components/ui/markdown-content';
import { Badge } from '@/components/ui/badge';

interface ChatMessageItemProps {
  message: ChatMessage;
  reducedMotion: boolean;
  resolvedTheme: 'light' | 'dark';
  devMode: boolean;
  isBusy: boolean;
  onInspectTrace: (traceId: string) => void;
  onCompareBaseline?: (messageId: string) => void;
  onSelectFollowUp?: (prompt: string) => void;
  onRetry?: () => void;
}

function formatSec(ms?: number): string | null {
  if (!ms || ms <= 0) return null;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function ChatMessageItem({
  message,
  reducedMotion,
  resolvedTheme,
  devMode,
  isBusy,
  onInspectTrace,
  onCompareBaseline,
  onSelectFollowUp,
  onRetry,
}: ChatMessageItemProps) {
  const isDark = resolvedTheme === 'dark';
  const [copiedTarget, setCopiedTarget] = useState<'main' | 'baseline' | null>(null);
  const [mobileTab, setMobileTab] = useState<'enhanced' | 'baseline'>('enhanced');
  const tabEnhancedId = useId();
  const tabBaselineId = useId();

  if (message.role === 'user') {
    return (
      <Message from="user">
        <MessageContent from="user">{message.content}</MessageContent>
      </Message>
    );
  }

  const isStreaming = message.status === 'streaming';
  const hasComparison = Boolean(message.baseline);

  const copyText = async (target: 'main' | 'baseline', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 1600);
    } catch {
      // ignore
    }
  };

  const mainCopyPayload = message.playbook
    ? formatPlaybookAsMarkdown(message.playbook)
    : message.content;

  const isRawJsonStarting =
    isStreaming && !message.playbook && message.content.trim().startsWith('{');

  const renderMainBody = (compact = false) => {
    if (message.status === 'error') {
      return (
        <div role="alert" className="glass-rose rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex flex-col gap-1">
              <div className="font-semibold">本次方案生成中断</div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {message.errorText || '请检查模型连接或网络状态后重试。'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onRetry && (
              <MessageAction onClick={onRetry}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                重新尝试
              </MessageAction>
            )}
            {devMode && message.traceId && (
              <MessageAction
                onClick={() => onInspectTrace(message.traceId!)}
                className="text-sky-700 border-sky-600/30 dark:text-sky-300 dark:border-sky-400/30"
              >
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                查看错误日志
              </MessageAction>
            )}
          </div>
        </div>
      );
    }

    if (message.playbook) {
      return (
        <div className="flex flex-col gap-4">
          <PlaybookBoard
            playbook={message.playbook}
            isStreaming={isStreaming}
            onSelectFollowUp={onSelectFollowUp}
            disableFollowUps={isBusy}
            compact={compact}
          />
          {isStreaming && (
            <StreamingModuleStatus
              playbook={message.playbook}
              phaseLabel={message.phaseLabel}
              startedAt={message.createdAt}
            />
          )}
        </div>
      );
    }

    // While waiting for first JSON fields, ChainOfThought already renders the live Multi-Stage Working Console (no ugly skeleton!)
    if (isRawJsonStarting || (isStreaming && !message.content)) {
      return null;
    }

    if (message.content) {
      return (
        <div className="glass-panel rounded-2xl p-5 sm:p-6">
          <MarkdownContent content={message.content} />
        </div>
      );
    }

    return null;
  };

  /* ------------------------------------------------------------------------
     SIDE-BY-SIDE A/B COMPARISON VIEW (Visible when comparison data exists)
     ------------------------------------------------------------------------ */
  if (hasComparison && message.baseline) {
    const base = message.baseline;
    const baseStreaming = base.status === 'streaming';

    // Note: Outer column uses translucent surface WITHOUT nested backdrop-filter so child glass cards never produce Chromium seams!
    const enhancedColumn = (
      <BorderBeam
        size="md"
        colorVariant="ocean"
        theme={resolvedTheme}
        borderRadius={20}
        active={!reducedMotion && isStreaming}
        duration={2.4}
        strength={0.85}
        glowSize={0.8}
        className="h-full"
      >
        <div className="h-full rounded-[20px] bg-white/55 border border-sky-600/22 dark:bg-slate-950/45 dark:border-sky-400/25 overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-900/10 bg-sky-500/[0.07] dark:border-white/10 dark:bg-sky-400/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                职策结构化方案
              </span>
              <Badge variant="accent" className="text-[10px] py-0.5 px-2">
                注入专项语料
              </Badge>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {formatSec(message.latencyMs) && <span>{formatSec(message.latencyMs)}</span>}
              {!isStreaming && mainCopyPayload && (
                <button
                  type="button"
                  onClick={() => void copyText('main', mainCopyPayload)}
                  aria-label="复制完整增强方案"
                  className="p-1.5 rounded-lg hover:bg-slate-900/10 text-slate-600 hover:text-slate-950 dark:hover:bg-white/10 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                >
                  {copiedTarget === 'main' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5 flex-1 flex flex-col gap-4">
            <AgentExecutionTimeline
              phase={message.phase ?? (isStreaming ? 'composing' : 'done')}
              phaseLabel={message.phaseLabel}
              usedCorpus={message.usedCorpus}
              frameworkCount={message.frameworkCount}
              primaryDomain={message.primaryDomain}
              playbook={message.playbook}
              startedAt={message.createdAt}
              latencyMs={message.latencyMs}
            />
            {renderMainBody(true)}
          </div>
        </div>
      </BorderBeam>
    );

    const baselineColumn = (
      <div className="h-full glass-panel rounded-[20px] overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-900/10 bg-slate-900/[0.03] dark:border-white/10 dark:bg-white/[0.03] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              通用裸模型回答
            </span>
            <Badge variant="outline" className="text-[10px] py-0.5 px-2">
              无语料对照
            </Badge>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {formatSec(base.latencyMs) && <span>{formatSec(base.latencyMs)}</span>}
            {!baseStreaming && base.content && (
              <button
                type="button"
                onClick={() => void copyText('baseline', base.content)}
                aria-label="复制裸模型回答"
                className="p-1.5 rounded-lg hover:bg-slate-900/10 text-slate-600 hover:text-slate-950 dark:hover:bg-white/10 dark:text-slate-300 dark:hover:text-white cursor-pointer"
              >
                {copiedTarget === 'baseline' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 flex-1 flex flex-col gap-4">
          {baseStreaming && !base.content && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2.5 self-start px-3.5 py-2 rounded-full bg-slate-900/[0.05] border border-slate-900/10 dark:bg-white/[0.05] dark:border-white/10 text-xs"
            >
              <Loader size={14} className="text-sky-600 dark:text-sky-300" />
              <Shimmer className="font-medium">无语料裸模型正在作答…</Shimmer>
            </div>
          )}

          {base.status === 'error' ? (
            <div role="alert" className="glass-rose rounded-xl p-4 text-xs text-rose-800 dark:text-rose-200">
              对照组请求失败：{base.errorText}
            </div>
          ) : base.content ? (
            <MarkdownContent content={base.content} />
          ) : null}
        </div>
      </div>
    );

    return (
      <Message from="assistant">
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5">
            <BotAvatar
              type="clover"
              shading="plastic"
              size={30}
              theme={resolvedTheme}
              color={isDark ? '#38bdf8' : '#0284c7'}
              state={isStreaming || baseStreaming ? 'working' : 'default'}
              paused={reducedMotion}
              interactive={false}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">A/B 效果对比</span>
            {message.isDemo && (
              <Badge variant="outline" className="text-[10px]">
                体验模式
              </Badge>
            )}
          </div>

          {devMode && message.traceId && (
            <MessageAction
              onClick={() => onInspectTrace(message.traceId!)}
              className="font-mono text-sky-700 border-sky-600/25 dark:text-sky-300 dark:border-sky-400/25"
            >
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              执行日志
            </MessageAction>
          )}
        </div>

        {/* Mobile accessible tabs */}
        <div className="lg:hidden flex flex-col gap-4">
          <div role="tablist" aria-label="切换对比结果" className="glass-tablist">
            <button
              type="button"
              role="tab"
              id={tabEnhancedId}
              aria-selected={mobileTab === 'enhanced'}
              onClick={() => setMobileTab('enhanced')}
            >
              职策结构化方案（注入语料）
            </button>
            <button
              type="button"
              role="tab"
              id={tabBaselineId}
              aria-selected={mobileTab === 'baseline'}
              onClick={() => setMobileTab('baseline')}
            >
              通用裸模型（无语料）
            </button>
          </div>
          <div role="tabpanel" aria-labelledby={tabEnhancedId} hidden={mobileTab !== 'enhanced'}>
            {enhancedColumn}
          </div>
          <div role="tabpanel" aria-labelledby={tabBaselineId} hidden={mobileTab !== 'baseline'}>
            {baselineColumn}
          </div>
        </div>

        {/* Desktop side-by-side */}
        <div className="hidden lg:grid lg:grid-cols-2 gap-5 items-stretch">
          {enhancedColumn}
          {baselineColumn}
        </div>
      </Message>
    );
  }

  /* ------------------------------------------------------------------------
     STANDARD SINGLE STRUCTURED PLAYBOOK VIEW
     ------------------------------------------------------------------------ */
  return (
    <Message from="assistant">
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <BotAvatar
            type="clover"
            shading="plastic"
            size={32}
            theme={resolvedTheme}
            color={isDark ? '#38bdf8' : '#0284c7'}
            state={isStreaming ? 'working' : 'default'}
            paused={reducedMotion}
            interactive={!reducedMotion}
            aria-hidden="true"
          />
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">职策顾问</span>
          {message.isDemo && (
            <Badge variant="outline" className="text-[10px]">
              离线体验
            </Badge>
          )}
          {message.status === 'aborted' && (
            <Badge variant="warning" className="text-[10px]">
              已停止
            </Badge>
          )}
          {formatSec(message.latencyMs) && !isStreaming && (
            <span className="text-[11px] font-mono text-slate-500">
              {formatSec(message.latencyMs)}
            </span>
          )}
        </div>
      </div>

      <MessageContent from="assistant">
        <AgentExecutionTimeline
          phase={message.phase ?? (isStreaming ? 'composing' : 'done')}
          phaseLabel={message.phaseLabel}
          usedCorpus={message.usedCorpus}
          frameworkCount={message.frameworkCount}
          primaryDomain={message.primaryDomain}
          playbook={message.playbook}
          startedAt={message.createdAt}
          latencyMs={message.latencyMs}
        />

        {renderMainBody(false)}
      </MessageContent>

      {!isStreaming && message.status !== 'error' && mainCopyPayload && (
        <MessageActions>
          <MessageAction onClick={() => void copyText('main', mainCopyPayload)}>
            {copiedTarget === 'main' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                <span>已复制完整方案</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>复制完整方案</span>
              </>
            )}
          </MessageAction>

          {/* Retroactive A/B compare button strictly gated behind Dev Mode */}
          {devMode && message.usedCorpus !== false && onCompareBaseline && (
            <MessageAction
              disabled={isBusy}
              onClick={() => onCompareBaseline(message.id)}
              className="text-sky-700 border-sky-600/25 bg-sky-500/[0.08] hover:bg-sky-500/[0.15] dark:text-sky-200 dark:border-sky-400/25 dark:bg-sky-400/[0.08] dark:hover:bg-sky-400/[0.16]"
            >
              <Columns2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
              <span>对照无语料裸模型</span>
            </MessageAction>
          )}

          {devMode && message.traceId && (
            <MessageAction
              onClick={() => onInspectTrace(message.traceId!)}
              className="font-mono text-sky-700 border-sky-600/25 dark:text-sky-300 dark:border-sky-400/25"
            >
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>执行日志</span>
            </MessageAction>
          )}
        </MessageActions>
      )}
    </Message>
  );
}
