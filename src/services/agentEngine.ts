import type {
  AgentPhase,
  AgentRunTrace,
  ChapterDecisionScore,
  ChatMessage,
  InternalChapterRef,
  RouterDecision,
  TokenUsage,
  TraceStep,
  WorkplacePlaybook,
} from '@/types/agent';
import type { BookCatalogItem } from '@/types/corpus';
import type { AnswerStyle, AppSettings } from '@/types/settings';
import {
  buildCompactCatalogPrompt,
  estimateTokens,
  loadChapterContent,
} from '@/services/corpusStore';
import {
  ApiClientError,
  requestChatCompletion,
  resolveChatEndpoint,
  streamChatCompletion,
  type OpenAIMessage,
} from '@/services/openaiClient';
import { runGeminiChapterDecision } from '@/services/decisionClient';
import {
  parsePlaybookStream,
  summarizePlaybookForHistory,
} from '@/services/playbookParser';

export interface AgentCallbacks {
  onPhaseChange: (phase: AgentPhase, label: string) => void;
  onStrategyReady: (info: {
    usedCorpus: boolean;
    frameworkCount: number;
    primaryDomain?: string;
  }) => void;
  onContentDelta: (
    delta: string,
    accumulated: string,
    playbook: WorkplacePlaybook | null,
  ) => void;
  onBaselineDelta?: (delta: string, accumulated: string) => void;
  onBaselineDone?: (info: {
    status: 'done' | 'error' | 'aborted';
    latencyMs?: number;
    ttftMs?: number;
    errorText?: string;
  }) => void;
  onTraceUpdate: (trace: AgentRunTrace) => void;
}

export interface RunAgentParams {
  conversationId: string;
  messageId: string;
  userQuery: string;
  history: ChatMessage[];
  books: BookCatalogItem[];
  settings: AppSettings;
  signal: AbortSignal;
  callbacks: AgentCallbacks;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function sumUsage(a: TokenUsage, b?: TokenUsage): TokenUsage {
  if (!b) return a;
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    completionTokens: a.completionTokens + b.completionTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    estimated: Boolean(a.estimated || b.estimated),
  };
}

function buildStyleDirective(style: AnswerStyle): string {
  switch (style) {
    case 'direct':
      return '表达风格：直接干练，结论锋利，去掉客套，优先给出能立刻发出的话术与动作清单。';
    case 'deep':
      return '表达风格：深度拆解，既给出具体话术与动作，也点透背后组织博弈与对方心理动机。';
    default:
      return '表达风格：沉稳务实，先精准接住用户真实处境，再给出有分寸感、可直接落地的话术与步骤。';
  }
}

function buildRouterSystemPrompt(maxChapters: number): string {
  return `你是职场顾问系统的【内部决策模块】。
请根据用户当前职场问题与上下文，从内部方法论目录中挑选最契合的 1 到 ${maxChapters} 个章节。
若仅为简单打招呼，设 needBooks 为 false，selectedChapters 为 []。
必须只输出合法 JSON 对象：
{
  "situationSummary": "简短概括处境（12~25字）",
  "primaryDomain": "从 向上管理 / 沟通谈判 / 晋升成长 / 效率与边界 / 通用职场咨询 中选一项",
  "needBooks": true,
  "reasoning": "简述选章理由",
  "selectedChapters": [
    {
      "bookId": "真实bookId",
      "chapterId": "真实chapterId",
      "reason": "该章节解决的核心问题"
    }
  ]
}`;
}

/**
 * Structured Playbook Synthesizer Prompt:
 * - Produces a rich, scannable executive JSON deliverable (rendered as interactive cards, scripts, plan steps, and pitfalls)
 * - Strictly desensitized: NEVER names any book titles, chapter names, or authors
 */
function buildStructuredEnhancedSystemPrompt(
  style: AnswerStyle,
  userBackground: string,
  loadedChapters: Array<{ content: string; category: string }>,
): string {
  const personaPart = userBackground.trim()
    ? `\n【用户背景】\n${userBackground.trim()}\n请让案例、称谓与话术尺度贴合该角色。\n`
    : '';

  const schemaSpec = `【强制结构化 JSON 输出规范】
必须**只输出一个合法 JSON 对象**（不要用 \`\`\`json 代码块包裹，不要在 JSON 前后输出任何多余文字）。
如果是普通职场问题，输出完整可执行方案 JSON：
{
  "mode": "playbook",
  "title": "6~14字精炼方案标题（例如：临时加塞需求的优先级协商方案）",
  "urgency": "calm | timely | urgent（calm=从容铺垫，timely=尽快对齐，urgent=立即止损）",
  "coreVerdict": "一句话点透核心矛盾与破局关键（25~55字，一针见血，帮用户瞬间抓到重点）",
  "situationTags": ["2~3个4字以内处境标签，如：预期错位、带宽冲突、向上协商"],
  "diagnosis": "2~3句冷静透彻的底层原因拆解（80~140字），帮用户看清对方在想什么、局势为什么卡住",
  "actionPlan": [
    {
      "timing": "执行时机，如：立刻（10分钟内） / 今天下午 / 本周内",
      "title": "清晰的动作标题（8~16字）",
      "detail": "具体可执行的做法与衡量标准（45~90字）"
    }
  ],
  "scripts": [
    {
      "label": "适用场景标签，如：微信/群里文字回复、当面沟通版、对方坚持不让步时",
      "tone": "语气标签，如：专业稳重 / 温和坚定 / 理性博弈",
      "content": "可直接复制微调后发出的真实逐字话术（自然口语化，不要像机器人公文，60~150字）",
      "whyItWorks": "一句话点出这段话术的心理支点（20~45字）"
    }
  ],
  "pitfalls": {
    "doList": ["2~3条明确加分动作（每条15~32字）"],
    "dontList": ["2~3条绝对不能踩的红线坑（每条15~32字）"]
  },
  "followUps": ["3条用户可能紧接着想追问的具体细化方向（每条12~24字，可直接点击发送）"]
}

如果用户只是简单打招呼或非职场问题，输出：
{
  "mode": "chat",
  "title": "职策顾问",
  "urgency": "calm",
  "coreVerdict": "简短友好的欢迎语",
  "situationTags": [],
  "diagnosis": "",
  "actionPlan": [],
  "scripts": [],
  "pitfalls": { "doList": [], "dontList": [] },
  "conversationalNote": "自然亲切的回复，邀请用户描述具体职场局面",
  "followUps": ["3条典型职场问题快捷入口"]
}`;

  const confidentialityRule = `【严格脱敏与品质红线】
1. 严禁在任何字段中出现书名、章节标题、作者名，也严禁出现“某书指出”“参考资料”“知识库”“语料”等暴露来源的措辞。
2. 请将下方内部实战方法彻底内化为你作为顶级高管教练的原创洞察，转化为量身定制的具体行动与逐字话术。
3. 严禁使用破折号（—），语言精准克制、杜绝正确但无用的废话。
4. actionPlan 给 3~4 步，scripts 给 2~3 套不同场景/压力等级的话术，确保用户拿去就能解决眼前难题。`;

  if (loadedChapters.length === 0) {
    return `你是「职策」，一位沉稳清醒、经验丰富的资深职场决策顾问。
${buildStyleDirective(style)}
${personaPart}
${confidentialityRule}
${schemaSpec}`;
  }

  const materialBlocks = loadedChapters
    .map(
      (ch, idx) =>
        `=== 内部专有方法论 #${idx + 1}（领域：${ch.category}）===\n${ch.content}\n=== 方法论 #${idx + 1} 结束 ===`,
    )
    .join('\n\n');

  return `你是「职策」，一位专注帮职场人解决高难度现实局面的顶级决策顾问。
下方为你已精准调取的内部实战方法论，请深度吸收其中的核心框架、谈判逻辑、话术结构与避坑要点，并完全贴合用户当前处境输出结构化完整方案。

${buildStyleDirective(style)}
${personaPart}
${confidentialityRule}
${schemaSpec}

【内部专有实战方法论（仅供深度内化，严禁暴露任何来源与书名）】
${materialBlocks}`;
}

