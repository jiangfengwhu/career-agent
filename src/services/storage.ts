import type { AgentRunTrace, ChatMessage, Conversation } from '@/types/agent';
import { DEFAULT_SETTINGS, type AppSettings } from '@/types/settings';
import { parsePlaybookStream } from '@/services/playbookParser';

const SETTINGS_KEY = 'zhice_settings_v1';
const CONVERSATIONS_KEY = 'zhice_conversations_v1';
const TRACES_KEY = 'zhice_traces_v1';
const MAX_STORED_TRACES = 25;

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, themePreference: 'dark' };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS, themePreference: 'dark' };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // storage unavailable
  }
}

/**
 * Safely normalizes stored conversations (including legacy formats from earlier builds)
 * so clicking any historical record always opens and renders cleanly.
 */
export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && c.id))
      .map((c) => {
        const rawMsgs = Array.isArray(c.messages) ? c.messages : [];
        const messages: ChatMessage[] = rawMsgs
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && m.id))
          .map((m) => {
            const content = typeof m.content === 'string' ? m.content : '';
            const status = m.status === 'streaming' ? 'done' : ((m.status as ChatMessage['status']) ?? 'done');
            const existingPlaybook =
              m.playbook && typeof m.playbook === 'object'
                ? (m.playbook as ChatMessage['playbook'])
                : m.role === 'assistant' && content.trim().startsWith('{')
                  ? parsePlaybookStream(content)
                  : undefined;

            return {
              id: String(m.id),
              role: m.role === 'user' ? 'user' : 'assistant',
              content,
              playbook: existingPlaybook ?? null,
              createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
              status,
              phase: status === 'done' ? 'done' : ((m.phase as ChatMessage['phase']) ?? 'done'),
              phaseLabel: typeof m.phaseLabel === 'string' ? m.phaseLabel : undefined,
              usedCorpus: typeof m.usedCorpus === 'boolean' ? m.usedCorpus : undefined,
              frameworkCount: typeof m.frameworkCount === 'number' ? m.frameworkCount : undefined,
              primaryDomain: typeof m.primaryDomain === 'string' ? m.primaryDomain : undefined,
              latencyMs: typeof m.latencyMs === 'number' ? m.latencyMs : undefined,
              baseline:
                m.baseline && typeof m.baseline === 'object'
                  ? {
                      content: String((m.baseline as Record<string, unknown>).content ?? ''),
                      status:
                        (m.baseline as Record<string, unknown>).status === 'streaming'
                          ? 'done'
                          : (((m.baseline as Record<string, unknown>).status as 'done' | 'error' | 'aborted') ?? 'done'),
                      latencyMs:
                        typeof (m.baseline as Record<string, unknown>).latencyMs === 'number'
                          ? ((m.baseline as Record<string, unknown>).latencyMs as number)
                          : undefined,
                      ttftMs:
                        typeof (m.baseline as Record<string, unknown>).ttftMs === 'number'
                          ? ((m.baseline as Record<string, unknown>).ttftMs as number)
                          : undefined,
                      errorText:
                        typeof (m.baseline as Record<string, unknown>).errorText === 'string'
                          ? ((m.baseline as Record<string, unknown>).errorText as string)
                          : undefined,
                    }
                  : undefined,
              traceId: typeof m.traceId === 'string' ? m.traceId : undefined,
              isDemo: typeof m.isDemo === 'boolean' ? m.isDemo : undefined,
              errorText: typeof m.errorText === 'string' ? m.errorText : undefined,
            };
          });

        return {
          id: String(c.id),
          title: String(c.title || '职场咨询记录'),
          createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
          updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
          messages,
        };
      });
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
  } catch {
    // ignore quota errors
  }
}

export function loadTraces(): AgentRunTrace[] {
  try {
    const raw = localStorage.getItem(TRACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AgentRunTrace[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTraces(traces: AgentRunTrace[]): void {
  try {
    localStorage.setItem(TRACES_KEY, JSON.stringify(traces.slice(0, MAX_STORED_TRACES)));
  } catch {
    // ignore quota errors
  }
}
