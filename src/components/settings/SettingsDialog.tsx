import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Terminal,
  Wifi,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_DECISION_ENDPOINT,
  DEFAULT_DECISION_MODEL,
  PROVIDER_PRESETS,
  type AnswerStyle,
  type AppSettings,
  type DecisionEngineMode,
  type ThemePreference,
} from '@/types/settings';
import { testApiConnection } from '@/services/openaiClient';
import { testDecisionConnection } from '@/services/decisionClient';
import { NativeDialog } from '@/components/ui/native-dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

const STYLE_OPTIONS: Array<{ value: AnswerStyle; title: string; desc: string }> = [
  { value: 'balanced', title: '沉稳务实', desc: '先精准定性，再给步骤与分寸话术' },
  { value: 'direct', title: '锋利干练', desc: '去客套，直接给结论与可复制模板' },
  { value: 'deep', title: '深度博弈', desc: '重点拆解组织动机与长期破局策略' },
];

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: '浅色磨砂', icon: Sun },
  { value: 'dark', label: '深色琉璃', icon: Moon },
  { value: 'system', label: '跟随系统', icon: Monitor },
];

/**
 * Dual-mode optical glassmorphism Settings modal with guaranteed flex-gap spacing
 * (zero touching/crushed controls, generous padding across desktop and mobile).
 */