export function buildBaselineSystemPrompt(style: AnswerStyle, userBackground: string): string {
  const personaPart = userBackground.trim() ? `\n用户背景：${userBackground.trim()}。` : '';
  return `你是一位通用职场助手，请根据用户描述的职场问题直接给出回答。
${buildStyleDirective(style)}${personaPart}
请用清晰的中文自然回复。`;
}

export function parseRouterJson(raw: string): RouterDecision | null {
  const trimmed = raw.trim();
  const candidates: string[] = [trimmed];
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) candidates.push(fenceMatch[1].trim());
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }
  for (const candidate of candidates) {
    try {
      const obj = JSON.parse(candidate) as Record<string, unknown>;
      if (obj && typeof obj === 'object') {
        const rawList = Array.isArray(obj.selectedChapters) ? obj.selectedChapters : [];
        const selectedChapters = rawList
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            bookId: String(item.bookId ?? '').trim(),
            chapterId: String(item.chapterId ?? '').trim(),
            reason: String(item.reason ?? '契合当前处境').trim(),
          }))
          .filter((item) => item.bookId && item.chapterId);

        return {
          situationSummary: String(obj.situationSummary ?? '').trim(),
          primaryDomain: obj.primaryDomain ? String(obj.primaryDomain).trim() : undefined,
          needBooks: typeof obj.needBooks === 'boolean' ? obj.needBooks : selectedChapters.length > 0,
          reasoning: String(obj.reasoning ?? '').trim(),
          selectedChapters,
        };
      }
    } catch {
      // try next
    }
  }
  return null;
}

