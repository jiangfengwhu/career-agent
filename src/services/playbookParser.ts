import type { PlaybookScript, PlaybookStep, WorkplacePlaybook } from '@/types/agent';

function normalizeUrgency(val: unknown): 'calm' | 'timely' | 'urgent' {
  if (val === 'urgent' || val === 'timely' || val === 'calm') return val;
  return 'timely';
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((v) => String(v ?? '').trim()).filter(Boolean);
}

function normalizePlaybookObject(obj: Record<string, unknown>): WorkplacePlaybook | null {
  const mode = obj.mode === 'chat' ? 'chat' : 'playbook';
  const title = String(obj.title ?? '').trim();
  const coreVerdict = String(obj.coreVerdict ?? '').trim();
  const diagnosis = String(obj.diagnosis ?? '').trim();
  const conversationalNote = obj.conversationalNote
    ? String(obj.conversationalNote).trim()
    : undefined;

  const rawPlan = Array.isArray(obj.actionPlan) ? obj.actionPlan : [];
  const actionPlan: PlaybookStep[] = rawPlan
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `step-${idx + 1}`),
      timing: String(item.timing ?? `第 ${idx + 1} 步`).trim(),
      title: String(item.title ?? '').trim(),
      detail: String(item.detail ?? '').trim(),
    }))
    .filter((s) => s.title || s.detail);

  const rawScripts = Array.isArray(obj.scripts) ? obj.scripts : [];
  const scripts: PlaybookScript[] = rawScripts
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `script-${idx + 1}`),
      label: String(item.label ?? `场景话术 ${idx + 1}`).trim(),
      tone: String(item.tone ?? '专业稳重').trim(),
      content: String(item.content ?? '').trim(),
      whyItWorks: String(item.whyItWorks ?? '').trim(),
    }))
    .filter((s) => s.content);

  const rawPitfalls =
    obj.pitfalls && typeof obj.pitfalls === 'object'
      ? (obj.pitfalls as Record<string, unknown>)
      : {};
  const pitfalls = {
    doList: toStringArray(rawPitfalls.doList),
    dontList: toStringArray(rawPitfalls.dontList),
  };

  const situationTags = toStringArray(obj.situationTags);
  const followUps = toStringArray(obj.followUps);

  if (mode === 'chat' && conversationalNote) {
    return {
      mode: 'chat',
      title: title || '职场咨询引导',
      urgency: 'calm',
      coreVerdict: coreVerdict || conversationalNote,
      situationTags,
      diagnosis: '',
      actionPlan: [],
      scripts: [],
      pitfalls: { doList: [], dontList: [] },
      followUps,
      conversationalNote,
    };
  }

  if (!coreVerdict && !diagnosis && actionPlan.length === 0 && scripts.length === 0) {
    return null;
  }

  return {
    mode: 'playbook',
    title: title || '职场破局行动方案',
    urgency: normalizeUrgency(obj.urgency),
    coreVerdict,
    situationTags,
    diagnosis,
    actionPlan,
    scripts,
    pitfalls,
    followUps,
    conversationalNote,
  };
}

/**
 * Unescapes a partial JSON string safely.
 */
function unescapeJsonString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, '  ')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function extractStringField(src: string, key: string): string {
  const re = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)(?:"|$)`);
  const match = src.match(re);
  return match?.[1] ? unescapeJsonString(match[1]).trim() : '';
}

function extractStringArrayField(src: string, key: string): string[] {
  const startRe = new RegExp(`"${key}"\\s*:\\s*\\[`);
  const startMatch = startRe.exec(src);
  if (!startMatch) return [];
  const slice = src.slice(startMatch.index + startMatch[0].length);
  const endIdx = slice.indexOf(']');
  const body = endIdx === -1 ? slice : slice.slice(0, endIdx);
  const results: string[] = [];
  const itemRe = /"((?:[^"\\]|\\.)+)"/g;
  let m: RegExpExecArray | null;
  while ((m = itemRe.exec(body)) !== null) {
    const val = unescapeJsonString(m[1]).trim();
    if (val) results.push(val);
  }
  return results;
}

function extractCompletedObjectsInArray(src: string, key: string): Array<Record<string, unknown>> {
  const startRe = new RegExp(`"${key}"\\s*:\\s*\\[`);
  const startMatch = startRe.exec(src);
  if (!startMatch) return [];
  const slice = src.slice(startMatch.index + startMatch[0].length);

  const objects: Array<Record<string, unknown>> = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objStart = -1;

  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === ']' && depth === 0) break;
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && objStart !== -1) {
        const chunk = slice.slice(objStart, i + 1);
        try {
          objects.push(JSON.parse(chunk) as Record<string, unknown>);
        } catch {
          // ignore malformed chunk
        }
        objStart = -1;
      }
    }
  }
  return objects;
}

/**
 * Parses a complete or partially streamed JSON response into a WorkplacePlaybook
 * so UI cards materialize progressively during SSE streaming without ever flashing raw JSON.
 */