export function SettingsDialog({ open, settings, onSave, onClose }: SettingsDialogProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showChatKey, setShowChatKey] = useState(false);
  const [showDecisionKey, setShowDecisionKey] = useState(false);

  const [testingChat, setTestingChat] = useState(false);
  const [chatTestRes, setChatTestRes] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);

  const [testingDecision, setTestingDecision] = useState(false);
  const [decisionTestRes, setDecisionTestRes] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);

  const baseUrlId = useId();
  const chatKeyId = useId();
  const chatModelId = useId();
  const decisionModelId = useId();
  const decisionKeyId = useId();
  const decisionEndpointId = useId();
  const decisionThresholdId = useId();
  const routerModelId = useId();
  const maxChaptersId = useId();
  const backgroundId = useId();

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setChatTestRes(null);
      setDecisionTestRes(null);
      setShowChatKey(false);
      setShowDecisionKey(false);
    }
  }, [open, settings]);

  const activePreset = PROVIDER_PRESETS.find((p) => p.id === draft.providerId);

  const handleSelectPreset = (presetId: string) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setChatTestRes(null);
    setDraft((prev) => ({
      ...prev,
      providerId: preset.id,
      baseUrl: preset.baseUrl || prev.baseUrl,
      chatModel: preset.defaultModel || prev.chatModel,
    }));
  };

  const handleTestChat = async () => {
    setTestingChat(true);
    setChatTestRes(null);
    const res = await testApiConnection(draft.baseUrl, draft.apiKey, draft.chatModel);
    setTestingChat(false);
    setChatTestRes(
      res.ok
        ? {
            ok: true,
            message: `对话模型连通成功 (${res.latencyMs}ms)`,
            detail: res.reply ? `返回：${res.reply}` : undefined,
          }
        : {
            ok: false,
            message: res.error || '连接失败',
            detail: res.diagnosis,
          },
    );
  };

  const handleTestDecision = async () => {
    setTestingDecision(true);
    setDecisionTestRes(null);
    const res = await testDecisionConnection(
      draft.decisionEndpoint,
      draft.decisionApiKey,
      draft.decisionModel,
    );
    setTestingDecision(false);
    setDecisionTestRes(
      res.ok
        ? {
            ok: true,
            message: `Decision 模型连通成功 (${res.latencyMs}ms)`,
            detail: res.summary,
          }
        : {
            ok: false,
            message: res.error || '连接失败',
            detail: res.diagnosis,
          },
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      baseUrl: draft.baseUrl.trim(),
      apiKey: draft.apiKey.trim(),
      chatModel: draft.chatModel.trim(),
      decisionEndpoint: draft.decisionEndpoint.trim() || DEFAULT_DECISION_ENDPOINT,
      decisionModel: draft.decisionModel.trim() || DEFAULT_DECISION_MODEL,
      decisionApiKey: draft.decisionApiKey.trim(),
      routerModel: draft.routerModel.trim(),
    });
    onClose();
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      variant="wide"
      title="模型连接与顾问偏好"
      subtitle="所有密钥均只保存在你的本地浏览器，浏览器直连目标接口，不经过任何第三方中转。"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            本地加密存储 · 隐私安全直连
          </span>
          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button variant="accent" type="submit" form="settings-form">
              保存配置
            </Button>
          </div>
        </div>
      }
    >
      <form id="settings-form" onSubmit={handleSubmit} className="flex flex-col gap-8">
        {/* SECTION 1: Decision Model (Default gemini-decision-1) */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              一、选章决策模型（Decision）
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              默认调用 <code className="font-mono text-sky-700 dark:text-sky-300">gemini-decision-1</code> 单次并行评估所有内部策略单元，零输出 Token、毫秒级选章。
            </p>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">选择决策引擎</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {(
                [
                  {
                    value: 'gemini-decision',
                    title: 'Gemini Decisions API（默认）',
                    desc: 'gemini-decision-1 并行概率打分，毫秒级返回',
                  },
                  {
                    value: 'openai-router',
                    title: 'OpenAI 兼容选章模型',
                    desc: '复用下方对话服务以结构化 JSON 挑章',
                  },
                ] as Array<{ value: DecisionEngineMode; title: string; desc: string }>
              ).map((opt) => {
                const active = draft.decisionMode === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors duration-200',
                      active
                        ? 'bg-sky-500/12 border-sky-600/35 dark:bg-sky-400/14 dark:border-sky-400/45'
                        : 'bg-slate-900/[0.025] border-slate-900/10 hover:bg-slate-900/[0.05] hover:border-slate-900/20 dark:bg-white/[0.03] dark:border-white/10 dark:hover:bg-white/[0.06] dark:hover:border-white/20',
                    )}
                  >
                    <input
                      type="radio"
                      name="decisionMode"
                      value={opt.value}
                      checked={active}
                      onChange={() => setDraft({ ...draft, decisionMode: opt.value })}
                      className="mt-1 shrink-0"
                    />
                    <span className="min-w-0 flex flex-col gap-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{opt.title}</span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{opt.desc}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {draft.decisionMode === 'gemini-decision' ? (
            <div className="glass-card rounded-2xl p-5 flex flex-col gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <label htmlFor={decisionModelId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Decision 模型名
                  </label>
                  <input
                    id={decisionModelId}
                    type="text"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={draft.decisionModel}
                    onChange={(e) => setDraft({ ...draft, decisionModel: e.target.value })}
                    placeholder={DEFAULT_DECISION_MODEL}
                    className="w-full rounded-xl px-4 py-2.5 text-sm font-mono glass-input"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor={decisionKeyId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Decision API Key（Google AI Studio）
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id={decisionKeyId}
                      type={showDecisionKey ? 'text' : 'password'}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={draft.decisionApiKey}
                      onChange={(e) => setDraft({ ...draft, decisionApiKey: e.target.value })}
                      placeholder="AIza..."
                      className="w-full rounded-xl pl-4 pr-11 py-2.5 text-sm font-mono glass-input"
                    />
                    <button
                      type="button"
                      aria-pressed={showDecisionKey}
                      aria-label={showDecisionKey ? '隐藏 Decision 密钥' : '显示 Decision 密钥'}
                      onClick={() => setShowDecisionKey((v) => !v)}
                      className="absolute right-2 p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                    >
                      {showDecisionKey ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <label htmlFor={decisionEndpointId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Decisions API 地址
                  </label>
                  <input
                    id={decisionEndpointId}
                    type="url"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={draft.decisionEndpoint}
                    onChange={(e) => setDraft({ ...draft, decisionEndpoint: e.target.value })}
                    placeholder={DEFAULT_DECISION_ENDPOINT}
                    className="w-full rounded-xl px-4 py-2.5 text-xs font-mono glass-input"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor={decisionThresholdId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    入选概率阈值：
                    <span className="font-mono text-sky-700 dark:text-sky-300 ml-1">
                      {Math.round(draft.decisionThreshold * 100)}%
                    </span>
                  </label>
                  <input
                    id={decisionThresholdId}
                    type="range"
                    min={0.3}
                    max={0.85}
                    step={0.05}
                    value={draft.decisionThreshold}
                    onChange={(e) => setDraft({ ...draft, decisionThreshold: Number(e.target.value) })}
                    className="w-full my-1"
                  />
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    未填 Decision Key 时，会自动回退至下方对话模型选章。
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  disabled={testingDecision || !draft.decisionApiKey.trim()}
                  onClick={() => void handleTestDecision()}
                >
                  {testingDecision ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wifi className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                  )}
                  测试 Decision 连通
                </Button>

                {decisionTestRes && (
                  <div
                    role="status"
                    className={cn(
                      'flex items-start gap-2 text-xs px-3.5 py-2 rounded-xl border flex-1 min-w-[14rem]',
                      decisionTestRes.ok
                        ? 'bg-emerald-500/10 border-emerald-600/25 text-emerald-700 dark:bg-emerald-400/10 dark:border-emerald-400/30 dark:text-emerald-300'
                        : 'bg-rose-500/10 border-rose-600/25 text-rose-700 dark:bg-rose-400/10 dark:border-rose-400/30 dark:text-rose-300',
                    )}
                  >
                    {decisionTestRes.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">{decisionTestRes.message}</span>
                      {decisionTestRes.detail && (
                        <span className="text-[11px] text-slate-700 dark:text-slate-200">{decisionTestRes.detail}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="glass-card rounded-2xl p-5 flex flex-col gap-2">
              <label htmlFor={routerModelId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                指定 OpenAI 兼容选章模型（选填）
              </label>
              <input
                id={routerModelId}
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={draft.routerModel}
                onChange={(e) => setDraft({ ...draft, routerModel: e.target.value })}
                placeholder="留空则默认复用下方对话模型"
                className="w-full rounded-xl px-4 py-2.5 text-sm font-mono glass-input"
              />
            </div>
          )}
        </section>

        <hr className="border-slate-900/10 dark:border-white/10" />

        {/* SECTION 2: Chat Synthesis Model */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              二、主力对话模型（OpenAI 兼容）
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              负责生成结构化落地方案与话术，同时用于双路对比中的无语料对照基线。
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="group" aria-label="快捷接口预设">
            {PROVIDER_PRESETS.map((preset) => {
              const selected = draft.providerId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectPreset(preset.id)}
                  className={cn(
                    'px-3.5 py-2.5 rounded-xl border text-left transition-colors duration-200 cursor-pointer flex flex-col gap-0.5',
                    selected
                      ? 'bg-sky-500/12 border-sky-600/35 text-slate-950 dark:bg-sky-400/14 dark:border-sky-400/45 dark:text-white'
                      : 'bg-slate-900/[0.025] border-slate-900/10 text-slate-700 hover:bg-slate-900/[0.06] hover:border-slate-900/20 dark:bg-white/[0.03] dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.07] dark:hover:border-white/20',
                  )}
                >
                  <span className="text-xs font-semibold truncate">{preset.label}</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {preset.defaultModel || '自由填写'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="glass-card rounded-2xl p-5 flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor={baseUrlId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  服务地址（Base URL） <span aria-hidden="true" className="text-sky-600 dark:text-sky-400">*</span>
                </label>
                <input
                  id={baseUrlId}
                  type="url"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={draft.baseUrl}
                  onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-mono glass-input"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor={chatModelId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  模型名称 <span aria-hidden="true" className="text-sky-600 dark:text-sky-400">*</span>
                </label>
                <input
                  id={chatModelId}
                  type="text"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={draft.chatModel}
                  onChange={(e) => setDraft({ ...draft, chatModel: e.target.value })}
                  placeholder="deepseek-chat / gpt-4o-mini"
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-mono glass-input"
                />
              </div>
            </div>

            {activePreset && activePreset.suggestedModels.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {activePreset.suggestedModels.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraft({ ...draft, chatModel: m })}
                    className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-900/[0.05] border border-slate-900/10 text-slate-700 hover:text-slate-950 hover:border-sky-500/40 dark:bg-white/[0.06] dark:border-white/10 dark:text-slate-300 dark:hover:text-white dark:hover:border-sky-400/35 transition-colors cursor-pointer"
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <label htmlFor={chatKeyId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                对话接口 API Key
              </label>
              <div className="relative flex items-center">
                <input
                  id={chatKeyId}
                  type={showChatKey ? 'text' : 'password'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={draft.apiKey}
                  onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  placeholder="sk-...（本地 Ollama 可留空）"
                  className="w-full rounded-xl pl-4 pr-11 py-2.5 text-sm font-mono glass-input"
                />
                <button
                  type="button"
                  aria-pressed={showChatKey}
                  aria-label={showChatKey ? '隐藏对话密钥' : '显示对话密钥'}
                  onClick={() => setShowChatKey((v) => !v)}
                  className="absolute right-2 p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  {showChatKey ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={testingChat || !draft.baseUrl.trim() || !draft.chatModel.trim()}
                onClick={() => void handleTestChat()}
              >
                {testingChat ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                )}
                测试对话连通
              </Button>

              {chatTestRes && (
                <div
                  role="status"
                  className={cn(
                    'flex items-start gap-2 text-xs px-3.5 py-2 rounded-xl border flex-1 min-w-[14rem]',
                    chatTestRes.ok
                      ? 'bg-emerald-500/10 border-emerald-600/25 text-emerald-700 dark:bg-emerald-400/10 dark:border-emerald-400/30 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-600/25 text-rose-700 dark:bg-rose-400/10 dark:border-rose-400/30 dark:text-rose-300',
                  )}
                >
                  {chatTestRes.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">{chatTestRes.message}</span>
                    {chatTestRes.detail && (
                      <span className="text-[11px] text-slate-700 dark:text-slate-200">{chatTestRes.detail}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <hr className="border-slate-900/10 dark:border-white/10" />

        {/* SECTION 3: Advisory Style & Personal Background */}
        <section className="flex flex-col gap-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">三、方案风格与职场背景</h2>

          <fieldset className="flex flex-col gap-3">
            <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">期望顾问的表达风格</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {STYLE_OPTIONS.map((opt) => {
                const active = draft.answerStyle === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors duration-200',
                      active
                        ? 'bg-sky-500/12 border-sky-600/35 dark:bg-sky-400/14 dark:border-sky-400/45'
                        : 'bg-slate-900/[0.025] border-slate-900/10 hover:bg-slate-900/[0.05] hover:border-slate-900/20 dark:bg-white/[0.03] dark:border-white/10 dark:hover:bg-white/[0.06] dark:hover:border-white/20',
                    )}
                  >
                    <input
                      type="radio"
                      name="answerStyle"
                      value={opt.value}
                      checked={active}
                      onChange={() => setDraft({ ...draft, answerStyle: opt.value })}
                      className="mt-1 shrink-0"
                    />
                    <span className="min-w-0 flex flex-col gap-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{opt.title}</span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{opt.desc}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="glass-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor={maxChaptersId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                单次最多调取内部策略数：
                <span className="font-mono text-sky-700 dark:text-sky-300 ml-1">{draft.maxChapters}</span>
              </label>
              <input
                id={maxChaptersId}
                type="range"
                min={1}
                max={5}
                step={1}
                value={draft.maxChapters}
                onChange={(e) => setDraft({ ...draft, maxChapters: Number(e.target.value) })}
                className="w-full my-1"
              />
              <span className="text-[11px] text-slate-600 dark:text-slate-400">建议 2~3 项，保证聚焦与深度兼得</span>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor={backgroundId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                你的职场角色背景（选填）
              </label>
              <input
                id={backgroundId}
                type="text"
                value={draft.userBackground}
                onChange={(e) => setDraft({ ...draft, userBackground: e.target.value })}
                placeholder="例如：互联网产品经理，工作 4 年，刚带 2 位新人"
                className="w-full rounded-xl px-4 py-2.5 text-sm glass-input"
              />
            </div>
          </div>
        </section>

        <hr className="border-slate-900/10 dark:border-white/10" />

        {/* SECTION 4: Appearance & Dev Options */}
        <section className="glass-card rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex flex-col gap-2.5">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">外观主题</span>
            <div
              role="group"
              aria-label="选择外观主题"
              className="grid grid-cols-3 gap-2.5"
            >
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = draft.themePreference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft({ ...draft, themePreference: opt.value })}
                    className={cn(
                      'inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'bg-sky-500/12 border-sky-600/35 text-sky-700 dark:bg-sky-400/15 dark:border-sky-400/45 dark:text-sky-200'
                        : 'bg-slate-900/[0.03] border-slate-900/10 text-slate-700 hover:bg-slate-900/[0.06] dark:bg-white/[0.03] dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.07]',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-900/10 dark:border-white/10" />

          <Switch
            checked={draft.demoModeEnabled}
            onChange={(checked) => setDraft({ ...draft, demoModeEnabled: checked })}
            label="本地离线体验模式"
            description="不消耗外部 API 额度，本地完整演示结构化方案、Decision 打分与双路效果对比。"
          />

          <hr className="border-slate-900/10 dark:border-white/10" />

          <div className="flex items-start gap-3">
            <Terminal className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-1" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <Switch
                checked={draft.devMode}
                onChange={(checked) => setDraft({ ...draft, devMode: checked })}
                label="开发模式（执行日志与效果对比）"
                description="开启后显示「精准 / 双路对比 / 纯模型」模式切换与完整 Agent 执行日志，可透视 gemini-decision-1 选章打分矩阵及对照指标。"
              />
            </div>
          </div>
        </section>
      </form>
    </NativeDialog>
  );
}
