import type { TokenUsage } from '@/types/agent';
import { estimateTokens } from '@/services/corpusStore';

export interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionRequest {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface ChatCompletionResult {
  content: string;
  endpoint: string;
  httpStatus: number;
  latencyMs: number;
  usage: TokenUsage;
  rawResponse: string;
}

export interface StreamCompletionResult extends ChatCompletionResult {
  ttftMs: number;
  chunkCount: number;
  charsPerSec: number;
}

export class ApiClientError extends Error {
  httpStatus?: number;
  diagnosis: string;
  raw?: string;

  constructor(message: string, diagnosis: string, httpStatus?: number, raw?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.httpStatus = httpStatus;
    this.diagnosis = diagnosis;
    this.raw = raw;
  }
}

export function resolveChatEndpoint(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    throw new ApiClientError(
      '尚未填写模型服务地址',
      '请前往「模型连接」配置有效的 OpenAI 兼容服务地址（例如 https://api.deepseek.com/v1）。',
    );
  }
  if (cleaned.endsWith('/chat/completions')) {
    return cleaned;
  }
  return `${cleaned}/chat/completions`;
}

function buildHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const trimmedKey = apiKey.trim();
  if (trimmedKey) {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }
  return headers;
}

function diagnoseHttpError(status: number, bodyText: string, endpoint: string): string {
  if (status === 401) {
    return '访问密钥（API Key）无效或已过期，请核对密钥是否复制完整且无多余空格。';
  }
  if (status === 402) {
    return '当前账号余额不足或尚未开通对应额度，请前往服务商控制台检查账户状态。';
  }
  if (status === 403) {
    return '当前密钥没有访问该模型的权限，或所在网络区域受限。';
  }
  if (status === 404) {
    return `接口路径或模型名称不存在（请求地址：${endpoint}）。请检查服务地址是否需要包含 /v1 以及模型名称是否拼写正确。`;
  }
  if (status === 429) {
    return '请求过于频繁或触发服务商限流，请稍候片刻再试。';
  }
  if (status >= 500) {
    return '模型服务商服务端暂时不可用，请稍后重试或切换其他模型。';
  }
  if (bodyText.toLowerCase().includes('model')) {
    return '模型名称可能不受当前服务商支持，请在配置中确认可用的模型 ID。';
  }
  return `请求返回状态码 ${status}，请开启开发模式查看完整响应详情。`;
}

function estimateMessagesTokens(messages: OpenAIMessage[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content) + 6, 0);
}

export async function requestChatCompletion(
  req: ChatCompletionRequest,
): Promise<ChatCompletionResult> {
  const endpoint = resolveChatEndpoint(req.baseUrl);
  const start = performance.now();

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(req.apiKey),
      body: JSON.stringify({
        model: req.model.trim(),
        messages: req.messages,
        temperature: req.temperature ?? 0.3,
        ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
        stream: false,
      }),
      signal: req.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    throw new ApiClientError(
      '无法连接到模型服务',
      `浏览器请求未能到达接口（${msg}）。常见原因：1) 服务商接口未开启浏览器跨域 CORS 支持；2) 服务地址填写有误；3) 网络连接受阻。`,
      undefined,
      msg,
    );
  }

  const rawText = await response.text();
  const latencyMs = Math.round(performance.now() - start);

  if (!response.ok) {
    let errMsg = `模型服务返回错误 (${response.status})`;
    try {
      const parsedErr = JSON.parse(rawText) as { error?: { message?: string } };
      if (parsedErr.error?.message) {
        errMsg = parsedErr.error.message;
      }
    } catch {
      // keep raw
    }
    throw new ApiClientError(
      errMsg,
      diagnoseHttpError(response.status, rawText, endpoint),
      response.status,
      rawText.slice(0, 2000),
    );
  }

  let data: {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new ApiClientError(
      '模型返回了非 JSON 数据',
      '服务地址可能指向了网页而非 OpenAI 兼容 API，请确认地址末尾通常应包含 /v1。',
      response.status,
      rawText.slice(0, 1000),
    );
  }

  const content = data.choices?.[0]?.message?.content ?? '';
  const usage: TokenUsage = data.usage
    ? {
        promptTokens: data.usage.prompt_tokens ?? estimateMessagesTokens(req.messages),
        completionTokens: data.usage.completion_tokens ?? estimateTokens(content),
        totalTokens:
          data.usage.total_tokens ??
          (data.usage.prompt_tokens ?? 0) + (data.usage.completion_tokens ?? 0),
        estimated: false,
      }
    : {
        promptTokens: estimateMessagesTokens(req.messages),
        completionTokens: estimateTokens(content),
        totalTokens: estimateMessagesTokens(req.messages) + estimateTokens(content),
        estimated: true,
      };

  return {
    content,
    endpoint,
    httpStatus: response.status,
    latencyMs,
    usage,
    rawResponse: rawText,
  };
}

