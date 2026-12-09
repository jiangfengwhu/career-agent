import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { AgentRunTrace, ChatMessage, Conversation } from '@/types/agent';
import type { AppSettings, ThemePreference } from '@/types/settings';
import { getInternalBooks } from '@/services/corpusStore';
import { runUngroundedBaseline, runWorkplaceAgent } from '@/services/agentEngine';
import {
  loadConversations,
  loadSettings,
  loadTraces,
  saveConversations,
  saveSettings,
  saveTraces,
} from '@/services/storage';
import { cn } from '@/lib/utils';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { MobileNavDrawer } from '@/components/layout/MobileNavDrawer';
import { SidebarContent } from '@/components/layout/SidebarContent';
import { WelcomeView } from '@/components/chat/WelcomeView';
import { ChatMessageItem } from '@/components/chat/ChatMessageItem';
import {
  Conversation as AiConversation,
  ConversationContent,
} from '@/components/ai-elements/conversation';
import { PromptInput, type ComposerMode } from '@/components/ai-elements/prompt-input';
import { SettingsDialog } from '@/components/settings/SettingsDialog';
import { DevTracePanel } from '@/components/devmode/DevTracePanel';
import { NativeDialog } from '@/components/ui/native-dialog';
import { Button } from '@/components/ui/button';

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function getComposerMode(settings: AppSettings): ComposerMode {
  if (settings.compareMode) return 'compare';
  if (!settings.injectCorpus) return 'bare';
  return 'enhanced';
}

