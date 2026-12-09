import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const rootDir = process.cwd();
const corpusDir = path.resolve(rootDir, 'corpus/books');

function parseFrontmatter(raw) {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: null, content: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: null, content: normalized.trim() };
  }
  return {
    data: parseYaml(normalized.slice(4, endIdx)) ?? {},
    content: normalized.slice(endIdx + 5).trim(),
  };
}

function estimateTokens(text) {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x4e00 && code <= 0x9fff) cjk++;
    else other++;
  }
  return Math.max(1, Math.ceil(cjk * 0.75 + other * 0.3));
}

if (!fs.existsSync(corpusDir)) {
  console.error('❌ 未找到 corpus/books/ 目录');
  process.exit(1);
}

const entries = fs.readdirSync(corpusDir, { withFileTypes: true });
const bookIds = new Set();
let errors = 0;
let warnings = 0;
let totalBooks = 0;
let totalChapters = 0;
let totalChars = 0;

function error(msg) {
  errors++;
  console.error(`  ❌ ${msg}`);
}
function warn(msg) {
  warnings++;
  console.warn(`  ⚠️  ${msg}`);
}

for (const entry of entries) {
  if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
  const fullPath = path.join(corpusDir, entry.name);

  if (entry.isDirectory()) {
    const metaPath = path.join(fullPath, 'book.json');
    if (!fs.existsSync(metaPath)) {
      warn(`目录 ${entry.name} 缺少 book.json，已跳过`);
      continue;
    }

    let meta;
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    } catch (e) {
      error(`${entry.name}/book.json 解析失败: ${e.message}`);
      continue;
    }

    const bookId = String(meta.id || entry.name).trim();
    if (bookIds.has(bookId)) error(`重复的书籍 id: ${bookId}`);
    bookIds.add(bookId);

    if (!meta.title) error(`${bookId}: 缺少 title`);
    if (!meta.author) warn(`${bookId}: 建议补充 author`);
    if (!meta.summary || String(meta.summary).length < 20) {
      warn(`${bookId}: summary 偏短，建议写清全书核心主题，便于模型精准挑书`);
    }

    const chaptersDir = path.join(fullPath, 'chapters');
    if (!fs.existsSync(chaptersDir)) {
      error(`${bookId}: 缺少 chapters/ 目录`);
      continue;
    }

    const chFiles = fs.readdirSync(chaptersDir).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort();
    if (chFiles.length === 0) error(`${bookId}: chapters/ 下没有任何 .md 章节文件`);

    const chIds = new Set();
    let bookChars = 0;

    for (const f of chFiles) {
      const raw = fs.readFileSync(path.join(chaptersDir, f), 'utf-8');
      let parsed;
      try {
        parsed = parseFrontmatter(raw);
      } catch (e) {
        error(`${bookId}/${f}: YAML frontmatter 格式错误: ${e.message}`);
        continue;
      }

      if (!parsed.data) {
        error(`${bookId}/${f}: 缺少 YAML frontmatter (--- ... ---)`);
        continue;
      }

      const cid = String(parsed.data.id || f.replace(/\.md$/i, '')).trim();
      if (chIds.has(cid)) error(`${bookId}: 重复的章节 id "${cid}"`);
      chIds.add(cid);

      if (!parsed.data.title) error(`${bookId}/${f}: frontmatter 缺少 title`);
      if (!parsed.data.summary) error(`${bookId}/${f}: frontmatter 缺少 summary（模型选章必填依据）`);
      if (!Array.isArray(parsed.data.scenarios) || parsed.data.scenarios.length === 0) {
        warn(`${bookId}/${f}: 建议补充 scenarios（适用职场场景数组），可大幅提升选章准确度`);
      }
      if (parsed.content.length < 100) {
        warn(`${bookId}/${f}: 正文仅 ${parsed.content.length} 字，内容偏少`);
      }
      if (parsed.content.length > 18000) {
        warn(`${bookId}/${f}: 正文达 ${parsed.content.length} 字（约 ${estimateTokens(parsed.content)} tokens），建议拆分为更聚焦的小节`);
      }
      bookChars += parsed.content.length;
      totalChapters++;
    }

    totalBooks++;
    totalChars += bookChars;
    console.log(`📚 《${meta.title}》 (${bookId}) — ${chFiles.length} 章 · ${bookChars.toLocaleString()} 字`);
  }
}

console.log('\n----------------------------------------');
console.log(`合计: ${totalBooks} 本书 · ${totalChapters} 章节 · ${totalChars.toLocaleString()} 字`);
console.log(`错误: ${errors} | 提示: ${warnings}`);
if (errors > 0) process.exit(1);
console.log('✅ 语料格式校验通过！');