export function parsePlaybookStream(rawText: string): WorkplacePlaybook | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Strip optional ```json ... ``` wrapper
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)(?:```|$)/i);
  const candidate = fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed;
  const braceStart = candidate.indexOf('{');
  if (braceStart === -1) return null;

  const jsonBody = candidate.slice(braceStart);

  // 1. Try clean full JSON parse first
  const lastBrace = jsonBody.lastIndexOf('}');
  if (lastBrace > 0) {
    try {
      const parsed = JSON.parse(jsonBody.slice(0, lastBrace + 1)) as Record<string, unknown>;
      return normalizePlaybookObject(parsed);
    } catch {
      // Fall through to progressive partial field extraction
    }
  }

  // 2. Progressive partial extraction while streaming
  const modeVal = extractStringField(jsonBody, 'mode');
  const title = extractStringField(jsonBody, 'title');
  const urgency = normalizeUrgency(extractStringField(jsonBody, 'urgency'));
  const coreVerdict = extractStringField(jsonBody, 'coreVerdict');
  const diagnosis = extractStringField(jsonBody, 'diagnosis');
  const conversationalNote = extractStringField(jsonBody, 'conversationalNote');
  const situationTags = extractStringArrayField(jsonBody, 'situationTags');
  const followUps = extractStringArrayField(jsonBody, 'followUps');

  const rawSteps = extractCompletedObjectsInArray(jsonBody, 'actionPlan');
  const actionPlan: PlaybookStep[] = rawSteps.map((s, idx) => ({
    id: `step-${idx + 1}`,
    timing: String(s.timing ?? `第 ${idx + 1} 步`),
    title: String(s.title ?? ''),
    detail: String(s.detail ?? ''),
  }));

  const rawScripts = extractCompletedObjectsInArray(jsonBody, 'scripts');
  const scripts: PlaybookScript[] = rawScripts.map((s, idx) => ({
    id: `script-${idx + 1}`,
    label: String(s.label ?? `场景话术 ${idx + 1}`),
    tone: String(s.tone ?? '专业稳重'),
    content: String(s.content ?? ''),
    whyItWorks: String(s.whyItWorks ?? ''),
  }));

  const doList = extractStringArrayField(jsonBody, 'doList');
  const dontList = extractStringArrayField(jsonBody, 'dontList');

  if (modeVal === 'chat' && conversationalNote) {
    return {
      mode: 'chat',
      title: title || '职场咨询引导',
      urgency: 'calm',
      coreVerdict: conversationalNote,
      situationTags,
      diagnosis: '',
      actionPlan: [],
      scripts: [],
      pitfalls: { doList: [], dontList: [] },
      followUps,
      conversationalNote,
    };
  }

  if (!title && !coreVerdict && !diagnosis && actionPlan.length === 0 && scripts.length === 0) {
    return null;
  }

  return {
    mode: 'playbook',
    title: title || '正在生成定制方案…',
    urgency,
    coreVerdict,
    situationTags,
    diagnosis,
    actionPlan,
    scripts,
    pitfalls: { doList, dontList },
    followUps,
    conversationalNote: conversationalNote || undefined,
  };
}

/**
 * Converts a WorkplacePlaybook into concise plain-text summary for multi-turn conversation history.
 */
export function summarizePlaybookForHistory(playbook: WorkplacePlaybook): string {
  if (playbook.mode === 'chat' && playbook.conversationalNote) {
    return playbook.conversationalNote;
  }
  const steps = playbook.actionPlan.map((s, i) => `${i + 1}. ${s.title}：${s.detail}`).join('\n');
  const firstScript = playbook.scripts[0]?.content ? `\n参考话术：${playbook.scripts[0].content}` : '';
  return `【${playbook.title}】\n核心判断：${playbook.coreVerdict}\n局势拆解：${playbook.diagnosis}\n行动步骤：\n${steps}${firstScript}`;
}

/**
 * Converts a WorkplacePlaybook into clean readable Markdown for "Copy Full Plan".
 */
export function formatPlaybookAsMarkdown(playbook: WorkplacePlaybook): string {
  if (playbook.mode === 'chat' && playbook.conversationalNote) {
    return playbook.conversationalNote;
  }
  const parts: string[] = [];
  parts.push(`# ${playbook.title}`);
  if (playbook.coreVerdict) parts.push(`\n**核心判断**：${playbook.coreVerdict}`);
  if (playbook.diagnosis) parts.push(`\n## 局势拆解\n${playbook.diagnosis}`);
  if (playbook.actionPlan.length > 0) {
    parts.push(
      `\n## 行动路线图\n${playbook.actionPlan
        .map((s, i) => `${i + 1}. **[${s.timing}] ${s.title}**：${s.detail}`)
        .join('\n')}`,
    );
  }
  if (playbook.scripts.length > 0) {
    parts.push(
      `\n## 可直接使用的沟通话术\n${playbook.scripts
        .map(
          (sc) =>
            `### ${sc.label}（${sc.tone}）\n> ${sc.content}\n${sc.whyItWorks ? `\n*为何有效：${sc.whyItWorks}*` : ''}`,
        )
        .join('\n\n')}`,
    );
  }
  if (playbook.pitfalls.doList.length > 0 || playbook.pitfalls.dontList.length > 0) {
    parts.push(
      `\n## 避坑对照\n- **建议做**：${playbook.pitfalls.doList.join('；')}\n- **切忌做**：${playbook.pitfalls.dontList.join('；')}`,
    );
  }
  return parts.join('\n');
}
