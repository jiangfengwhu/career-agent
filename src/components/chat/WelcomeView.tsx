import {
  ArrowUpRight,
  Briefcase,
  Compass,
  ListChecks,
  MessageSquareQuote,
  Scale,
  Settings2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { BotAvatar } from 'bot-avatars';
import { PromptInput, type ComposerMode } from '@/components/ai-elements/prompt-input';

interface WelcomeViewProps {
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
  needsConfig: boolean;
  onOpenSettings: () => void;
}

const SCENARIO_CARDS = [
  {
    icon: Briefcase,
    category: '向上博弈',
    title: '老板临时加塞急活，手头项目已满',
    preview: '直接拒绝怕被说不配合，熬夜硬接质量又会崩盘，如何体面重排优先级？',
    prompt:
      '老板刚在群里临时加塞了一个明天上午就要的急活，但我手头还有两个高优项目这周要上线，直接拒绝怕他不高兴，硬接肯定要崩，我该怎么回复？',
  },
  {
    icon: TrendingUp,
    category: '晋升表达',
    title: '全年救火打杂，答辩讲不出亮点',
    preview: '做了大量一线支撑工作却写成流水账，如何重构叙事拿到高职级认可？',
    prompt:
      '下个月就要参加年度晋升答辩了，回顾这一年我一直在救火和配合上线，特别忙，但写材料时发现全是流水账，怎么把这些经历讲出高职级的价值感？',
  },
  {
    icon: ShieldAlert,
    category: '跨团队协作',
    title: '平级口头答应总拖延，出事还甩锅',
    preview: '没有实权推不动协作方，还在大群被暗戳戳扣帽子，如何反制并立规矩？',
    prompt:
      '跨部门协作总遇到平级同事口头答应得很好，一到节点就拖延，出了问题还在大群里暗示是我们没提前对齐。没有职权的情况下怎么既推动落地又保护自己？',
  },
  {
    icon: Scale,
    category: '边界与防倦怠',
    title: '下班高频消息轰炸，心力持续透支',
    preview: '晚上九十点被发非紧急事项，不回焦虑、回了委屈，如何温和建立边界？',
    prompt:
      '最近持续高压加班，晚上九十点还会收到非紧急的工作消息，不回心里发慌，回了觉得生活被彻底吞噬，感觉已经有点职业倦怠了，怎么温和地立住边界？',
  },
];

export function WelcomeView({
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
  needsConfig,
  onOpenSettings,
}: WelcomeViewProps) {
  const isDark = resolvedTheme === 'dark';

  return (
    <div className="min-h-full flex flex-col justify-center px-4 sm:px-6 lg:px-8 pt-14 pb-10 lg:py-14">
      <div className="w-full max-w-[820px] mx-auto flex flex-col gap-9">
        {/* Hero Title & Living Avatar */}
        <header className="flex flex-col items-center text-center gap-5">
          <div className="relative flex items-center justify-center glass-enter" aria-hidden="true">
            <div className="absolute w-24 h-24 rounded-full bg-sky-400/20 blur-2xl pointer-events-none" />
            <BotAvatar
              type="clover"
              shading="plastic"
              size={72}
              theme={resolvedTheme}
              color={isDark ? '#38bdf8' : '#0284c7'}
              state="default"
              paused={reducedMotion}
              interactive={!reducedMotion}
            />
          </div>

          <div className="flex flex-col items-center gap-3.5 glass-enter glass-stagger-1">
            <h1
              id="main-heading"
              tabIndex={-1}
              className="font-serif font-semibold text-[clamp(1.9rem,1.4rem+2.2vw,2.85rem)] leading-[1.2] tracking-tight headline-gradient focus:outline-none"
            >
              复杂职场局面，交付完整破局方案
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300/90 max-w-[540px] leading-relaxed">
              拒绝泛泛而谈的长篇大道理。告诉我你的真实处境，我会拆出局面定性、可执行路线图与可直接复制的逐字话术。
            </p>
          </div>

          {/* Three concise deliverable structure cues */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 glass-enter glass-stagger-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-slate-700 bg-white/75 border border-slate-900/10 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] dark:text-slate-200 dark:bg-white/[0.06] dark:border-white/[0.11] dark:shadow-none">
              <Compass className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              局面定性
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-slate-700 bg-white/75 border border-slate-900/10 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] dark:text-slate-200 dark:bg-white/[0.06] dark:border-white/[0.11] dark:shadow-none">
              <ListChecks className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              分步行动路线
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-slate-700 bg-white/75 border border-slate-900/10 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] dark:text-slate-200 dark:bg-white/[0.06] dark:border-white/[0.11] dark:shadow-none">
              <MessageSquareQuote className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              场景逐字话术
            </span>
          </div>

          {needsConfig && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium text-sky-700 bg-sky-500/10 border border-sky-600/25 hover:bg-sky-500/16 dark:text-sky-200 dark:bg-sky-400/12 dark:border-sky-400/30 dark:hover:bg-sky-400/20 transition-colors cursor-pointer glass-enter glass-stagger-2"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>当前支持直接离线体验 · 点此接入对话模型与 gemini-decision-1 密钥</span>
            </button>
          )}
        </header>

        {/* Centered Frosted Glass PromptInput */}
        <div className="glass-enter glass-stagger-3">
          <PromptInput
            value={value}
            onChange={onChange}
            onSubmit={onSubmit}
            onStop={onStop}
            mode={mode}
            onModeChange={onModeChange}
            showDevModes={showDevModes}
            isBusy={isBusy}
            reducedMotion={reducedMotion}
            resolvedTheme={resolvedTheme}
            centered
          />
        </div>

        {/* Frosted-Glass Bento Scenarios */}
        <section
          aria-label="高频职场困境快速体验"
          className="flex flex-col gap-3.5 glass-enter glass-stagger-4"
        >
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400 px-1">
            点选一个高频真实局面，立即查看完整结构化方案
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SCENARIO_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => onSubmit(card.prompt)}
                  className="group glass-card-blur glass-card-hover rounded-2xl p-5 text-left flex flex-col gap-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-300">
                      <span className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-600/20 dark:bg-sky-400/12 dark:border-sky-400/25 flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                      {card.category}
                    </span>
                    <ArrowUpRight
                      className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-sky-600 dark:group-hover:text-sky-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="text-[15px] font-semibold text-slate-900 group-hover:text-slate-950 dark:text-slate-100 dark:group-hover:text-white leading-snug">
                      {card.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {card.preview}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
