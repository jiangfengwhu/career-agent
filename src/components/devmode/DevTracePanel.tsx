import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Columns2,
  Copy,
  Cpu,
  Download,
  Layers,
  Loader2,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { AgentRunTrace, TraceStep } from '@/types/agent';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface DevTracePanelProps {
  traces: AgentRunTrace[];
  selectedTraceId: string | null;
  onSelectTrace: (traceId: string) => void;
  onClearTraces: () => void;
  onClose?: () => void;
  isModal?: boolean;
}

function formatMs(ms?: number): string {
  if (ms === undefined) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function StatusIcon({ status }: { status: TraceStep['status'] }) {
  if (status === 'running') {
    return <Loader2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 animate-spin shrink-0" aria-hidden="true" />;
  }
  if (status === 'success') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />;
  }
  if (status === 'warning') {
    return <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />;
  }
  return <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />;
}

export function DevTracePanel({
  traces,
  selectedTraceId,
  onSelectTrace,
  onClearTraces,
  onClose,
  isModal = false,
}: DevTracePanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const activeTrace = traces.find((t) => t.runId === selectedTraceId) ?? traces[0] ?? null;

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    if (!activeTrace) return;
    const blob = new Blob([JSON.stringify(activeTrace, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zhice-trace-${activeTrace.runId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full min-h-0 text-slate-900 dark:text-slate-100">
      {!isModal && (
        <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-mono font-semibold tracking-tight truncate">
              Agent Execution Trace
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {traces.length > 0 && (
              <Button variant="ghost" size="icon-sm" onClick={onClearTraces} aria-label="清空日志">
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            )}
            {onClose && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onClose}
                aria-label="收起日志面板"
                className="rounded-full"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      )}

      {traces.length > 0 && (
        <div className="px-4 py-3 border-b border-slate-900/10 bg-slate-900/[0.02] dark:border-white/10 dark:bg-white/[0.02] flex items-center gap-2.5 shrink-0">
          <label htmlFor="dev-run-select" className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
            Run
          </label>
          <select
            id="dev-run-select"
            value={activeTrace?.runId ?? ''}
            onChange={(e) => onSelectTrace(e.target.value)}
            className="flex-1 min-w-0 rounded-lg px-3 py-1.5 text-xs font-mono glass-input"
          >
            {traces.map((t, idx) => (
              <option key={t.runId} value={t.runId} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                #{traces.length - idx} [{t.decisionEngine}] {t.userQuery.slice(0, 22)} (
                {formatMs(t.totalDurationMs)})
              </option>
            ))}
          </select>
          {isModal && (
            <Button variant="ghost" size="icon-sm" onClick={onClearTraces} aria-label="清空日志">
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto glass-scroll p-4 flex flex-col gap-4 min-h-0">
        {!activeTrace ? (
          <div className="py-12 px-5 text-center rounded-2xl border border-dashed border-slate-900/15 dark:border-white/15 flex flex-col items-center gap-2.5">
            <Activity className="w-5 h-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">暂无执行日志</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              发问后此处实时透视 gemini-decision-1 选章打分矩阵、内部语料注入明细（对终端用户已脱敏）及双路对比耗时与 Token 数据。
            </p>
          </div>
        ) : (
          <>
            {/* Overview KPI card */}
            <div className="glass-card rounded-2xl p-4 flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant={
                      activeTrace.status === 'success'
                        ? 'success'
                        : activeTrace.status === 'error'
                          ? 'error'
                          : activeTrace.status === 'running'
                            ? 'accent'
                            : 'warning'
                    }
                    className="font-mono text-[10px] uppercase"
                  >
                    {activeTrace.status}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {activeTrace.decisionEngine}
                  </Badge>
                  {activeTrace.compareMode && (
                    <Badge variant="accent" className="font-mono text-[10px]">
                      <Columns2 className="w-3 h-3" aria-hidden="true" />
                      A/B
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyText('full-trace', JSON.stringify(activeTrace, null, 2))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-slate-900/[0.05] border border-slate-900/12 hover:bg-slate-900/[0.10] dark:bg-white/[0.06] dark:border-white/12 dark:hover:bg-white/[0.12] cursor-pointer"
                  >
                    {copiedId === 'full-trace' ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    aria-label="导出日志 JSON"
                    className="inline-flex items-center p-1.5 rounded-lg bg-slate-900/[0.05] border border-slate-900/12 hover:bg-slate-900/[0.10] dark:bg-white/[0.06] dark:border-white/12 dark:hover:bg-white/[0.12] cursor-pointer"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/50 dark:border-white/10 p-3 flex flex-col gap-1">
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" aria-hidden="true" /> 总耗时
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-950 dark:text-white">
                    {formatMs(activeTrace.totalDurationMs)}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/50 dark:border-white/10 p-3 flex flex-col gap-1">
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Layers className="w-3 h-3" aria-hidden="true" /> 内部注入
                  </span>
                  <span className="text-xs font-mono font-semibold text-sky-700 dark:text-sky-300">
                    {activeTrace.selectedChapters.length}章 · {activeTrace.injectedChars.toLocaleString()}字
                  </span>
                </div>
                <div className="rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/50 dark:border-white/10 p-3 flex flex-col gap-1">
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Cpu className="w-3 h-3" aria-hidden="true" /> 增强 Tokens
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-950 dark:text-white">
                    {activeTrace.totalUsage.totalTokens.toLocaleString()}
                    {activeTrace.totalUsage.estimated ? ' 估' : ''}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/50 dark:border-white/10 p-3 flex flex-col gap-1">
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Columns2 className="w-3 h-3" aria-hidden="true" /> 基线 Tokens
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {activeTrace.baselineUsage
                      ? activeTrace.baselineUsage.totalTokens.toLocaleString()
                      : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Step-by-step expandable traces */}
            <div className="flex flex-col gap-3">
              {activeTrace.steps.map((step) => (
                <details
                  key={step.id}
                  className="glass-details glass-card rounded-2xl overflow-hidden"
                  open={
                    step.kind === 'decision_api' ||
                    step.kind === 'router_llm' ||
                    step.kind === 'error'
                  }
                >
                  <summary className="px-4 py-3 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.04] transition-colors">
                    <StatusIcon status={step.status} />
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {String(step.index).padStart(2, '0')} · {step.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {formatMs(step.durationMs)}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{step.summary}</span>
                    </div>
                  </summary>

                  <div className="px-4 pb-4 pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-col gap-3 text-[11px] font-mono">
                    {step.decision && (
                      <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/50 dark:border-white/10">
                          <div className="truncate">
                            <span className="text-slate-500">Model: </span>
                            <span className="text-sky-700 dark:text-sky-300">{step.decision.model}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Threshold: </span>
                            <span>{Math.round(step.decision.threshold * 100)}%</span>
                          </div>
                          {step.decision.needKnowledge && (
                            <div>
                              <span className="text-slate-500">Need: </span>
                              <span>
                                {(step.decision.needKnowledge.probability * 100).toFixed(1)}%
                              </span>
                            </div>
                          )}
                          {step.decision.primaryDomain && (
                            <div className="truncate">
                              <span className="text-slate-500">Domain: </span>
                              <span>{step.decision.primaryDomain.choice}</span>
                            </div>
                          )}
                          {step.decision.usage && (
                            <div className="col-span-2">
                              <span className="text-slate-500">Tokens: </span>
                              <span>
                                {step.decision.usage.promptTokens} in / {step.decision.usage.completionTokens} out
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 max-h-64 overflow-y-auto glass-scroll pr-1">
                          {step.decision.scores.map((sc) => {
                            const pct = Math.round(sc.probability * 100);
                            return (
                              <div
                                key={sc.questionKey}
                                className={cn(
                                  'p-2.5 rounded-xl border flex flex-col gap-1.5',
                                  sc.selected
                                    ? 'bg-sky-500/10 border-sky-600/30 dark:bg-sky-400/12 dark:border-sky-400/35'
                                    : 'bg-slate-900/[0.03] border-slate-900/8 dark:bg-slate-950/40 dark:border-white/8',
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-sans text-[11px] font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {sc.selected ? '✓ ' : ''}《{sc.bookTitle}》· {sc.chapterTitle}
                                  </span>
                                  <span
                                    className={cn(
                                      'font-semibold shrink-0',
                                      sc.selected ? 'text-sky-700 dark:text-sky-300' : 'text-slate-500 dark:text-slate-400',
                                    )}
                                  >
                                    {pct}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                                  <div
                                    className={cn(
                                      'h-full rounded-full',
                                      sc.selected ? 'bg-sky-500 dark:bg-sky-400' : 'bg-slate-400/60 dark:bg-slate-500/60',
                                    )}
                                    style={{ width: `${Math.max(2, pct)}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                  <span>{sc.bookId}/{sc.chapterId}</span>
                                  <span>conf {(sc.confidence * 100).toFixed(0)}%</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {step.metadata && (
                      <pre className="p-3 rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/60 dark:border-white/10 overflow-x-auto max-h-48 whitespace-pre-wrap break-all">
                        {JSON.stringify(step.metadata, null, 2)}
                      </pre>
                    )}

                    {step.chaptersLoaded && step.chaptersLoaded.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {step.chaptersLoaded.map((ch) => (
                          <div
                            key={`${ch.bookId}/${ch.chapterId}`}
                            className="p-3 rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/55 dark:border-white/10 flex flex-col gap-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                                《{ch.bookTitle}》· {ch.chapterTitle}
                              </span>
                              <span className="text-[10px] text-sky-700 dark:text-sky-300">
                                {ch.source} · {ch.loadMs}ms · {ch.charCount}字
                              </span>
                            </div>
                            <p className="text-[11px] font-sans text-slate-600 dark:text-slate-400 leading-relaxed">
                              {ch.excerpt}…
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {step.llm && (
                      <div className="flex flex-col gap-2.5">
                        <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-900/[0.04] border border-slate-900/10 dark:bg-slate-950/50 dark:border-white/10">
                          <div className="truncate">
                            <span className="text-slate-500">Model: </span>
                            <span className="text-sky-700 dark:text-sky-300">{step.llm.model}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Branch: </span>
                            <span>{step.llm.branch ?? 'enhanced'}</span>
                          </div>
                          <div className="col-span-2 truncate">
                            <span className="text-slate-500">Endpoint: </span>
                            <span>{step.llm.endpoint}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Tokens: </span>
                            <span>
                              {step.llm.usage
                                ? `${step.llm.usage.promptTokens} in / ${step.llm.usage.completionTokens} out`
                                : '—'}
                            </span>
                          </div>
                          {step.llm.ttftMs !== undefined && (
                            <div>
                              <span className="text-slate-500">TTFT: </span>
                              <span>
                                {step.llm.ttftMs}ms ({step.llm.charsPerSec ?? 0}字/s)
                              </span>
                            </div>
                          )}
                        </div>

                        <details className="glass-details rounded-xl border border-slate-900/10 bg-slate-900/[0.03] dark:border-white/10 dark:bg-slate-950/45">
                          <summary className="px-3 py-2 text-[11px]">
                            <span>Messages ({step.llm.messages.length})</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                void copyText(
                                  `msg-${step.id}`,
                                  JSON.stringify(step.llm?.messages, null, 2),
                                );
                              }}
                              className="ml-auto px-2 py-0.5 rounded-md bg-slate-900/[0.06] border border-slate-900/12 dark:bg-white/[0.06] dark:border-white/12 text-[10px] cursor-pointer"
                            >
                              {copiedId === `msg-${step.id}` ? '已复制' : '复制'}
                            </button>
                          </summary>
                          <div className="p-3 border-t border-slate-900/10 dark:border-white/10 flex flex-col gap-2.5">
                            {step.llm.messages.map((m, i) => (
                              <div key={i} className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                  <Badge variant="outline" className="text-[10px] py-0 uppercase">
                                    {m.role}
                                  </Badge>
                                  <span className="text-[10px] text-slate-500">
                                    {m.content.length.toLocaleString()} chars
                                  </span>
                                </div>
                                <pre className="p-2.5 rounded-lg bg-slate-900/[0.04] border border-slate-900/8 dark:bg-slate-950/75 dark:border-white/8 max-h-52 overflow-y-auto glass-scroll whitespace-pre-wrap break-words leading-relaxed">
                                  {m.content}
                                </pre>
                              </div>
                            ))}
                          </div>
                        </details>

                        {step.llm.rawResponse && (
                          <details className="glass-details rounded-xl border border-slate-900/10 bg-slate-900/[0.03] dark:border-white/10 dark:bg-slate-950/45">
                            <summary className="px-3 py-2 text-[11px]">
                              Raw Output ({step.llm.rawResponse.length.toLocaleString()} chars)
                            </summary>
                            <pre className="p-3 border-t border-slate-900/10 dark:border-white/10 max-h-52 overflow-y-auto glass-scroll whitespace-pre-wrap break-words leading-relaxed">
                              {step.llm.rawResponse}
                            </pre>
                          </details>
                        )}
                      </div>
                    )}

                    {step.errorDetail && (
                      <div className="p-3 rounded-xl glass-rose flex flex-col gap-1">
                        <div className="text-rose-700 dark:text-rose-300 font-semibold">
                          Error{step.errorDetail.httpStatus ? ` (${step.errorDetail.httpStatus})` : ''}:{' '}
                          {step.errorDetail.message}
                        </div>
                        {step.errorDetail.diagnosis && (
                          <div className="font-sans text-slate-800 dark:text-slate-200">{step.errorDetail.diagnosis}</div>
                        )}
                      </div>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
