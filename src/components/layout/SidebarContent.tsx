import {
  MessagesSquare,
  Monitor,
  Moon,
  Plus,
  Settings2,
  Sun,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { Conversation } from '@/types/agent';
import type { ThemePreference } from '@/types/settings';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface SidebarContentProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  hasChatKey: boolean;
  hasDecisionKey: boolean;
  demoMode: boolean;
  devMode: boolean;
  devPanelOpen: boolean;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
  onToggleDevDrawer: () => void;
}

const THEME_MODES: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'system', label: '自动', icon: Monitor },
];

function formatRelativeTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function SidebarContent({
  conversations,
  activeConversationId,
  hasChatKey,
  hasDecisionKey,
  demoMode,
  devMode,
  devPanelOpen,
  themePreference,
  onThemeChange,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onOpenSettings,
  onToggleDevDrawer,
}: SidebarContentProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-4">
        <Button
          variant="glass"
          className="w-full justify-start rounded-xl h-10 text-xs font-medium text-slate-900 dark:text-slate-100"
          onClick={onNewChat}
        >
          <Plus className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          开启新咨询
        </Button>
      </div>

      {/* History list */}
      <div className="flex-1 overflow-y-auto glass-scroll px-3 pb-3 min-h-0 flex flex-col gap-2">
        <div className="px-2 pt-1 text-[11px] font-medium tracking-wider uppercase text-slate-500">
          咨询档案 ({conversations.length})
        </div>

        {conversations.length === 0 ? (
          <div className="px-4 py-8 rounded-xl border border-dashed border-slate-900/12 dark:border-white/10 text-center flex flex-col items-center gap-2">
            <MessagesSquare className="w-5 h-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              每次生成的破局方案会自动归档在本地浏览器
            </p>
          </div>
        ) : (
          <ul role="list" className="flex flex-col gap-1.5">
            {conversations.map((conv) => {
              const isActive = activeConversationId === conv.id;
              return (
                <li key={conv.id} className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'w-full text-left px-3 py-2.5 pr-9 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col gap-0.5',
                      isActive
                        ? 'bg-sky-500/12 border-sky-600/30 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:bg-sky-400/14 dark:border-sky-400/35 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                        : 'bg-transparent border-transparent text-slate-700 hover:bg-slate-900/[0.05] hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white',
                    )}
                  >
                    <span className="text-[13px] font-medium truncate leading-snug">
                      {conv.title}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <span>{formatRelativeTime(conv.updatedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{Math.max(1, Math.ceil(conv.messages.length / 2))} 轮方案</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    aria-label={`删除记录：${conv.title}`}
                    className="absolute right-2 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/12 dark:hover:text-rose-300 dark:hover:bg-rose-500/15 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer tools: Theme switcher, Dev Trace rail toggle, Settings */}
      <div className="p-3.5 border-t border-slate-900/10 dark:border-white/10 flex flex-col gap-2">
        {/* Compact 3-way Light / Dark / System theme segmented pill */}
        <div
          role="group"
          aria-label="切换浅色或深色主题"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/[0.05] border border-slate-900/[0.08] dark:bg-white/[0.04] dark:border-white/[0.08]"
        >
          {THEME_MODES.map((opt) => {
            const Icon = opt.icon;
            const active = themePreference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onThemeChange(opt.value)}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-200 cursor-pointer',
                  active
                    ? 'bg-white text-slate-950 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.14)] dark:bg-white/12 dark:text-white dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100',
                )}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {devMode && (
          <button
            type="button"
            aria-pressed={devPanelOpen}
            onClick={onToggleDevDrawer}
            className={cn(
              'w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-mono border transition-colors cursor-pointer',
              devPanelOpen
                ? 'text-sky-800 bg-sky-500/14 border-sky-600/35 dark:text-sky-200 dark:bg-sky-400/18 dark:border-sky-400/40'
                : 'text-sky-700 bg-sky-500/[0.07] border-sky-600/20 hover:bg-sky-500/14 dark:text-sky-300 dark:bg-sky-400/10 dark:border-sky-400/25 dark:hover:bg-sky-400/18',
            )}
          >
            <span className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>执行日志</span>
            </span>
            <span className="text-[10px] uppercase">{devPanelOpen ? '已展开' : 'TRACE'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-slate-800 bg-slate-900/[0.035] border border-slate-900/10 hover:bg-slate-900/[0.07] hover:border-slate-900/18 dark:text-slate-200 dark:bg-white/[0.04] dark:border-white/[0.09] dark:hover:bg-white/[0.09] dark:hover:border-white/[0.18] transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span>模型与偏好</span>
          </span>
          <span
            className={cn(
              'text-[11px]',
              hasChatKey && !demoMode
                ? 'text-emerald-700 dark:text-emerald-300'
                : demoMode
                  ? 'text-sky-700 dark:text-sky-300'
                  : 'text-amber-700 dark:text-amber-300',
            )}
          >
            {hasChatKey && !demoMode
              ? hasDecisionKey
                ? '双引擎就绪'
                : '对话已连'
              : demoMode
                ? '体验中'
                : '待配置'}
          </span>
        </button>
      </div>
    </div>
  );
}