function buildCompactHistory(history: ChatMessage[], limit = 6): OpenAIMessage[] {
  return history
    .filter((m) => m.status !== 'error' && (m.content.trim().length > 0 || Boolean(m.playbook)))
    .slice(-limit)
    .map((m) => {
      const text = m.playbook ? summarizePlaybookForHistory(m.playbook) : m.content;
      return {
        role: m.role,
        content: text.length > 900 ? `${text.slice(0, 900)}…` : text,
      };
    });
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function scoreChaptersLocally(
  query: string,
  books: BookCatalogItem[],
  maxChapters: number,
  threshold: number,
): {
  needKnowledge: { probability: number; confidence: number };
  primaryDomain: string;
  scores: ChapterDecisionScore[];
  picks: InternalChapterRef[];
} {
  const clean = query.trim();
  const isGreeting =
    clean.length <= 10 && /^(你好|您好|hi|hello|在吗|你是谁|介绍一下|测试|hey)/i.test(clean);

  const normalized = clean.toLowerCase().replace(/[\s，。？！、,.?!；;：:“”"'()（）]/g, '');
  const bigrams = new Set<string>();
  for (let i = 0; i < normalized.length - 1; i++) {
    bigrams.add(normalized.slice(i, i + 2));
  }

  let idx = 0;
  const rawScored: Array<{
    key: string;
    rawScore: number;
    matchedTerms: string[];
    book: BookCatalogItem;
    ch: BookCatalogItem['chapters'][number];
  }> = [];

  for (const book of books) {
    for (const ch of book.chapters) {
      const key = `ch_${String(idx).padStart(3, '0')}`;
      idx += 1;
      let rawScore = 0;
      const matchedTerms: string[] = [];

      if (!isGreeting) {
        for (const kw of ch.keywords) {
          if (clean.includes(kw)) {
            rawScore += 20;
            matchedTerms.push(kw);
          }
        }
        for (const tag of book.tags) {
          if (clean.includes(tag)) rawScore += 8;
        }
        const pool = `${book.category} ${ch.title} ${ch.summary} ${ch.scenarios.join(' ')} ${ch.keywords.join(' ')}`.toLowerCase();
        for (const bg of bigrams) {
          if (pool.includes(bg)) rawScore += 2;
        }
      }
      rawScored.push({ key, rawScore, matchedTerms, book, ch });
    }
  }

  const maxRaw = Math.max(24, ...rawScored.map((s) => s.rawScore));
  const scores: ChapterDecisionScore[] = rawScored
    .map((item) => {
      const prob = isGreeting
        ? 0.04
        : Math.min(0.97, Math.max(0.05, Number((item.rawScore / maxRaw).toFixed(2))));
      const conf = Number(Math.min(0.96, 0.55 + Math.abs(prob - 0.5) * 0.8).toFixed(2));
      return {
        questionKey: item.key,
        bookId: item.book.id,
        bookTitle: item.book.title,
        category: item.book.category,
        chapterId: item.ch.id,
        chapterTitle: item.ch.title,
        probability: prob,
        confidence: conf,
        selected: false,
      };
    })
    .sort((a, b) => b.probability - a.probability);

  const picks: InternalChapterRef[] = [];
  if (!isGreeting) {
    for (const sc of scores) {
      if (picks.length >= maxChapters) break;
      if (sc.probability >= threshold || (picks.length === 0 && sc.probability >= 0.25)) {
        sc.selected = true;
        const found = rawScored.find((r) => r.key === sc.questionKey)!;
        picks.push({
          bookId: found.book.id,
          bookTitle: found.book.title,
          bookAuthor: found.book.author,
          category: found.book.category,
          chapterId: found.ch.id,
          chapterTitle: found.ch.title,
          reason:
            found.matchedTerms.length > 0
              ? `命中核心维度「${found.matchedTerms.slice(0, 2).join('、')}」`
              : found.ch.summary.slice(0, 32),
          charCount: found.ch.charCount,
          probability: sc.probability,
          confidence: sc.confidence,
        });
      }
    }
  }

  return {
    needKnowledge: {
      probability: isGreeting ? 0.06 : 0.94,
      confidence: isGreeting ? 0.92 : 0.95,
    },
    primaryDomain: picks[0]?.category ?? '通用职场咨询',
    scores,
    picks,
  };
}

/**
 * Generates a rich, high-precision structured WorkplacePlaybook in Demo Mode,
 * tailored to whichever internal chapters were selected (completely desensitized).
 */
function buildDemoPlaybook(
  query: string,
  primaryDomain: string,
  loadedChapters: Array<{ category: string; takeaways: string[]; content: string }>,
): WorkplacePlaybook {
  if (loadedChapters.length === 0) {
    return {
      mode: 'chat',
      title: '职策顾问',
      urgency: 'calm',
      coreVerdict: '把你的职场具体局面讲给我，我为你拆出可直接落地的完整方案。',
      situationTags: [],
      diagnosis: '',
      actionPlan: [],
      scripts: [],
      pitfalls: { doList: [], dontList: [] },
      conversationalNote:
        '你好，我是你的专属职场决策顾问。你可以直接描述眼下让你拿不准的真实处境，比如向上需求博弈、跨部门推进卡点、晋升述职提炼或边界管理。我会给出局面定性、分步路线图和能直接复制使用的话术。',
      followUps: [
        '老板临时加塞急活，手头项目已满怎么回？',
        '晋升答辩快到了，怎么把琐碎工作讲出价值？',
        '跨部门协作总拖延还甩锅，怎么立规矩？',
      ],
    };
  }

  const primary = loadedChapters[0];
  const scriptMatches = primary.content.match(/[“"][^”"\n]{18,170}[”"]/g) ?? [];
  const extractedScript = scriptMatches[0]?.replace(/^[“"]|[”"]$/g, '');

  if (query.includes('加塞') || query.includes('急活') || primaryDomain === '向上管理') {
    return {
      mode: 'playbook',
      title: '临时加塞需求的优先级重排方案',
      urgency: 'timely',
      coreVerdict:
        '不要把对话变成“你和老板的对抗”，而是把时间账本摊开，请老板和你一起做优先级取舍。',
      situationTags: ['带宽冲突', '预期重排', '向上协商'],
      diagnosis:
        '上级频繁临时派活，大多数时候并非刻意压榨，而是他脑子里没有你的实时工时账本。直接说“太忙做不了”会被解读为推诿；不声不响硬扛一旦延期或出错，反而会损害你的靠谱口碑。破局关键在于用客观排期把“拒绝”转化为“带选项的决策邀请”。',
      actionPlan: [
        {
          id: 'step-1',
          timing: '立刻（5分钟内）',
          title: '盘点今明两天硬排期与工时缺口',
          detail:
            '快速写下当前排在最前面的 2 个高优交付项、各自还需几小时，以及新任务做到可用标准的大致耗时，做到用客观数字说话而非靠嘴喊累。',
        },
        {
          id: 'step-2',
          timing: '15 分钟内回复',
          title: '用“承接 + 摊牌 + 给选项”发消息对齐',
          detail:
            '先肯定新任务的重要度消除对方防御，再亮出排期冲突，并主动给出“保新缓旧”与“先交精简核心版”两个可拍板选项，明确标注你的倾向推荐。',
        },
        {
          id: 'step-3',
          timing: '老板拍板后',
          title: '同步受影响方并建立周一重点看板',
          detail:
            '若老板选了顺延旧项，立刻在对应项目群同步调整后的时间点留痕；此后每周一上午主动发 5 行本周重点排期，从源头减少盲目插队。',
        },
      ],
      scripts: [
        {
          id: 'script-1',
          label: '微信 / 群里直接回复',
          tone: '专业稳重',
          content:
            extractedScript ||
            '明白，这个紧急事项明天上午用确实关键。我刚核对了一下今明两天的排期：手头正在收尾 A 项目上线核验（约 4 小时）和 B 模块复盘（约 3 小时），新材料做到能外发的质量约需 5 小时。为了保住质量，建议两个方案：方案一我先切过去保明早 10 点前交新材料，A 项目顺延半天到周五上午；方案二今天先出一版 3 页核心精简版顶住明早的会，其余两项不延期。我更倾向方案二风险最小，您看按哪个推进更合适？',
          whyItWorks: '先站到同一阵营再给出带代价的清晰选项，既展示大局观，又把延期责任体面地转化为共同决策。',
        },
        {
          id: 'script-2',
          label: '老板回“两个都要按时完成”时',
          tone: '冷静坚定',
          content:
            '收到，明白这两边都卡着硬节点。如果两头都要按原时间保质交付，按目前工作量看单靠我一人今晚会超出合理负荷、存在出错风险。能否把 B 模块里的原始数据整理先分给小李协助 2 小时，或者明早的材料先锁定最关键的 2 个核心页面？这样我能确保两边都不掉链子。',
          whyItWorks: '不情绪化顶撞，而是顺着目标反推资源缺口，自然地向上要协援或砍非核心范围。',
        },
      ],
      pitfalls: {
        doList: [
          '永远带着 2 个具体方案与你的推荐项去沟通，不要只抛回一句“那您说怎么办”',
          '对齐结论后立刻把新的时间节点书面同步给下游协作方，避免事后扯皮',
        ],
        dontList: [
          '切忌只说“我最近太忙了接不了”，极易触发上级对你抗压与态度的负面评判',
          '切忌一声不吭通宵硬扛，一旦两头出低级失误，没人会为你的隐形加班买单',
        ],
      },
      followUps: [
        '老板平时性格很强势，帮我把话术改得更委婉',
        '如果新任务其实根本不紧急，怎么委婉引导降级？',
        '帮我写一份每周一发给老板的 5 行排期同步模板',
      ],
    };
  }

  if (query.includes('晋升') || query.includes('答辩') || query.includes('亮点') || primaryDomain === '晋升成长') {
    return {
      mode: 'playbook',
      title: '晋升答辩价值重塑与亮点提炼方案',
      urgency: 'timely',
      coreVerdict:
        '评委不关心你有多忙，他们只判断一件事：如果没有你，这个业务结果会不会明显变差。',
      situationTags: ['叙事升级', '价值量化', '高阶信号'],
      diagnosis:
        '救火和琐碎支撑之所以写成“流水账”，是因为你停留在“做了哪些动作”的视角，而高一职级考核的是“面对复杂局面时的判断力、取舍能力与可复用沉淀”。把十件小事浓缩成 2~3 个有难度锚点的代表战役，说服力立刻翻倍。',
      actionPlan: [
        {
          id: 'step-1',
          timing: '今明两天',
          title: '砍掉流水账，只挑 2~3 个“高复杂度代表作”',
          detail:
            '把零散救火按问题主题归类打包（例如“高优故障治理与稳定性建设”），每个主题都先讲清当时不解决会造成多大业务损失，立住问题含金量。',
        },
        {
          id: 'step-2',
          timing: '本周内',
          title: '按“痛点难度 → 关键取舍 → 量化对比 → 系统沉淀”重写',
          detail:
            '重点补足“当时为什么放弃方案 A 选择方案 B”的判断过程，以及你留下来让团队后续少踩坑的工具、机制或 SOP。',
        },
        {
          id: 'step-3',
          timing: '答辩前 3 天',
          title: '找一位跨组前辈做 15 分钟“毒舌模拟追问”',
          detail:
            '专门剔除局外人听不懂的内部黑话，并提前准备好对“个人贡献占比”和“如果重来还能怎么优化”两个必考追问的冷静应答。',
        },
      ],
      scripts: [
        {
          id: 'script-1',
          label: '答辩开场 45 秒价值定调',
          tone: '自信克制',
          content:
            '各位评委好，过去一年我围绕团队最核心的交付效率与稳定性瓶颈，主导落地了 2 个关键专项。其中一个背景是线上高频卡点导致每周耗费团队近 30% 人力救火；我没有停留在单点修复，而是梳理出共性根因并推动落地了前置核验机制，将同类返工率降低了 60%，这套流程目前已在 3 个业务线复用。接下来我重点拆解这两个项目中的关键取舍。',
          whyItWorks: '开场即跳出“苦劳清单”，直接亮出“问题规模 + 个人破局判断 + 团队杠杆复用”三个高阶晋升信号。',
        },
        {
          id: 'script-2',
          label: '被追问“这不都是配合型工作吗”',
          tone: '不卑不亢',
          content:
            '表面看这些需求分散在不同上线周期里，但推动过程中真正的难点在于跨端标准不统一、历史包袱重。我主动承担了边界梳理与规范统一的工作，把原本依赖个人经验的配合动作沉淀成了标准模板，让后续新人也能在半天内独立上手交付。',
          whyItWorks: '把“被动配合”重新定义为“主动抽象规则、降低组织熵增”，精准命中高职级评判标准。',
        },
      ],
      pitfalls: {
        doList: [
          '所有结果数字尽量给前后对比锚点（如耗时从 18 分钟降到 3.5 分钟）',
          '讲清自己在团队合作中“独有的决策与推进贡献”，而非笼统说“我们一起完成了”',
        ],
        dontList: [
          '切忌在 PPT 里罗列超过 5 个零散小项目，评委听完只会记住“你很忙但没主线”',
          '切忌堆砌部门黑话与技术细节，让非本组评委抓不住你的商业影响',
        ],
      },
      followUps: [
        '我把我的项目草稿贴给你，帮我改写成高分叙事',
        '评委如果追问我的短板或失败经历怎么答？',
        '内向不爱自我推销，平时怎么温和提升可见度？',
      ],
    };
  }

  // General high-density structured fallback grounded in loaded takeaways
  const primaryTakeaways = loadedChapters.flatMap((c) => c.takeaways).slice(0, 4);
  return {
    mode: 'playbook',
    title: `${primaryDomain === '通用职场咨询' ? '职场局面' : primaryDomain}破局落地策略`,
    urgency: 'timely',
    coreVerdict:
      primaryTakeaways[0] ||
      '把情绪摩擦从关系层面剥离出来，用事实时间线、利益交集与书面共识重新确立主动权。',
    situationTags: [primaryDomain, '边界共识', '稳妥推进'],
    diagnosis:
      '这类职场卡点往往源于激励错位、隐性假设或边界未书面化。与其在委屈和忍耐中持续内耗，不如把冲突客观化为“规则与资源问题”，用温和但清晰的结构化沟通重新锚定协作预期。',
    actionPlan: [
      {
        id: 'step-1',
        timing: '行动前（10分钟）',
        title: '分离事实记录与情绪判断',
        detail:
          primaryTakeaways[1] ||
          '把关键时间点、已确认事项与造成的客观影响浓缩成 3 条事实，避免沟通过程中被对方的情绪或辩解带偏主线。',
      },
      {
        id: 'step-2',
        timing: '下一次沟通时',
        title: '先对齐共同目标，再落清权责边界',
        detail:
          primaryTakeaways[2] ||
          '降低对方的配合成本或说明对对方的实际收益，把大诉求拆成一个 10 分钟就能确认的明确动作，并敲定具体截止节点。',
      },
      {
        id: 'step-3',
        timing: '沟通后 15 分钟内',
        title: '发出三行书面确认纪要形成闭环',
        detail:
          '在群里或邮件中简明同步“最终结论、各自负责项与时间点、已知风险条件”，既提升推进确定性，也为自己建立清晰保护墙。',
      },
    ],
    scripts: [
      {
        id: 'script-1',
        label: '平和稳住局面的沟通开场',
        tone: '专业克制',
        content:
          extractedScript ||
          '为了确保这件事能顺利落地不耽误大家后面的节奏，我把目前对齐的背景和关键节点整理成了三点发你确认一下：一是当前最核心的目标边界，二是咱们各自对应的交付时间，三是如果中途有变动咱们提前半天互相同步。你看有没有需要补充调整的地方？',
        whyItWorks: '用“帮大家省心提效”的协作姿态推进书面留痕，既守住边界又不给对方挑刺的空间。',
      },
      {
        id: 'script-2',
        label: '被当场施压或甩锅时的冷静纠偏',
        tone: '有理有据',
        content:
          '我理解大家现在都很着急进度。关于前期的对齐记录我刚核对了一下，之前在群里已同步过确认版本与截止节点，我把记录转出来方便大家拉齐背景。眼下最重要的是把后续动作追回来，我们直接看接下来两天各自需要配合哪两步能尽快闭环？',
        whyItWorks: '不反唇相讥，只摆客观记录并迅速把话题拉回“解决问题”，在场决策者自然一眼看清专业度。',
      },
    ],
    pitfalls: {
      doList: [
        '对事不对人，只陈述可验证的行为与客观影响，绝不轻易给对方贴动机标签',
        '每次关键口头对齐结束后，养成随手发三行书面纪要的习惯',
      ],
      dontList: [
        '切忌在大群里带着火气争输赢，情绪失控会瞬间抹平你原本占理的优势',
        '切忌因为不好意思开口而一再退让，无底线迁只会让边界越来越模糊',
      ],
    },
    followUps: [
      '把我和对方的具体背景告诉你，帮我定制逐字话术',
      '如果对方还是推诿不配合，什么时候该找上级介入？',
      '帮我模拟一次 3 轮真实沟通演练',
    ],
  };
}

function buildDemoBaselineReply(query: string): string {
  return `针对你提到的「${query.slice(0, 26)}${query.length > 26 ? '…' : ''}」，这是职场中非常常见的情况，建议你可以从以下几个方向考虑：\n\n1. **保持冷静沟通**：遇到分歧或压力时先调整好心态，避免带着情绪沟通，用平和的态度把自己的想法说清楚。\n2. **梳理工作优先级**：把目前手头的所有任务列出来，区分轻重缓急，优先完成最重要和最紧急的事项。\n3. **主动寻求支持**：及时和直属领导或相关同事同步你的进展和遇到的困难，争取理解与资源协调。\n4. **注意劳逸结合**：合理安排工作和休息时间，必要时学会委婉表达自己的底线。\n\n希望这些建议对你有帮助，如果有更多细节欢迎继续交流。`;
}

export async function runUngroundedBaseline(params: {
  userQuery: string;
  history: ChatMessage[];
  settings: AppSettings;
  signal: AbortSignal;
  onDelta: (delta: string, accumulated: string) => void;
}): Promise<{
  content: string;
  latencyMs: number;
  ttftMs: number;
  charsPerSec: number;
  chunkCount: number;
  endpoint: string;
  model: string;
  messages: OpenAIMessage[];
  usage: TokenUsage;
}> {
  const { userQuery, history, settings, signal, onDelta } = params;
  const isDemo =
    settings.demoModeEnabled || (!settings.apiKey.trim() && settings.providerId !== 'ollama');

  const compactHistory = buildCompactHistory(history);
  const messages: OpenAIMessage[] = [
    { role: 'system', content: buildBaselineSystemPrompt(settings.answerStyle, settings.userBackground) },
    ...compactHistory,
    { role: 'user', content: userQuery },
  ];

  if (isDemo) {
    const start = performance.now();
    const full = buildDemoBaselineReply(userQuery);
    let acc = '';
    let ttftMs = 0;
    let chunks = 0;
    await sleep(280, signal);
    for (let i = 0; i < full.length; i += 8) {
      const piece = full.slice(i, i + 8);
      if (ttftMs === 0) ttftMs = Math.round(performance.now() - start);
      acc += piece;
      chunks += 1;
      onDelta(piece, acc);
      await sleep(18, signal);
    }
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const inTok = estimateTokens(messages.map((m) => m.content).join('\n'));
    const outTok = estimateTokens(acc);
    return {
      content: acc,
      latencyMs,
      ttftMs,
      charsPerSec: Math.round((acc.length / Math.max(1, latencyMs - ttftMs)) * 1000),
      chunkCount: chunks,
      endpoint: 'demo://baseline-model',
      model: 'demo-bare-llm',
      messages,
      usage: {
        promptTokens: inTok,
        completionTokens: outTok,
        totalTokens: inTok + outTok,
        estimated: true,
      },
    };
  }

  const res = await streamChatCompletion(
    {
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKey,
      model: settings.chatModel.trim(),
      messages,
      temperature: settings.temperature,
      signal,
    },
    onDelta,
  );

  return {
    content: res.content,
    latencyMs: res.latencyMs,
    ttftMs: res.ttftMs,
    charsPerSec: res.charsPerSec,
    chunkCount: res.chunkCount,
    endpoint: res.endpoint,
    model: settings.chatModel.trim(),
    messages,
    usage: res.usage,
  };
}

export async function runWorkplaceAgent(params: RunAgentParams): Promise<AgentRunTrace> {
  const { conversationId, messageId, userQuery, history, books, settings, signal, callbacks } =
    params;

  const isDemoChat =
    settings.demoModeEnabled || (!settings.apiKey.trim() && settings.providerId !== 'ollama');
  const shouldInjectCorpus = settings.injectCorpus || settings.compareMode;
  const shouldRunCompare = settings.compareMode;

  const runId = createId('run');
  const runStart = Date.now();
  const trace: AgentRunTrace = {
    runId,
    conversationId,
    messageId,
    mode: isDemoChat ? 'demo' : 'live',
    corpusInjected: shouldInjectCorpus,
    compareMode: shouldRunCompare,
    decisionEngine: shouldInjectCorpus ? 'gemini-decision-1' : 'skipped',
    userQuery,
    startedAt: runStart,
    status: 'running',
    selectedChapters: [],
    injectedChars: 0,
    totalUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimated: isDemoChat },
    steps: [],
  };

  const emitTrace = () => {
    callbacks.onTraceUpdate({
      ...trace,
      steps: trace.steps.map((s) => ({ ...s })),
      selectedChapters: [...trace.selectedChapters],
      totalUsage: { ...trace.totalUsage },
      baselineUsage: trace.baselineUsage ? { ...trace.baselineUsage } : undefined,
    });
  };

  const addStep = (step: Omit<TraceStep, 'id' | 'index'>): TraceStep => {
    const full: TraceStep = {
      ...step,
      id: createId('step'),
      index: trace.steps.length + 1,
    };
    trace.steps.push(full);
    emitTrace();
    return full;
  };

  const finishStep = (step: TraceStep, patch: Partial<Omit<TraceStep, 'id' | 'index'>>) => {
    const endedAt = Date.now();
    Object.assign(step, patch, {
      endedAt,
      durationMs: endedAt - step.startedAt,
    });
    emitTrace();
  };

  // Start parallel ungrounded baseline branch when Compare Mode is on
  let baselinePromise: Promise<void> | null = null;
  if (shouldRunCompare && callbacks.onBaselineDelta && callbacks.onBaselineDone) {
    const baselineStep = addStep({
      kind: 'baseline_llm',
      title: `对照组 · 无语料裸模型 (${isDemoChat ? 'DEMO' : settings.chatModel})`,
      status: 'running',
      startedAt: Date.now(),
      summary: '不注入内部语料，同步运行裸模型对照回复…',
    });

    baselinePromise = runUngroundedBaseline({
      userQuery,
      history,
      settings,
      signal,
      onDelta: callbacks.onBaselineDelta,
    })
      .then((res) => {
        trace.baselineUsage = res.usage;
        finishStep(baselineStep, {
          status: 'success',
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
        });
        callbacks.onBaselineDone?.({
          status: 'done',
          latencyMs: res.latencyMs,
          ttftMs: res.ttftMs,
        });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          finishStep(baselineStep, { status: 'warning', summary: '对照组已停止' });
          callbacks.onBaselineDone?.({ status: 'aborted' });
          return;
        }
        const msg = err instanceof Error ? err.message : String(err);
        finishStep(baselineStep, {
          status: 'error',
          summary: `对照组失败：${msg}`,
          errorDetail: {
            message: msg,
            httpStatus: err instanceof ApiClientError ? err.httpStatus : undefined,
            diagnosis: err instanceof ApiClientError ? err.diagnosis : undefined,
          },
        });
        callbacks.onBaselineDone?.({
          status: 'error',
          errorText: err instanceof ApiClientError ? err.diagnosis : msg,
        });
      });
  }

  try {
    // STEP 1: Input
    callbacks.onPhaseChange('preparing', '正在拆解你的职场局势…');
    const compactHistory = buildCompactHistory(history);
    const inputStep = addStep({
      kind: 'input',
      title: '输入解析与运行模式',
      status: 'running',
      startedAt: Date.now(),
      summary: `语料注入: ${shouldInjectCorpus ? '开启' : '关闭'} · 对比模式: ${shouldRunCompare ? '开启' : '关闭'}`,
      metadata: {
        chatMode: isDemoChat ? 'demo' : 'live',
        corpusInjected: shouldInjectCorpus,
        compareMode: shouldRunCompare,
        decisionMode: settings.decisionMode,
        decisionModel: settings.decisionModel,
        hasDecisionKey: Boolean(settings.decisionApiKey.trim()),
        historyTurns: compactHistory.length,
      },
    });
    finishStep(inputStep, { status: 'success' });

    // Pure bare model mode (corpus OFF, compare OFF)
    if (!shouldInjectCorpus) {
      trace.decisionEngine = 'skipped';
      callbacks.onStrategyReady({ usedCorpus: false, frameworkCount: 0 });
      callbacks.onPhaseChange('composing', '正在由通用模型直接回答（未注入语料）…');

      const bareStep = addStep({
        kind: 'baseline_llm',
        title: `纯模型直出 (${isDemoChat ? 'DEMO' : settings.chatModel})`,
        status: 'running',
        startedAt: Date.now(),
        summary: '未注入专项语料，由对话模型直接回答…',
      });

      const res = await runUngroundedBaseline({
        userQuery,
        history,
        settings,
        signal,
        onDelta: (delta, acc) => callbacks.onContentDelta(delta, acc, null),
      });

      trace.totalUsage = sumUsage(trace.totalUsage, res.usage);
      finishStep(bareStep, {
        status: 'success',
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
      });

      trace.status = 'success';
      trace.endedAt = Date.now();
      trace.totalDurationMs = trace.endedAt - trace.startedAt;
      emitTrace();
      callbacks.onPhaseChange('done', '回答完成');
      return trace;
    }

    // STEP 2: Catalog Readiness
    const totalChaptersCount = books.reduce((sum, b) => sum + b.chapters.length, 0);
    const catalogStep = addStep({
      kind: 'catalog',
      title: '内部策略索引就绪',
      status: 'running',
      startedAt: Date.now(),
      summary: `${books.length} 组专题 · ${totalChaptersCount} 个候选决策单元`,
    });
    finishStep(catalogStep, {
      status: 'success',
      metadata: {
        booksCount: books.length,
        chaptersCount: totalChaptersCount,
        threshold: settings.decisionThreshold,
        maxChapters: settings.maxChapters,
      },
    });

    // STEP 3: Decision Model Chapter Selection
    callbacks.onPhaseChange('routing', '正在匹配专属职场决策框架…');
    let selectedChapters: InternalChapterRef[] = [];
    let primaryDomain = '职场策略分析';
    const historyBrief = compactHistory
      .map((m) => `${m.role === 'user' ? 'User' : 'Advisor'}: ${m.content.slice(0, 220)}`)
      .join('\n');

    const canUseGeminiDecision =
      settings.decisionMode === 'gemini-decision' &&
      Boolean(settings.decisionApiKey.trim()) &&
      !settings.demoModeEnabled;

    if (canUseGeminiDecision) {
      trace.decisionEngine = 'gemini-decision-1';
      const decStep = addStep({
        kind: 'decision_api',
        title: `Decision 选章 · ${settings.decisionModel || 'gemini-decision-1'}`,
        status: 'running',
        startedAt: Date.now(),
        summary: `并行评估 ${totalChaptersCount} 个候选章节相关性概率…`,
      });

      const decRes = await runGeminiChapterDecision({
        endpoint: settings.decisionEndpoint,
        apiKey: settings.decisionApiKey,
        model: settings.decisionModel,
        userQuery,
        historyBrief,
        userBackground: settings.userBackground,
        books,
        threshold: settings.decisionThreshold,
        maxChapters: settings.maxChapters,
        signal,
      });

      trace.totalUsage = sumUsage(trace.totalUsage, decRes.usage);
      primaryDomain = decRes.primaryDomain.choice;
      trace.primaryDomain = primaryDomain;

      selectedChapters = decRes.scores
        .filter((s) => s.selected)
        .map((s) => {
          const book = books.find((b) => b.id === s.bookId)!;
          const ch = book.chapters.find((c) => c.id === s.chapterId)!;
          return {
            bookId: book.id,
            bookTitle: book.title,
            bookAuthor: book.author,
            category: book.category,
            chapterId: ch.id,
            chapterTitle: ch.title,
            reason: `概率 ${(s.probability * 100).toFixed(1)}% · 置信度 ${(s.confidence * 100).toFixed(0)}%`,
            charCount: ch.charCount,
            probability: s.probability,
            confidence: s.confidence,
          };
        });

      trace.selectedChapters = selectedChapters;
      finishStep(decStep, {
        status: 'success',
        summary: `${decRes.latencyMs}ms · 选中 ${selectedChapters.length}/${totalChaptersCount} 章 · ${decRes.usage.promptTokens} in / 0 out`,
        decision: {
          engine: 'gemini-decision-1',
          endpoint: decRes.endpoint,
          model: decRes.model,
          httpStatus: decRes.httpStatus,
          threshold: settings.decisionThreshold,
          needKnowledge: decRes.needKnowledge,
          primaryDomain: decRes.primaryDomain,
          scores: decRes.scores,
          requestPayload: decRes.requestPayload,
          rawResponse: decRes.rawResponse,
          usage: decRes.usage,
        },
      });
    } else if (!isDemoChat) {
      trace.decisionEngine = 'openai-router';
      const catalogText = buildCompactCatalogPrompt(books);
      const routerModel = settings.routerModel.trim() || settings.chatModel.trim();
      const routerMessages: OpenAIMessage[] = [
        { role: 'system', content: buildRouterSystemPrompt(settings.maxChapters) },
        {
          role: 'user',
          content: `${historyBrief ? `【近期对话】\n${historyBrief}\n\n` : ''}【当前问题】\n${userQuery}\n\n【内部章节目录】\n${catalogText}`,
        },
      ];

      const fallbackNote =
        settings.decisionMode === 'gemini-decision' ? '（未填 Decision Key，自动回退）' : '';
      const routerStep = addStep({
        kind: 'router_llm',
        title: `选章决策 · ${routerModel} ${fallbackNote}`.trim(),
        status: 'running',
        startedAt: Date.now(),
        summary: `请求 ${routerModel} 输出结构化选章决策…`,
        llm: {
          branch: 'enhanced',
          endpoint: resolveChatEndpoint(settings.baseUrl),
          model: routerModel,
          temperature: 0.1,
          stream: false,
          messages: routerMessages,
        },
      });

      const routerRes = await requestChatCompletion({
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        model: routerModel,
        messages: routerMessages,
        temperature: 0.1,
        maxTokens: 600,
        signal,
      });

      trace.totalUsage = sumUsage(trace.totalUsage, routerRes.usage);
      const parsed = parseRouterJson(routerRes.content);

      if (parsed) {
        primaryDomain = parsed.primaryDomain || '职场策略分析';
        trace.primaryDomain = primaryDomain;
        if (parsed.needBooks) {
          const seen = new Set<string>();
          for (const item of parsed.selectedChapters) {
            if (selectedChapters.length >= settings.maxChapters) break;
            const book = books.find((b) => b.id === item.bookId);
            const ch = book?.chapters.find((c) => c.id === item.chapterId);
            if (!book || !ch) continue;
            const k = `${book.id}/${ch.id}`;
            if (seen.has(k)) continue;
            seen.add(k);
            selectedChapters.push({
              bookId: book.id,
              bookTitle: book.title,
              bookAuthor: book.author,
              category: book.category,
              chapterId: ch.id,
              chapterTitle: ch.title,
              reason: item.reason,
              charCount: ch.charCount,
            });
          }
        }
        trace.selectedChapters = selectedChapters;
        finishStep(routerStep, {
          status: 'success',
          summary: `${routerRes.latencyMs}ms · 选中 ${selectedChapters.length} 章 · ${routerRes.usage.totalTokens} tokens`,
          llm: {
            branch: 'enhanced',
            endpoint: routerRes.endpoint,
            model: routerModel,
            temperature: 0.1,
            stream: false,
            messages: routerMessages,
            httpStatus: routerRes.httpStatus,
            rawResponse: routerRes.content,
            parsedDecision: parsed,
            usage: routerRes.usage,
          },
        });
      } else {
        const local = scoreChaptersLocally(
          userQuery,
          books,
          settings.maxChapters,
          settings.decisionThreshold,
        );
        selectedChapters = local.picks;
        primaryDomain = local.primaryDomain;
        trace.primaryDomain = primaryDomain;
        trace.selectedChapters = selectedChapters;
        finishStep(routerStep, {
          status: 'warning',
          summary: `非严格 JSON 返回，已自动降级匹配（${selectedChapters.length} 章）`,
          llm: {
            branch: 'enhanced',
            endpoint: routerRes.endpoint,
            model: routerModel,
            temperature: 0.1,
            stream: false,
            messages: routerMessages,
            httpStatus: routerRes.httpStatus,
            rawResponse: routerRes.content,
            parsedDecision: null,
            usage: routerRes.usage,
          },
        });
      }
    } else {
      trace.decisionEngine = 'demo-decision';
      const demoDecStep = addStep({
        kind: 'decision_api',
        title: '[DEMO] 模拟 gemini-decision-1 概率打分',
        status: 'running',
        startedAt: Date.now(),
        summary: `并行评估 ${totalChaptersCount} 个内部策略单元…`,
      });
      await sleep(340, signal);
      const local = scoreChaptersLocally(
        userQuery,
        books,
        settings.maxChapters,
        settings.decisionThreshold,
      );
      selectedChapters = local.picks;
      primaryDomain = local.primaryDomain;
      trace.primaryDomain = primaryDomain;
      trace.selectedChapters = selectedChapters;
      finishStep(demoDecStep, {
        status: 'success',
        summary: `选中 ${selectedChapters.length}/${totalChaptersCount} 章 · 领域「${primaryDomain}」`,
        decision: {
          engine: 'demo-decision',
          endpoint: 'demo://gemini-decision-1',
          model: `${settings.decisionModel || 'gemini-decision-1'} (demo)`,
          threshold: settings.decisionThreshold,
          needKnowledge: local.needKnowledge,
          primaryDomain: { choice: primaryDomain, confidence: 0.92 },
          scores: local.scores,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimated: true },
        },
      });
    }

    callbacks.onStrategyReady({
      usedCorpus: selectedChapters.length > 0,
      frameworkCount: selectedChapters.length,
      primaryDomain: selectedChapters.length > 0 ? primaryDomain : undefined,
    });

    // STEP 4: On-Demand Lazy Chapter Loading
    const loadedForPrompt: Array<{
      category: string;
      takeaways: string[];
      content: string;
    }> = [];

    if (selectedChapters.length > 0) {
      callbacks.onPhaseChange('reading', '正在调取深度实战方法论…');
      const loadStep = addStep({
        kind: 'corpus_load',
        title: '按需加载章节语料注入上下文',
        status: 'running',
        startedAt: Date.now(),
        summary: `加载 ${selectedChapters.length} 个入选章节…`,
        chaptersLoaded: [],
      });

      let remainingBudget = settings.maxContextChars;
      const loadedLogs: NonNullable<TraceStep['chaptersLoaded']> = [];

      for (const pick of selectedChapters) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const { content, loadMs, source } = await loadChapterContent(pick.bookId, pick.chapterId);
        const book = books.find((b) => b.id === pick.bookId);
        const chMeta = book?.chapters.find((c) => c.id === pick.chapterId);

        let finalText = content;
        let truncated = false;
        if (finalText.length > remainingBudget) {
          finalText = `${finalText.slice(0, Math.max(400, remainingBudget))}\n\n[超出字符预算已截断]`;
          truncated = true;
        }
        remainingBudget = Math.max(0, remainingBudget - finalText.length);
        trace.injectedChars += finalText.length;

        loadedForPrompt.push({
          category: pick.category,
          takeaways: chMeta?.takeaways ?? [],
          content: finalText,
        });

        loadedLogs.push({
          bookId: pick.bookId,
          bookTitle: pick.bookTitle,
          chapterId: pick.chapterId,
          chapterTitle: pick.chapterTitle,
          source,
          loadMs,
          charCount: finalText.length,
          truncated,
          excerpt: finalText.slice(0, 180).replace(/\s+/g, ' '),
        });
      }

      if (isDemoChat) await sleep(260, signal);

      finishStep(loadStep, {
        status: 'success',
        summary: `注入 ${loadedLogs.length} 章 · ${trace.injectedChars.toLocaleString()} 字`,
        chaptersLoaded: loadedLogs,
      });
    }

    // STEP 5: Structured Playbook Synthesis
    callbacks.onPhaseChange('composing', '正在构建你的专属可执行方案与话术…');
    const systemPrompt = buildStructuredEnhancedSystemPrompt(
      settings.answerStyle,
      settings.userBackground,
      loadedForPrompt,
    );
    const synthMessages: OpenAIMessage[] = [
      { role: 'system', content: systemPrompt },
      ...compactHistory,
      { role: 'user', content: userQuery },
    ];

    if (isDemoChat) {
      const demoSynthStep = addStep({
        kind: 'synthesis_llm',
        title: '[DEMO] 结构化方案流式生成',
        status: 'running',
        startedAt: Date.now(),
        summary: '流式输出结构化 WorkplacePlaybook JSON…',
        llm: {
          branch: 'enhanced',
          endpoint: 'demo://structured-synthesizer',
          model: 'demo-grounded-advisor',
          temperature: settings.temperature,
          stream: true,
          messages: synthMessages,
        },
      });

      const demoPlaybook = buildDemoPlaybook(userQuery, primaryDomain, loadedForPrompt);
      const serialized = JSON.stringify(demoPlaybook, null, 2);
      const streamStart = performance.now();
      let acc = '';
      let chunkCount = 0;
      let ttftMs = 0;

      for (let i = 0; i < serialized.length; i += 24) {
        const piece = serialized.slice(i, i + 24);
        if (ttftMs === 0) ttftMs = Math.round(performance.now() - streamStart);
        acc += piece;
        chunkCount += 1;
        callbacks.onContentDelta(piece, acc, parsePlaybookStream(acc));
        await sleep(16, signal);
      }

      // Final exact delivery
      callbacks.onContentDelta('', serialized, demoPlaybook);

      const elapsed = Math.max(1, Math.round(performance.now() - streamStart));
      const inTok = estimateTokens(synthMessages.map((m) => m.content).join('\n'));
      const outTok = estimateTokens(serialized);
      trace.totalUsage = sumUsage(trace.totalUsage, {
        promptTokens: inTok,
        completionTokens: outTok,
        totalTokens: inTok + outTok,
        estimated: true,
      });

      finishStep(demoSynthStep, {
        status: 'success',
        summary: `演示方案完成 · TTFT ${ttftMs}ms · ${serialized.length} chars`,
        llm: {
          branch: 'enhanced',
          endpoint: 'demo://structured-synthesizer',
          model: 'demo-grounded-advisor',
          temperature: settings.temperature,
          stream: true,
          messages: synthMessages,
          ttftMs,
          chunkCount,
          charsPerSec: Math.round((serialized.length / elapsed) * 1000),
          rawResponse: serialized,
          usage: {
            promptTokens: inTok,
            completionTokens: outTok,
            totalTokens: inTok + outTok,
            estimated: true,
          },
        },
      });
    } else {
      const chatModel = settings.chatModel.trim();
      const synthStep = addStep({
        kind: 'synthesis_llm',
        title: `结构化方案生成 · ${chatModel}`,
        status: 'running',
        startedAt: Date.now(),
        summary: `流式请求 ${chatModel} 生成完整结构化方案…`,
        llm: {
          branch: 'enhanced',
          endpoint: resolveChatEndpoint(settings.baseUrl),
          model: chatModel,
          temperature: settings.temperature,
          stream: true,
          messages: synthMessages,
        },
      });

      const streamRes = await streamChatCompletion(
        {
          baseUrl: settings.baseUrl,
          apiKey: settings.apiKey,
          model: chatModel,
          messages: synthMessages,
          temperature: settings.temperature,
          signal,
        },
        (delta, accumulated) => {
          callbacks.onContentDelta(delta, accumulated, parsePlaybookStream(accumulated));
        },
      );

      trace.totalUsage = sumUsage(trace.totalUsage, streamRes.usage);
      finishStep(synthStep, {
        status: 'success',
        summary: `TTFT ${streamRes.ttftMs}ms · 总耗时 ${streamRes.latencyMs}ms · ${streamRes.usage.totalTokens} tokens`,
        llm: {
          branch: 'enhanced',
          endpoint: streamRes.endpoint,
          model: chatModel,
          temperature: settings.temperature,
          stream: true,
          messages: synthMessages,
          httpStatus: streamRes.httpStatus,
          rawResponse: streamRes.rawResponse,
          ttftMs: streamRes.ttftMs,
          chunkCount: streamRes.chunkCount,
          charsPerSec: streamRes.charsPerSec,
          usage: streamRes.usage,
        },
      });
    }

    if (baselinePromise) await baselinePromise;

    trace.status = 'success';
    trace.endedAt = Date.now();
    trace.totalDurationMs = trace.endedAt - trace.startedAt;
    emitTrace();
    callbacks.onPhaseChange('done', '方案已就绪');
    return trace;
  } catch (err) {
    if (baselinePromise) await baselinePromise.catch(() => {});

    if (err instanceof DOMException && err.name === 'AbortError') {
      trace.status = 'aborted';
      trace.endedAt = Date.now();
      trace.totalDurationMs = trace.endedAt - trace.startedAt;
      for (const s of trace.steps) {
        if (s.status === 'running') {
          s.status = 'warning';
          s.endedAt = Date.now();
          s.durationMs = s.endedAt - s.startedAt;
          s.summary = '用户手动停止了本次生成';
        }
      }
      emitTrace();
      callbacks.onPhaseChange('aborted', '已停止生成');
      return trace;
    }

    const message = err instanceof Error ? err.message : String(err);
    const diagnosis =
      err instanceof ApiClientError
        ? err.diagnosis
        : '执行过程中发生异常，可开启开发模式查看完整请求日志。';
    const httpStatus = err instanceof ApiClientError ? err.httpStatus : undefined;
    const raw = err instanceof ApiClientError ? err.raw : undefined;

    for (const s of trace.steps) {
      if (s.status === 'running') {
        s.status = 'error';
        s.endedAt = Date.now();
        s.durationMs = s.endedAt - s.startedAt;
        s.errorDetail = { message, httpStatus, diagnosis, raw };
      }
    }

    addStep({
      kind: 'error',
      title: '执行中断诊断',
      status: 'error',
      startedAt: Date.now(),
      endedAt: Date.now(),
      durationMs: 0,
      summary: message,
      errorDetail: { message, httpStatus, diagnosis, raw },
    });

    trace.status = 'error';
    trace.endedAt = Date.now();
    trace.totalDurationMs = trace.endedAt - trace.startedAt;
    emitTrace();
    callbacks.onPhaseChange('error', diagnosis);
    throw err;
  }
}
