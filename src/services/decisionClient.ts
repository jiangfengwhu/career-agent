import type { BookCatalogItem } from '@/types/corpus';
import type { ChapterDecisionScore, TokenUsage } from '@/types/agent';
import { ApiClientError } from '@/services/openaiClient';
import { estimateTokens } from '@/services/corpusStore';

interface DecisionNoulQuestion {
  type: 'noul';
  instructions: string;
}

interface DecisionChoiceQuestion {
  type: 'choice';
  instructions: string;
  criteria: Record<string, string>;
}

type DecisionQuestion = DecisionNoulQuestion | DecisionChoiceQuestion;

interface DecisionApiResponse {
  answers?: Record<
    string,
    {
      type: 'noul' | 'choice' | 'score';
      noul?: number;
      choice?: string;
      probabilities?: Record<string, number>;
      score?: number;
      confidence?: number;
    }
  >;
  usage?: {
    total_tokens?: number;
    total_input_tokens?: number;
    total_output_tokens?: number;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export interface GeminiDecisionResult {
  endpoint: string;
  model: string;
  httpStatus: number;
  latencyMs: number;
  needKnowledge: { probability: number; confidence: number };
  primaryDomain: {
    choice: string;
    confidence: number;
    probabilities?: Record<string, number>;
  };
  scores: ChapterDecisionScore[];
  usage: TokenUsage;
  requestPayload: Record<string, unknown>;
  rawResponse: string;
}

const DOMAIN_DESCRIPTIONS: Record<string, string> = {
  向上管理: '与直属上级对齐预期、应对临时加塞、汇报进展或坏消息、向上争取资源与授权。',
  沟通谈判: '跨部门协作推进、防范推诿甩锅、给同事提建设性反馈、处理会议冲突、谈薪与职级谈判。',
  晋升成长: '晋升答辩与述职价值提炼、接手模糊项目破局、从骨干转型首次带团队、提升职场可见度。',
  效率与边界: '高杠杆优先级管理、摆脱低效忙碌与会议内耗、建立下班休息边界、缓解职业倦怠与去留评估。',
  通用职场咨询: '泛化寒暄、跨领域综合话题，或以上四个主题均未明确覆盖的其他问题。',
};

function diagnoseDecisionError(status: number, body: string): string {
  if (status === 400) {
    return 'Decision 请求参数格式不被服务端接受，请检查模型名称（默认 gemini-decision-1）及接口地址。';
  }
  if (status === 401 || status === 403) {
    return 'Decision API Key 无效或没有 gemini-decision-1 的访问权限，请在 Google AI Studio 确认密钥状态。';
  }
  if (status === 404) {
    return '未找到 Decisions API 端点，请确认地址为 https://generativelanguage.googleapis.com/v1beta/decisions。';
  }
  if (status === 429) {
    return 'Decision API 触发频率限制，请稍候重试。';
  }
  if (status >= 500) {
    return 'Google Decisions API 服务端暂时繁忙，请稍后重试。';
  }
  return `Decision API 返回 HTTP ${status}（${body.slice(0, 140)}）。`;
}

/**
 * Evaluates all corpus chapters in parallel using Google's Gemini Decisions API
 * (`gemini-decision-1`), returning calibrated per-chapter probabilities and confidence
 * in a single forward pass with zero generated output tokens.
 */
export async function runGeminiChapterDecision(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  userQuery: string;
  historyBrief: string;
  userBackground?: string;
  books: BookCatalogItem[];
  threshold: number;
  maxChapters: number;
  signal?: AbortSignal;
}): Promise<GeminiDecisionResult> {
  const {
    endpoint,
    apiKey,
    model,
    userQuery,
    historyBrief,
    userBackground,
    books,
    threshold,
    maxChapters,
    signal,
  } = params;

  const trimmedEndpoint = endpoint.trim();
  const trimmedKey = apiKey.trim();
  const trimmedModel = model.trim() || 'gemini-decision-1';

  if (!trimmedEndpoint) {
    throw new ApiClientError('未配置 Decision 接口地址', '请填写 Gemini Decisions API 地址。');
  }
  if (!trimmedKey) {
    throw new ApiClientError('未填写 Decision API Key', '请在设置中填入用于 gemini-decision-1 的 API Key。');
  }

  // Flatten chapters with stable keys
  const flatChapters: Array<{
    key: string;
    bookId: string;
    bookTitle: string;
    category: string;
    chapterId: string;
    chapterTitle: string;
    instructions: string;
  }> = [];

  const categories = new Set<string>();
  let idx = 0;
  for (const book of books) {
    categories.add(book.category);
    for (const ch of book.chapters) {
      const key = `ch_${String(idx).padStart(3, '0')}`;
      idx += 1;
      const scenariosText =
        ch.scenarios.length > 0 ? ` Applicable scenarios: ${ch.scenarios.join(' / ')}.` : '';
      const keywordsText =
        ch.keywords.length > 0 ? ` Keywords: ${ch.keywords.join(', ')}.` : '';

      flatChapters.push({
        key,
        bookId: book.id,
        bookTitle: book.title,
        category: book.category,
        chapterId: ch.id,
        chapterTitle: ch.title,
        instructions: `Does the user's workplace situation directly benefit from reading this chapter? Chapter "${ch.title}" (Domain: ${book.category}). Summary: ${ch.summary}.${scenariosText}${keywordsText}`,
      });
    }
  }

  const domainCriteria: Record<string, string> = {};
  for (const cat of categories) {
    domainCriteria[cat] = DOMAIN_DESCRIPTIONS[cat] ?? `与「${cat}」相关的职场问题与策略。`;
  }
  domainCriteria['通用职场咨询'] = DOMAIN_DESCRIPTIONS['通用职场咨询'];

  const questions: Record<string, DecisionQuestion> = {
    need_knowledge: {
      type: 'noul',
      instructions:
        'Does the user ask a substantive workplace, communication, management, career advancement, or work-boundary question that benefits from specialized frameworks (answer No if it is merely a brief greeting like hello or asking who you are)?',
    },
    primary_domain: {
      type: 'choice',
      instructions: 'Which workplace advisory domain best characterizes the user message?',
      criteria: domainCriteria,
    },
  };

  for (const item of flatChapters) {
    questions[item.key] = {
      type: 'noul',
      instructions: item.instructions,
    };
  }

  const inputParts: string[] = [];
  if (userBackground?.trim()) {
    inputParts.push(`[User Background]\n${userBackground.trim()}`);
  }
  if (historyBrief.trim()) {
    inputParts.push(`[Recent Conversation]\n${historyBrief.trim()}`);
  }
  inputParts.push(`[Current User Question]\n${userQuery.trim()}`);
  const sharedInput = inputParts.join('\n\n');

  const requestPayload = {
    model: trimmedModel,
    input: sharedInput,
    questions,
  };

  const start = performance.now();
  let response: Response;
  try {
    response = await fetch(trimmedEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': trimmedKey,
      },
      body: JSON.stringify(requestPayload),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    const msg = err instanceof Error ? err.message : String(err);
    throw new ApiClientError(
      '无法连接 Gemini Decisions API',
      `浏览器直连 ${trimmedEndpoint} 失败（${msg}）。请检查网络代理或跨域访问状态。`,
      undefined,
      msg,
    );
  }

  const rawResponse = await response.text();
  const latencyMs = Math.round(performance.now() - start);

  if (!response.ok) {
    let errMsg = `Decision API 错误 (${response.status})`;
    try {
      const parsedErr = JSON.parse(rawResponse) as DecisionApiResponse;
      if (parsedErr.error?.message) errMsg = parsedErr.error.message;
    } catch {
      // ignore
    }
    throw new ApiClientError(
      errMsg,
      diagnoseDecisionError(response.status, rawResponse),
      response.status,
      rawResponse.slice(0, 2000),
    );
  }

  let data: DecisionApiResponse;
  try {
    data = JSON.parse(rawResponse) as DecisionApiResponse;
  } catch {
    throw new ApiClientError(
      'Decision API 返回了非 JSON 响应',
      '请确认 Decision 接口地址正确指向 v1beta/decisions。',
      response.status,
      rawResponse.slice(0, 1000),
    );
  }

  const answers = data.answers ?? {};
  const needAns = answers.need_knowledge;
  const needKnowledge = {
    probability: typeof needAns?.noul === 'number' ? needAns.noul : 0.85,
    confidence: typeof needAns?.confidence === 'number' ? needAns.confidence : 0.8,
  };

  const domainAns = answers.primary_domain;
  const primaryDomain = {
    choice: domainAns?.choice || '职场策略分析',
    confidence: typeof domainAns?.confidence === 'number' ? domainAns.confidence : 0.75,
    probabilities: domainAns?.probabilities,
  };

  const scores: ChapterDecisionScore[] = flatChapters.map((item) => {
    const ans = answers[item.key];
    return {
      questionKey: item.key,
      bookId: item.bookId,
      bookTitle: item.bookTitle,
      category: item.category,
      chapterId: item.chapterId,
      chapterTitle: item.chapterTitle,
      probability: typeof ans?.noul === 'number' ? ans.noul : 0,
      confidence: typeof ans?.confidence === 'number' ? ans.confidence : 0,
      selected: false,
    };
  });

  scores.sort((a, b) => b.probability - a.probability);

  if (needKnowledge.probability >= 0.45) {
    let picked = 0;
    for (const item of scores) {
      if (picked >= maxChapters) break;
      if (item.probability >= threshold) {
        item.selected = true;
        picked += 1;
      }
    }
    // If knowledge is clearly needed but every chapter fell slightly below threshold, pick top 1 if >= 0.3
    if (picked === 0 && scores[0] && scores[0].probability >= 0.3) {
      scores[0].selected = true;
    }
  }

  const estimatedIn = estimateTokens(JSON.stringify(requestPayload));
  const usage: TokenUsage = data.usage
    ? {
        promptTokens: data.usage.total_input_tokens ?? data.usage.total_tokens ?? estimatedIn,
        completionTokens: data.usage.total_output_tokens ?? 0,
        totalTokens: data.usage.total_tokens ?? data.usage.total_input_tokens ?? estimatedIn,
        estimated: false,
      }
    : {
        promptTokens: estimatedIn,
        completionTokens: 0,
        totalTokens: estimatedIn,
        estimated: true,
      };

  return {
    endpoint: trimmedEndpoint,
    model: trimmedModel,
    httpStatus: response.status,
    latencyMs,
    needKnowledge,
    primaryDomain,
    scores,
    usage,
    requestPayload,
    rawResponse,
  };
}

export async function testDecisionConnection(
  endpoint: string,
  apiKey: string,
  model: string,
): Promise<{
  ok: boolean;
  latencyMs: number;
  summary?: string;
  error?: string;
  diagnosis?: string;
}> {
  const trimmedEndpoint = endpoint.trim();
  const trimmedKey = apiKey.trim();
  const trimmedModel = model.trim() || 'gemini-decision-1';

  if (!trimmedEndpoint || !trimmedKey) {
    return {
      ok: false,
      latencyMs: 0,
      error: '请填写 Decision 接口地址与 API Key',
      diagnosis: '需要有效的 Google AI Studio Key 才能调用 gemini-decision-1。',
    };
  }

  const start = performance.now();
  try {
    const res = await fetch(trimmedEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': trimmedKey,
      },
      body: JSON.stringify({
        model: trimmedModel,
        input: '老板临时加塞了紧急需求，我手头的上线项目排期已经满了。',
        questions: {
          workplace_issue: {
            type: 'noul',
            instructions: 'Is this a workplace prioritization issue?',
          },
        },
      }),
    });

    const text = await res.text();
    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(text) as DecisionApiResponse;
        if (parsed.error?.message) msg = parsed.error.message;
      } catch {
        // ignore
      }
      return {
        ok: false,
        latencyMs,
        error: msg,
        diagnosis: diagnoseDecisionError(res.status, text),
      };
    }

    const parsed = JSON.parse(text) as DecisionApiResponse;
    const prob = parsed.answers?.workplace_issue?.noul;
    return {
      ok: true,
      latencyMs,
      summary:
        typeof prob === 'number'
          ? `${trimmedModel} 判定概率 ${(prob * 100).toFixed(1)}% · 0 output tokens`
          : `${trimmedModel} 响应正常`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      latencyMs: 0,
      error: '无法连接 Decision 接口',
      diagnosis: `网络或跨域受阻（${msg}）。请检查网络代理或接口 URL。`,
    };
  }
}
