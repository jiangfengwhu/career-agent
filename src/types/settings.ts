export type AnswerStyle = 'balanced' | 'direct' | 'deep';
export type ThemePreference = 'system' | 'light' | 'dark';
export type DecisionEngineMode = 'gemini-decision' | 'openai-router';

export interface ProviderPreset {
  id: string;
  label: string;
  description: string;
  baseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
}

export interface AppSettings {
  // Chat synthesis model (OpenAI-compatible)
  providerId: string;
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  temperature: number;

  // Chapter selection Decision model (default: gemini-decision-1)
  decisionMode: DecisionEngineMode;
  decisionEndpoint: string;
  decisionModel: string;
  decisionApiKey: string;
  decisionThreshold: number;
  routerModel: string; // Optional OpenAI router fallback model

  // Corpus & Comparison controls
  injectCorpus: boolean;
  compareMode: boolean;
  maxChapters: number;
  maxContextChars: number;

  // Advisory preferences
  answerStyle: AnswerStyle;
  userBackground: string;
  themePreference: ThemePreference;
  devMode: boolean;
  demoModeEnabled: boolean;
}

export const DEFAULT_DECISION_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/decisions';
export const DEFAULT_DECISION_MODEL = 'gemini-decision-1';

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    description: '中文推理与表达扎实，支持浏览器直连',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    description: 'GPT 系列兼容接口',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    description: '开源大模型聚合服务',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    suggestedModels: ['Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3'],
  },
  {
    id: 'moonshot',
    label: 'Moonshot',
    description: '长上下文表现稳定',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-32k',
    suggestedModels: ['moonshot-v1-32k', 'moonshot-v1-8k'],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    description: '全球主流模型统一网关',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'google/gemini-2.5-flash'],
  },
  {
    id: 'ollama',
    label: '本地 Ollama',
    description: '本机私有部署，无需密钥',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:14b',
    suggestedModels: ['qwen2.5:14b', 'qwen2.5:7b', 'llama3.1:8b'],
  },
  {
    id: 'custom',
    label: '自定义兼容',
    description: '任意 OpenAI Chat Completions 接口',
    baseUrl: '',
    defaultModel: '',
    suggestedModels: [],
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  providerId: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  chatModel: 'deepseek-chat',
  temperature: 0.4,

  decisionMode: 'gemini-decision',
  decisionEndpoint: DEFAULT_DECISION_ENDPOINT,
  decisionModel: DEFAULT_DECISION_MODEL,
  decisionApiKey: '',
  decisionThreshold: 0.5,
  routerModel: '',

  injectCorpus: true,
  compareMode: false,
  maxChapters: 3,
  maxContextChars: 14000,

  answerStyle: 'balanced',
  userBackground: '',
  themePreference: 'system',
  devMode: false,
  demoModeEnabled: false,
};
