import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Columns2, Layers, ShieldCheck, Sparkles, Square } from 'lucide-react';
import { BorderBeam } from 'border-beam';
import { cn } from '@/lib/utils';

export type ComposerMode = 'enhanced' | 'compare' | 'bare';

interface PromptInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  onStop: () => void;
  mode: ComposerMode;
  onModeChange: (mode: ComposerMode) => void;
  showDevModes: boolean;
  isBusy: boolean;
  reducedMotion: boolean;
  resolvedTheme: 'light' | 'dark';
  centered?: boolean;
}

const MODE_OPTIONS: Array<{
  id: ComposerMode;
  label: string;
  shortLabel: string;
  icon: typeof Sparkles;
  hint: string;
}> = [
  {
    id: 'enhanced',
    label: '精准方案',
    shortLabel: '精准',
    icon: Sparkles,
    hint: '结合专项策略输出结构化落地方案',
  },
  {
    id: 'compare',
    label: '双路对比',
    shortLabel: '对比',
    icon: Columns2,
    hint: '同步对照：注入语料结构化方案 vs 无语料裸模型',
  },
  {
    id: 'bare',
    label: '纯模型直出',
    shortLabel: '纯模型',
    icon: Layers,
    hint: '关闭语料注入，直接测试对话模型回答',
  },
];

export function PromptInput({
  value,
  onChange,
  onSubmit,
  onStop,
  mode,
  onModeChange,
  showDevModes,
  isBusy,
  reducedMotion,
  resolvedTheme,
  centered = false,
}: PromptInputProps) {
  const inputId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const lastCompositionEndRef = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);

  const canSend = value.trim().length > 0 && !isBusy;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    onSubmit(value.trim());
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const nativeEvent = event.nativeEvent;
      if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return;
      if (
        lastCompositionEndRef.current !== null &&
        Math.abs(nativeEvent.timeStamp - lastCompositionEndRef.current) < 50
      ) {
        return;
      }
      if (canSend) {
        formRef.current?.requestSubmit();
      }
    }
  };

  return (
    <div
      className={cn(
        'w-full mx-auto',
        centered
          ? 'max-w-[740px]'
          : 'max-w-[820px] px-4 sm:px-6 pt-2 pb-[max(1rem,env(safe-area-inset-bottom,0px))]',
      )}
    >
      <BorderBeam
        size="md"
        colorVariant="ocean"
        theme={resolvedTheme}
        borderRadius={22}
        active={!reducedMotion && (isBusy || focused)}
        duration={isBusy ? 2.2 : 5.4}
        strength={isBusy ? 0.9 : 0.55}
        glowSize={0.9}
        className="w-full"
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          aria-label="输入你的职场问题"
          className={cn(
            'relative rounded-[22px] glass-panel px-5 pt-4 pb-3.5 flex flex-col gap-3.5 transition-all duration-250',
            focused && 'border-sky-500/40 dark:border-sky-400/35',
          )}
        >
          <label htmlFor={inputId} className="sr-only">
            描述你的职场困扰与背景
          </label>

          <div className="growable-textarea-wrap" data-replicated-value={value}>
            <textarea
              id={inputId}
              name="question"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onCompositionEnd={(e) => {
                lastCompositionEndRef.current = e.nativeEvent.timeStamp;
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="把你的处境、涉及的人和你最在意的结果告诉我，我将为你输出完整破局方案与逐字话术…"
              enterKeyHint="send"
              rows={centered ? 3 : 2}
              className="prompt-textarea bg-transparent text-slate-900 placeholder:text-slate-500/90 dark:text-slate-50 dark:placeholder:text-slate-400/90 focus:outline-none border-0 p-0 text-[15px]"
            />
          </div>

          <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-3">
            {/* Dev-only testing modes (hidden from end users unless Dev Mode is enabled!) */}
            {showDevModes ? (
              <div
                role="group"
                aria-label="开发测试输出模式"
                className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-900/[0.05] border border-slate-900/10 dark:bg-slate-950/60 dark:border-white/10"
              >
                {MODE_OPTIONS.map((opt) => {
                  const active = mode === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      title={opt.hint}
                      onClick={() => onModeChange(opt.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer',
                        active
                          ? 'bg-sky-500/14 text-sky-700 border border-sky-600/30 shadow-[0_0_14px_rgba(2,132,199,0.12)] dark:bg-sky-400/18 dark:text-sky-200 dark:border-sky-400/35 dark:shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                          : 'text-slate-600 border border-transparent hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200',
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">{opt.label}</span>
                      <span className="sm:hidden">{opt.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 min-w-0">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-600/85 dark:text-sky-400/80 shrink-0" aria-hidden="true" />
                <span className="truncate">对话仅存于本地 · Enter 发送，Shift+Enter 换行</span>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {isBusy ? (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="停止生成"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-900/10 text-slate-900 hover:bg-slate-900/18 border border-slate-900/16 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/18 dark:border-white/20 transition-all cursor-pointer active:scale-95"
                >
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="发送并生成方案"
                  className={cn(
                    'inline-flex items-center justify-center w-10 h-10 rounded-full transition-all duration-200 cursor-pointer',
                    canSend
                      ? 'bg-gradient-to-b from-sky-500 to-blue-600 text-white shadow-[0_6px_20px_-4px_rgba(2,132,199,0.5)] dark:from-sky-300 dark:to-blue-500 dark:text-slate-950 dark:shadow-[0_6px_22px_-4px_rgba(56,189,248,0.6)] hover:brightness-105 active:scale-95'
                      : 'bg-slate-900/[0.08] text-slate-400 dark:bg-white/[0.08] dark:text-slate-500 cursor-not-allowed',
                  )}
                >
                  <ArrowUp className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </form>
      </BorderBeam>
    </div>
  );
}