export async function streamChatCompletion(
  req: ChatCompletionRequest,
  onChunk: (delta: string, accumulated: string) => void,
): Promise<StreamCompletionResult> {
  const endpoint = resolveChatEndpoint(req.baseUrl);
  const start = performance.now();

  const sendStreamRequest = async (includeUsage: boolean): Promise<Response> => {
    return fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(req.apiKey),
      body: JSON.stringify({
        model: req.model.trim(),
        messages: req.messages,
        temperature: req.temperature ?? 0.4,
        ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
        stream: true,
        ...(includeUsage ? { stream_options: { include_usage: true } } : {}),
      }),
      signal: req.signal,
    });
  };

  let response: Response;
  try {
    response = await sendStreamRequest(true);
    // Some OpenAI-compatible gateways reject stream_options with 400/422; gracefully retry without it
    if ((response.status === 400 || response.status === 422) && !req.signal?.aborted) {
      const checkText = await response.clone().text();
      if (checkText.toLowerCase().includes('stream_options')) {
        response = await sendStreamRequest(false);
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    throw new ApiClientError(
      '流式连接模型服务失败',
      `浏览器未能建立流式连接（${msg}）。请检查网络或服务商是否允许浏览器跨域（CORS）请求。`,
      undefined,
      msg,
    );
  }

  if (!response.ok) {
    const rawErr = await response.text();
    let errMsg = `模型服务返回错误 (${response.status})`;
    try {
      const parsed = JSON.parse(rawErr) as { error?: { message?: string } };
      if (parsed.error?.message) errMsg = parsed.error.message;
    } catch {
      // ignore
    }
    throw new ApiClientError(
      errMsg,
      diagnoseHttpError(response.status, rawErr, endpoint),
      response.status,
      rawErr.slice(0, 2000),
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  // Fallback if provider ignored stream:true and returned application/json
  if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
    const rawText = await response.text();
    const latencyMs = Math.round(performance.now() - start);
    const data = JSON.parse(rawText) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const full = data.choices?.[0]?.message?.content ?? '';
    if (full) onChunk(full, full);
    const promptTokens = data.usage?.prompt_tokens ?? estimateMessagesTokens(req.messages);
    const completionTokens = data.usage?.completion_tokens ?? estimateTokens(full);
    return {
      content: full,
      endpoint,
      httpStatus: response.status,
      latencyMs,
      ttftMs: latencyMs,
      chunkCount: 1,
      charsPerSec: latencyMs > 0 ? Math.round((full.length / latencyMs) * 1000) : full.length,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: data.usage?.total_tokens ?? promptTokens + completionTokens,
        estimated: !data.usage,
      },
      rawResponse: rawText,
    };
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new ApiClientError('浏览器不支持流式响应体读取', '请尝试更新浏览器后重试。');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let ttftMs = 0;
  let chunkCount = 0;
  let reportedUsage: TokenUsage | null = null;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(':')) continue;
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;

        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{
              delta?: { content?: string | null; reasoning_content?: string | null };
            }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          };
          if (parsed.usage) {
            reportedUsage = {
              promptTokens: parsed.usage.prompt_tokens ?? estimateMessagesTokens(req.messages),
              completionTokens: parsed.usage.completion_tokens ?? estimateTokens(accumulated),
              totalTokens:
                parsed.usage.total_tokens ??
                (parsed.usage.prompt_tokens ?? 0) + (parsed.usage.completion_tokens ?? 0),
              estimated: false,
            };
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            if (ttftMs === 0) {
              ttftMs = Math.round(performance.now() - start);
            }
            chunkCount += 1;
            accumulated += delta;
            onChunk(delta, accumulated);
          }
        } catch {
          // ignore malformed partial SSE line
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  const latencyMs = Math.round(performance.now() - start);
  const effectiveTtft = ttftMs || latencyMs;
  const promptTokens = estimateMessagesTokens(req.messages);
  const completionTokens = estimateTokens(accumulated);
  const usage: TokenUsage = reportedUsage ?? {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: true,
  };

  const genTimeMs = Math.max(1, latencyMs - effectiveTtft);
  const charsPerSec = Math.round((accumulated.length / genTimeMs) * 1000);

  return {
    content: accumulated,
    endpoint,
    httpStatus: response.status,
    latencyMs,
    ttftMs: effectiveTtft,
    chunkCount,
    charsPerSec,
    usage,
    rawResponse: accumulated,
  };
}

export async function testApiConnection(
  baseUrl: string,
  apiKey: string,
  model: string,
): Promise<{ ok: boolean; latencyMs: number; reply?: string; error?: string; diagnosis?: string }> {
  try {
    const res = await requestChatCompletion({
      baseUrl,
      apiKey,
      model,
      messages: [{ role: 'user', content: '请只回复两个字：连通' }],
      temperature: 0,
      maxTokens: 16,
    });
    return { ok: true, latencyMs: res.latencyMs, reply: res.content.trim() };
  } catch (err) {
    if (err instanceof ApiClientError) {
      return { ok: false, latencyMs: 0, error: err.message, diagnosis: err.diagnosis };
    }
    return {
      ok: false,
      latencyMs: 0,
      error: err instanceof Error ? err.message : '连接测试失败',
      diagnosis: '请检查网络环境与接口参数。',
    };
  }
}
