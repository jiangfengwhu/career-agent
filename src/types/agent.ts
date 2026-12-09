export type AgentPhase =
  | 'idle'
  | 'preparing'
  | 'routing'
  | 'reading'
  | 'composing'
  | 'done'
  | 'error'
  | 'aborted';

export interface PlaybookStep {
  id: string;
  timing: string;
  title: string;
  detail: string;
}

export interface PlaybookScript {
  id: string;
  label: string;
  tone: string;
  content: string;
  whyItWorks: string;
}

export interface WorkplacePlaybook {
  mode: 'playbook' | 'chat';
  title: string;
  urgency: 'calm' | 'timely' | 'urgent';
  coreVerdict: string;
  situationTags: string[];
  diagnosis: string;
  actionPlan: PlaybookStep[];
  scripts: PlaybookScript[];
  pitfalls: {
    doList: string[];
    dontList: string[];
  };
  followUps: string[];
  conversationalNote?: string;
}

/**
 * Internal-only reference to a selected corpus chapter.
 * Strictly NEVER rendered in user-facing UI; exposed exclusively in Dev Mode traces.
 */
export interface InternalChapterRef {
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  category: string;
  chapterId: string;
  chapterTitle: string;
  reason: string;
  charCount: number;
  probability?: number;
  confidence?: number;
}

export interface ChapterDecisionScore {
  questionKey: string;
  bookId: string;
  bookTitle: string;
  category: string;
  chapterId: string;
  chapterTitle: string;
  probability: number;
  confidence: number;
  selected: boolean;
}

export interface RouterDecision {
  situationSummary: string;
  needBooks: boolean;
  primaryDomain?: string;
  reasoning: string;
  selectedChapters: Array<{
    bookId: string;
    chapterId: string;
    reason: string;
  }>;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated?: boolean;
}

export interface TraceDecisionPayload {
  engine: 'gemini-decision-1' | 'openai-router' | 'demo-decision';
  endpoint: string;
  model: string;
  httpStatus?: number;
  threshold: number;
  needKnowledge?: { probability: number; confidence: number };
  primaryDomain?: {
    choice: string;
    confidence: number;
    probabilities?: Record<string, number>;
  };
  scores: ChapterDecisionScore[];
  requestPayload?: unknown;
  rawResponse?: string;
  usage?: TokenUsage;
}

export interface TraceLlmPayload {
  branch?: 'enhanced' | 'baseline';
  endpoint: string;
  model: string;
  temperature: number;
  stream: boolean;
  messages: Array<{ role: string; content: string }>;
  httpStatus?: number;
  rawResponse?: string;
  parsedDecision?: RouterDecision | null;
  ttftMs?: number;
  chunkCount?: number;
  charsPerSec?: number;
  usage?: TokenUsage;
}

export interface TraceStep {
  id: string;
  index: number;
  kind:
    | 'input'
    | 'catalog'
    | 'decision_api'
    | 'router_llm'
    | 'corpus_load'
    | 'synthesis_llm'
    | 'baseline_llm'
    | 'error';
  title: string;
  status: 'running' | 'success' | 'warning' | 'error';
  startedAt: number;
  endedAt?: number;
  durationMs?: number;
  summary: string;
  metadata?: Record<string, unknown>;
  decision?: TraceDecisionPayload;
  llm?: TraceLlmPayload;
  chaptersLoaded?: Array<{
    bookId: string;
    bookTitle: string;
    chapterId: string;
    chapterTitle: string;
    source: string;
    loadMs: number;
    charCount: number;
    truncated?: boolean;
    excerpt: string;
  }>;
  errorDetail?: {
    message: string;
    httpStatus?: number;
    diagnosis?: string;
    raw?: string;
  };
}

export interface AgentRunTrace {
  runId: string;
  conversationId: string;
  messageId: string;
  mode: 'live' | 'demo';
  corpusInjected: boolean;
  compareMode: boolean;
  decisionEngine: 'gemini-decision-1' | 'openai-router' | 'demo-decision' | 'skipped';
  userQuery: string;
  startedAt: number;
  endedAt?: number;
  totalDurationMs?: number;
  status: 'running' | 'success' | 'error' | 'aborted';
  primaryDomain?: string;
  selectedChapters: InternalChapterRef[];
  injectedChars: number;
  totalUsage: TokenUsage;
  baselineUsage?: TokenUsage;
  steps: TraceStep[];
}

export interface BaselineReply {
  content: string;
  status: 'streaming' | 'done' | 'error' | 'aborted';
  latencyMs?: number;
  ttftMs?: number;
  errorText?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** Raw text or fallback markdown content */
  content: string;
  /** Structured interactive workplace playbook (parsed progressively during streaming) */
  playbook?: WorkplacePlaybook | null;
  createdAt: number;
  status?: 'streaming' | 'done' | 'error' | 'aborted';
  phase?: AgentPhase;
  phaseLabel?: string;
  usedCorpus?: boolean;
  frameworkCount?: number;
  primaryDomain?: string;
  latencyMs?: number;
  baseline?: BaselineReply;
  traceId?: string;
  isDemo?: boolean;
  errorText?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}