export default function App() {
  const reducedMotion = useReducedMotion();
  const internalBooks = useMemo(() => getInternalBooks(), []);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const { resolvedTheme, isDark } = useTheme(settings.themePreference);
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [traces, setTraces] = useState<AgentRunTrace[]>(() => loadTraces());

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [draftInput, setDraftInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const [desktopRailOpen, setDesktopRailOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [devPanelOpen, setDevPanelOpen] = useState(() => loadSettings().devMode);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [isWideDesktop, setIsWideDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true,
  );

  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;
  const hasMessages = Boolean(activeConversation && activeConversation.messages.length > 0);
  const hasAnyComparison = Boolean(
    activeConversation?.messages.some((m) => Boolean(m.baseline)),
  );

  const hasChatKey = Boolean(settings.apiKey.trim()) || settings.providerId === 'ollama';
  const hasDecisionKey = Boolean(settings.decisionApiKey.trim());
  const needsConfig = !hasChatKey && !settings.demoModeEnabled;
  // When Dev Mode is off, always run flagship corpus-enhanced mode without exposing compare/bare modes
  const composerMode: ComposerMode = settings.devMode ? getComposerMode(settings) : 'enhanced';

  const latestScrollKey = activeConversation
    ? `${activeConversation.id}:${activeConversation.messages.length}:${activeConversation.messages.at(-1)?.content.length ?? 0}:${activeConversation.messages.at(-1)?.baseline?.content.length ?? 0}`
    : 'welcome';

  const showToast = useCallback((text: string) => {
    const id = Date.now();
    setToast({ id, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setIsWideDesktop(e.matches);
    setIsWideDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveTraces(traces);
  }, [traces]);

  useEffect(() => {
    document.title = activeConversation
      ? `${activeConversation.title} · 职策`
      : '职策 · 职场决策顾问';
  }, [activeConversation]);

  /**
   * Direct, reliable state switch fixing the prior flushSync/startViewTransition bug
   * when clicking historical consultation records.
   */
  const selectConversation = useCallback((nextId: string | null) => {
    setActiveConversationId(nextId);
    setMobileNavOpen(false);
    requestAnimationFrame(() => {
      document.getElementById('main-heading')?.focus({ preventScroll: true });
    });
  }, []);

  const handleComposerModeChange = (mode: ComposerMode) => {
    const next: AppSettings = {
      ...settings,
      compareMode: mode === 'compare',
      injectCorpus: mode !== 'bare',
    };
    setSettings(next);
    saveSettings(next);
  };

  const handleThemeChange = (themePreference: ThemePreference) => {
    const next: AppSettings = { ...settings, themePreference };
    setSettings(next);
    saveSettings(next);
  };

  const handleSaveSettings = (next: AppSettings) => {
    const devJustOn = !settings.devMode && next.devMode;
    setSettings(next);
    saveSettings(next);
    if (devJustOn) {
      setDevPanelOpen(true);
      showToast('已开启开发模式，可实时查看 Decision 打分矩阵与日志');
    } else {
      showToast('配置已保存到本地');
    }
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) setActiveConversationId(null);
    showToast('已删除该条记录');
  };

  const updateAssistantMessage = (
    convId: string,
    msgId: string,
    updater: (msg: ChatMessage) => ChatMessage,
  ) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id !== convId
          ? c
          : {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) => (m.id === msgId ? updater(m) : m)),
            },
      ),
    );
  };

  const upsertTrace = (trace: AgentRunTrace) => {
    setSelectedTraceId(trace.runId);
    setTraces((prev) => {
      const idx = prev.findIndex((t) => t.runId === trace.runId);
      if (idx === -1) return [trace, ...prev].slice(0, 25);
      const copy = [...prev];
      copy[idx] = trace;
      return copy;
    });
  };

  const handleSendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isBusy) return;

    const isDemoRun = settings.demoModeEnabled || !hasChatKey;
    const effectiveCompare = settings.devMode && settings.compareMode;
    const effectiveInject = settings.devMode ? settings.injectCorpus || effectiveCompare : true;
    const effectiveSettings: AppSettings = {
      ...settings,
      compareMode: effectiveCompare,
      injectCorpus: effectiveInject,
      demoModeEnabled: isDemoRun,
    };
    const isCompare = effectiveCompare;
    const runStart = Date.now();

    let targetConvId = activeConversationId;
    let priorHistory: ChatMessage[] = [];
    const existingConv = targetConvId
      ? conversations.find((c) => c.id === targetConvId)
      : undefined;

    const userMsg: ChatMessage = {
      id: createId('msg_u'),
      role: 'user',
      content: question,
      createdAt: Date.now(),
      status: 'done',
    };

    const assistantMsgId = createId('msg_a');
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      playbook: null,
      createdAt: Date.now(),
      status: 'streaming',
      phase: 'preparing',
      phaseLabel:
        effectiveInject
          ? '正在拆解你的职场局势…'
          : '正在由通用模型直接回答…',
      isDemo: isDemoRun,
      ...(isCompare
        ? { baseline: { content: '', status: 'streaming' as const } }
        : {}),
    };

    if (!existingConv) {
      targetConvId = createId('conv');
      const shortTitle = question.length > 20 ? `${question.slice(0, 20)}…` : question;
      const newConv: Conversation = {
        id: targetConvId,
        title: shortTitle,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [userMsg, assistantPlaceholder],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(targetConvId);
    } else {
      priorHistory = existingConv.messages;
      const cid = existingConv.id;
      setConversations((prev) =>
        prev.map((c) =>
          c.id !== cid
            ? c
            : {
                ...c,
                updatedAt: Date.now(),
                messages: [...c.messages, userMsg, assistantPlaceholder],
              },
        ),
      );
    }

    setDraftInput('');
    setIsBusy(true);

    const convIdCaptured = targetConvId!;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const finalTrace = await runWorkplaceAgent({
        conversationId: convIdCaptured,
        messageId: assistantMsgId,
        userQuery: question,
        history: priorHistory,
        books: internalBooks,
        settings: effectiveSettings,
        signal: controller.signal,
        callbacks: {
          onPhaseChange: (phase, label) => {
            updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
              ...m,
              phase,
              phaseLabel: label,
            }));
          },
          onStrategyReady: ({ usedCorpus, frameworkCount, primaryDomain }) => {
            updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
              ...m,
              usedCorpus,
              frameworkCount,
              primaryDomain,
            }));
          },
          onContentDelta: (_delta, accumulated, playbook) => {
            updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
              ...m,
              content: accumulated,
              playbook: playbook ?? m.playbook,
            }));
          },
          onBaselineDelta: (_delta, accumulated) => {
            updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
              ...m,
              baseline: {
                ...(m.baseline ?? { content: '', status: 'streaming' }),
                content: accumulated,
              },
            }));
          },
          onBaselineDone: ({ status, latencyMs, ttftMs, errorText }) => {
            updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
              ...m,
              baseline: {
                ...(m.baseline ?? { content: '', status }),
                status,
                latencyMs,
                ttftMs,
                errorText,
              },
            }));
          },
          onTraceUpdate: (traceSnapshot) => {
            upsertTrace(traceSnapshot);
            updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
              ...m,
              traceId: traceSnapshot.runId,
            }));
          },
        },
      });

      updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
        ...m,
        status: finalTrace.status === 'aborted' ? 'aborted' : 'done',
        phase: finalTrace.status === 'aborted' ? 'aborted' : 'done',
        latencyMs: Date.now() - runStart,
        traceId: finalTrace.runId,
      }));
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : '请求未能成功完成，请检查模型接口配置。';
      updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
        ...m,
        status: 'error',
        phase: 'error',
        errorText: m.phase === 'error' && m.phaseLabel ? m.phaseLabel : errText,
      }));
    } finally {
      abortControllerRef.current = null;
      setIsBusy(false);
    }
  };

  const handleCompareBaseline = async (assistantMsgId: string) => {
    if (!activeConversation || isBusy) return;
    const msgIdx = activeConversation.messages.findIndex((m) => m.id === assistantMsgId);
    if (msgIdx <= 0) return;

    const preceding = activeConversation.messages.slice(0, msgIdx);
    const userMsg = [...preceding].reverse().find((m) => m.role === 'user');
    if (!userMsg) return;

    const historyBefore = preceding.slice(0, preceding.lastIndexOf(userMsg));
    const convIdCaptured = activeConversation.id;
    const isDemoRun = settings.demoModeEnabled || !hasChatKey;

    setIsBusy(true);
    updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
      ...m,
      baseline: { content: '', status: 'streaming' },
    }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await runUngroundedBaseline({
        userQuery: userMsg.content,
        history: historyBefore,
        settings: isDemoRun ? { ...settings, demoModeEnabled: true } : settings,
        signal: controller.signal,
        onDelta: (_delta, acc) => {
          updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
            ...m,
            baseline: {
              ...(m.baseline ?? { content: '', status: 'streaming' }),
              content: acc,
            },
          }));
        },
      });

      updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
        ...m,
        baseline: {
          content: res.content,
          status: 'done',
          latencyMs: res.latencyMs,
          ttftMs: res.ttftMs,
        },
      }));

      const targetMsg = activeConversation.messages[msgIdx];
      if (targetMsg.traceId) {
        setTraces((prev) =>
          prev.map((t) =>
            t.runId !== targetMsg.traceId
              ? t
              : {
                  ...t,
                  compareMode: true,
                  baselineUsage: res.usage,
                  steps: [
                    ...t.steps,
                    {
                      id: createId('step'),
                      index: t.steps.length + 1,
                      kind: 'baseline_llm',
                      title: `追加对照 · 无语料裸模型 (${res.model})`,
                      status: 'success',
                      startedAt: Date.now() - res.latencyMs,
                      endedAt: Date.now(),
                      durationMs: res.latencyMs,
                      summary: `TTFT ${res.ttftMs}ms · 耗时 ${res.latencyMs}ms · ${res.usage.totalTokens} tokens`,
                      llm: {
                        branch: 'baseline',
                        endpoint: res.endpoint,
                        model: res.model,
                        temperature: settings.temperature,
                        stream: true,
                        messages: res.messages,
                        rawResponse: res.content,
                        ttftMs: res.ttftMs,
                        chunkCount: res.chunkCount,
                        charsPerSec: res.charsPerSec,
                        usage: res.usage,
                      },
                    },
                  ],
                },
          ),
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
          ...m,
          baseline: { ...(m.baseline ?? { content: '', status: 'aborted' }), status: 'aborted' },
        }));
      } else {
        updateAssistantMessage(convIdCaptured, assistantMsgId, (m) => ({
          ...m,
          baseline: {
            ...(m.baseline ?? { content: '', status: 'error' }),
            status: 'error',
            errorText: err instanceof Error ? err.message : '对照组请求失败',
          },
        }));
      }
    } finally {
      abortControllerRef.current = null;
      setIsBusy(false);
    }
  };

  const handleRetryLast = () => {
    if (!activeConversation || isBusy) return;
    const msgs = activeConversation.messages;
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const lastUserIdx = msgs.lastIndexOf(lastUser);
    setConversations((prev) =>
      prev.map((c) =>
        c.id !== activeConversation.id
          ? c
          : { ...c, messages: c.messages.slice(0, lastUserIdx) },
      ),
    );
    void handleSendQuestion(lastUser.content);
  };

  const sidebarNode = (
    <SidebarContent
      conversations={conversations}
      activeConversationId={activeConversationId}
      hasChatKey={hasChatKey}
      hasDecisionKey={hasDecisionKey}
      demoMode={settings.demoModeEnabled}
      devMode={settings.devMode}
      devPanelOpen={devPanelOpen}
      themePreference={settings.themePreference}
      onThemeChange={handleThemeChange}
      onNewChat={() => selectConversation(null)}
      onSelectConversation={(id) => selectConversation(id)}
      onDeleteConversation={handleDeleteConversation}
      onOpenSettings={() => {
        setMobileNavOpen(false);
        setSettingsOpen(true);
      }}
      onToggleDevDrawer={() => {
        setMobileNavOpen(false);
        setDevPanelOpen((v) => !v);
      }}
    />
  );

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#f4f7fc] text-slate-900 dark:bg-[#05070d] dark:text-slate-50 flex transition-colors duration-300">
      {/* Full-bleed Dual-Mode Optical Glassmorphism Ambient Wallpapers + Soft Blooms */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <img
          src="/glass-bg-light.jpg"
          alt=""
          className={cn(
            'absolute inset-0 w-full h-full object-cover transition-opacity duration-500',
            isDark ? 'opacity-0' : 'opacity-95',
          )}
        />
        <img
          src="/glass-bg-dark.jpg"
          alt=""
          className={cn(
            'absolute inset-0 w-full h-full object-cover transition-opacity duration-500',
            isDark ? 'opacity-90' : 'opacity-0',
          )}
        />
        {/* Ambient optical blooms matching current Light / Dark environment */}
        <div
          className={cn(
            'absolute -top-24 left-[18%] w-[38rem] h-[28rem] rounded-full blur-[120px] transition-opacity duration-500',
            isDark ? 'opacity-30' : 'opacity-25',
          )}
          style={{
            background: isDark
              ? 'radial-gradient(circle, #38bdf8 0%, transparent 72%)'
              : 'radial-gradient(circle, #7dd3fc 0%, transparent 72%)',
          }}
        />
        <div
          className={cn(
            'absolute bottom-[-8rem] right-[12%] w-[42rem] h-[30rem] rounded-full blur-[130px] transition-opacity duration-500',
            isDark ? 'opacity-28' : 'opacity-20',
          )}
          style={{
            background: isDark
              ? 'radial-gradient(circle, #2563eb 0%, transparent 72%)'
              : 'radial-gradient(circle, #a5b4fc 0%, transparent 72%)',
          }}
        />
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 80% 70% at 50% 45%, rgba(4, 7, 15, 0.38) 0%, rgba(4, 7, 15, 0.74) 100%)'
              : 'radial-gradient(ellipse 85% 75% at 50% 45%, rgba(255, 255, 255, 0.34) 0%, rgba(241, 245, 252, 0.52) 100%)',
          }}
        />
        <div className="absolute inset-0 glass-noise-overlay" />
      </div>

      <a href="#main-content" className="skip-link visually-hidden">
        跳至主要内容
      </a>

      {/* Floating Desktop Glass History Rail */}
      <aside
        aria-label="咨询档案侧栏"
        aria-hidden={!desktopRailOpen}
        {...(!desktopRailOpen ? ({ inert: '' } as Record<string, string>) : {})}
        className={cn(
          'hidden lg:flex relative z-10 shrink-0 transition-[width,margin,opacity] duration-300 ease-[var(--ease-glass)] overflow-hidden',
          desktopRailOpen ? 'w-[268px] my-3.5 ml-3.5 opacity-100' : 'w-0 m-0 opacity-0 pointer-events-none',
        )}
      >
        <div className="w-[268px] h-full rounded-2xl glass-panel flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => selectConversation(null)}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white dark:from-sky-400 dark:to-blue-600 dark:text-slate-950 font-serif font-bold text-xs inline-flex items-center justify-center shadow-[0_4px_14px_rgba(2,132,199,0.35)] dark:shadow-[0_0_16px_rgba(56,189,248,0.4)]"
              >
                职
              </span>
              <span className="font-serif font-semibold text-[15px] tracking-tight text-slate-950 dark:text-white">
                职策
              </span>
            </button>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setDesktopRailOpen(false)}
              aria-label="收起历史档案栏"
              className="rounded-lg"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="flex-1 min-h-0">{sidebarNode}</div>
        </div>
      </aside>

      {/* Mobile Swipeable Glass Drawer */}
      <MobileNavDrawer open={mobileNavOpen} onClose={() => setMobileNavOpen(false)}>
        {sidebarNode}
      </MobileNavDrawer>

      {/* Main Spatial Center Column (Header-free pure editorial canvas!) */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0">
        {/* Minimal floating sidebar launcher ONLY when sidebar isn't visible (mobile or collapsed desktop rail) */}
        <div className="pointer-events-none fixed lg:absolute top-[max(0.75rem,env(safe-area-inset-top,0px))] left-3 lg:top-4 lg:left-4 z-30 flex items-center">
          <button
            type="button"
            aria-label="打开咨询档案与菜单"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
            className="lg:hidden pointer-events-auto inline-flex items-center justify-center w-10 h-10 rounded-xl glass-panel text-slate-800 dark:text-slate-100 hover:border-sky-500/40 dark:hover:border-sky-400/40 transition-all cursor-pointer shadow-md"
          >
            <Menu className="w-4.5 h-4.5" aria-hidden="true" />
          </button>

          {!desktopRailOpen && (
            <button
              type="button"
              aria-label="展开历史档案栏"
              onClick={() => setDesktopRailOpen(true)}
              className="hidden lg:inline-flex pointer-events-auto items-center justify-center w-9 h-9 rounded-xl glass-panel text-slate-700 dark:text-slate-200 hover:border-sky-500/40 dark:hover:border-sky-400/40 transition-all cursor-pointer shadow-md"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Main Workspace Stage */}
        <main id="main-content" className="flex-1 flex flex-col min-h-0">
          {!hasMessages ? (
            <div key="welcome" className="flex-1 overflow-y-auto glass-scroll min-h-0">
              <WelcomeView
                value={draftInput}
                onChange={setDraftInput}
                onSubmit={(text) => void handleSendQuestion(text)}
                onStop={() => abortControllerRef.current?.abort()}
                mode={composerMode}
                onModeChange={handleComposerModeChange}
                showDevModes={settings.devMode}
                isBusy={isBusy}
                reducedMotion={reducedMotion}
                resolvedTheme={resolvedTheme}
                needsConfig={needsConfig}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </div>
          ) : (
            <div
              key={activeConversation!.id}
              className="flex-1 flex flex-col min-h-0"
            >
              <AiConversation
                autoScrollKey={latestScrollKey}
                reducedMotion={reducedMotion}
              >
                <ConversationContent
                  className={cn(
                    'transition-[max-width] duration-300 ease-[var(--ease-glass)]',
                    hasAnyComparison ? 'max-w-[1220px]' : 'max-w-[820px]',
                  )}
                >
                  <h1 id="main-heading" tabIndex={-1} className="sr-only">
                    {activeConversation?.title}
                  </h1>
                  {activeConversation?.messages.map((msg, idx) => (
                    <ChatMessageItem
                      key={msg.id}
                      message={msg}
                      reducedMotion={reducedMotion}
                      resolvedTheme={resolvedTheme}
                      devMode={settings.devMode}
                      isBusy={isBusy}
                      onInspectTrace={(traceId) => {
                        setSelectedTraceId(traceId);
                        setDevPanelOpen(true);
                      }}
                      onCompareBaseline={(msgId) => void handleCompareBaseline(msgId)}
                      onSelectFollowUp={(prompt) => void handleSendQuestion(prompt)}
                      onRetry={
                        idx === activeConversation.messages.length - 1
                          ? handleRetryLast
                          : undefined
                      }
                    />
                  ))}
                </ConversationContent>
              </AiConversation>

              {/* Floating Bottom Prompt Dock */}
              <div className="shrink-0">
                <PromptInput
                  value={draftInput}
                  onChange={setDraftInput}
                  onSubmit={(text) => void handleSendQuestion(text)}
                  onStop={() => abortControllerRef.current?.abort()}
                  mode={composerMode}
                  onModeChange={handleComposerModeChange}
                  showDevModes={settings.devMode}
                  isBusy={isBusy}
                  reducedMotion={reducedMotion}
                  resolvedTheme={resolvedTheme}
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Floating Desktop Glass Dev Mode Trace Rail */}
      {settings.devMode && isWideDesktop && (
        <aside
          aria-label="开发模式执行日志"
          aria-hidden={!devPanelOpen}
          {...(!devPanelOpen ? ({ inert: '' } as Record<string, string>) : {})}
          className={cn(
            'relative z-10 shrink-0 transition-[width,margin,opacity] duration-300 ease-[var(--ease-glass)] overflow-hidden',
            devPanelOpen
              ? 'w-[430px] my-3.5 mr-3.5 opacity-100'
              : 'w-0 m-0 opacity-0 pointer-events-none',
          )}
        >
          <div className="w-[430px] h-full rounded-2xl glass-panel overflow-hidden">
            <DevTracePanel
              traces={traces}
              selectedTraceId={selectedTraceId}
              onSelectTrace={setSelectedTraceId}
              onClearTraces={() => {
                setTraces([]);
                setSelectedTraceId(null);
                showToast('已清空执行日志');
              }}
              onClose={() => setDevPanelOpen(false)}
            />
          </div>
        </aside>
      )}

      {/* Narrow Screen / Mobile Dev Trace Sheet */}
      {settings.devMode && !isWideDesktop && (
        <NativeDialog
          open={devPanelOpen}
          onClose={() => setDevPanelOpen(false)}
          variant="sheet"
          title="Agent Execution Trace"
          subtitle="Decision 打分矩阵、内部语料注入明细与双路对照指标"
        >
          <div className="-mx-6 -my-6 h-full">
            <DevTracePanel
              traces={traces}
              selectedTraceId={selectedTraceId}
              onSelectTrace={setSelectedTraceId}
              onClearTraces={() => {
                setTraces([]);
                setSelectedTraceId(null);
                showToast('已清空执行日志');
              }}
              isModal
            />
          </div>
        </NativeDialog>
      )}

      {/* Dark Glass Settings Modal */}
      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Floating Glass Toast */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-[max(1.125rem,env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4"
      >
        {toast && (
          <div
            key={toast.id}
            className="px-4 py-2 rounded-full glass-panel border-sky-500/35 dark:border-sky-400/35 text-xs font-medium text-sky-900 dark:text-sky-100 glass-enter"
          >
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
}
