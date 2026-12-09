import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Plugin, ViteDevServer } from 'vite';

const CATALOG_VIRTUAL_ID = 'virtual:corpus-catalog';
const RESOLVED_CATALOG_ID = '\0' + CATALOG_VIRTUAL_ID;

const LOADERS_VIRTUAL_ID = 'virtual:corpus-loaders';
const RESOLVED_LOADERS_ID = '\0' + LOADERS_VIRTUAL_ID;

const CHAPTER_PREFIX = 'virtual:corpus-chapter/';
const RESOLVED_CHAPTER_PREFIX = '\0' + CHAPTER_PREFIX;

interface RawChapter {
  id: string;
  order: number;
  title: string;
  summary: string;
  scenarios: string[];
  keywords: string[];
  takeaways: string[];
  content: string;
  sourcePath: string;
}

interface RawBook {
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  category: string;
  tags: string[];
  summary: string;
  recommendedFor?: string;
  accentColor?: string;
  ditherPattern?: string;
  sourceType: 'builtin';
  chapters: RawChapter[];
}

function parseFrontmatter(raw: string): { data: Record<string, unknown>; content: string } {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: {}, content: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: {}, content: normalized.trim() };
  }
  const yamlStr = normalized.slice(4, endIdx);
  const content = normalized.slice(endIdx + 5).trim();
  const data = (parseYaml(yamlStr) as Record<string, unknown>) ?? {};
  return { data, content };
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => String(item).trim()).filter(Boolean);
}

function estimateTokens(text: string): number {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x4e00 && code <= 0x9fff) {
      cjk += 1;
    } else {
      other += 1;
    }
  }
  return Math.max(1, Math.ceil(cjk * 0.75 + other * 0.3));
}

function scanCorpus(rootDir: string): {
  books: RawBook[];
  chapterMap: Map<string, string>;
} {
  const corpusDir = path.resolve(rootDir, 'corpus/books');
  const books: RawBook[] = [];
  const chapterMap = new Map<string, string>();

  if (!fs.existsSync(corpusDir)) {
    return { books, chapterMap };
  }

  const entries = fs.readdirSync(corpusDir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const fullPath = path.join(corpusDir, entry.name);

    if (entry.isDirectory()) {
      const metaPath = path.join(fullPath, 'book.json');
      if (!fs.existsSync(metaPath)) continue;

      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as Record<string, unknown>;
      const bookId = String(meta.id || entry.name).trim();
      const chaptersDir = path.join(fullPath, 'chapters');
      const chapters: RawChapter[] = [];

      if (fs.existsSync(chaptersDir)) {
        const chapterFiles = fs
          .readdirSync(chaptersDir)
          .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
          .sort();

        chapterFiles.forEach((file, index) => {
          const chPath = path.join(chaptersDir, file);
          const raw = fs.readFileSync(chPath, 'utf-8');
          const { data, content } = parseFrontmatter(raw);
          const fallbackId = file.replace(/\.md$/i, '');
          const chapterId = String(data.id || fallbackId).trim();
          const order = typeof data.order === 'number' ? data.order : index + 1;
          const title = String(data.title || fallbackId).trim();
          const summary = String(data.summary || '').trim();
          const scenarios = toStringArray(data.scenarios);
          const keywords = toStringArray(data.keywords);
          const takeaways = toStringArray(data.takeaways);
          const relPath = path.relative(rootDir, chPath).replace(/\\/g, '/');

          chapters.push({
            id: chapterId,
            order,
            title,
            summary,
            scenarios,
            keywords,
            takeaways,
            content,
            sourcePath: relPath,
          });
          chapterMap.set(`${bookId}/${chapterId}`, content);
        });
      }

      chapters.sort((a, b) => a.order - b.order);

      books.push({
        id: bookId,
        title: String(meta.title || bookId),
        subtitle: meta.subtitle ? String(meta.subtitle) : undefined,
        author: String(meta.author || '佚名'),
        category: String(meta.category || '职场通识'),
        tags: toStringArray(meta.tags),
        summary: String(meta.summary || ''),
        recommendedFor: meta.recommendedFor ? String(meta.recommendedFor) : undefined,
        accentColor: meta.accentColor ? String(meta.accentColor) : undefined,
        ditherPattern: meta.ditherPattern ? String(meta.ditherPattern) : undefined,
        sourceType: 'builtin',
        chapters,
      });
    }
  }

  books.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  return { books, chapterMap };
}

export function corpusPlugin(): Plugin {
  let rootDir = process.cwd();
  let cache = scanCorpus(rootDir);

  function refresh() {
    cache = scanCorpus(rootDir);
  }

  return {
    name: 'zhice-corpus-plugin',
    configResolved(config) {
      rootDir = config.root;
      refresh();
    },
    configureServer(server: ViteDevServer) {
      const corpusDir = path.resolve(rootDir, 'corpus/books');
      if (fs.existsSync(corpusDir)) {
        server.watcher.add(corpusDir);
      }
      const handleFileChange = (changedPath: string) => {
        const normalized = path.resolve(changedPath);
        if (!normalized.startsWith(corpusDir)) return;
        refresh();
        for (const id of [RESOLVED_CATALOG_ID, RESOLVED_LOADERS_ID]) {
          const mod = server.moduleGraph.getModuleById(id);
          if (mod) server.moduleGraph.invalidateModule(mod);
        }
        server.moduleGraph.idToModuleMap.forEach((mod, id) => {
          if (id.startsWith(RESOLVED_CHAPTER_PREFIX)) {
            server.moduleGraph.invalidateModule(mod);
          }
        });
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', handleFileChange);
      server.watcher.on('change', handleFileChange);
      server.watcher.on('unlink', handleFileChange);
    },
    resolveId(id) {
      if (id === CATALOG_VIRTUAL_ID) return RESOLVED_CATALOG_ID;
      if (id === LOADERS_VIRTUAL_ID) return RESOLVED_LOADERS_ID;
      if (id.startsWith(CHAPTER_PREFIX)) return '\0' + id;
      return null;
    },
    load(id) {
      if (id === RESOLVED_CATALOG_ID) {
        const catalog = cache.books.map((book) => ({
          id: book.id,
          title: book.title,
          subtitle: book.subtitle,
          author: book.author,
          category: book.category,
          tags: book.tags,
          summary: book.summary,
          recommendedFor: book.recommendedFor,
          accentColor: book.accentColor,
          ditherPattern: book.ditherPattern,
          sourceType: book.sourceType,
          chapters: book.chapters.map((ch) => ({
            id: ch.id,
            bookId: book.id,
            order: ch.order,
            title: ch.title,
            summary: ch.summary,
            scenarios: ch.scenarios,
            keywords: ch.keywords,
            takeaways: ch.takeaways,
            charCount: ch.content.length,
            estimatedTokens: estimateTokens(ch.content),
            sourcePath: ch.sourcePath,
          })),
        }));
        return `export const builtInBooks = ${JSON.stringify(catalog, null, 2)};\n`;
      }

      if (id === RESOLVED_LOADERS_ID) {
        const entries: string[] = [];
        for (const key of cache.chapterMap.keys()) {
          const [bookId, chapterId] = key.split('/');
          const virtualImport = `${CHAPTER_PREFIX}${encodeURIComponent(bookId)}/${encodeURIComponent(chapterId)}`;
          entries.push(`  ${JSON.stringify(key)}: () => import(${JSON.stringify(virtualImport)})`);
        }
        return `export const builtInChapterLoaders = {\n${entries.join(',\n')}\n};\n`;
      }

      if (id.startsWith(RESOLVED_CHAPTER_PREFIX)) {
        const encodedKey = id.slice(RESOLVED_CHAPTER_PREFIX.length);
        const [rawBookId, rawChapterId] = encodedKey.split('/');
        const key = `${decodeURIComponent(rawBookId)}/${decodeURIComponent(rawChapterId)}`;
        const content = cache.chapterMap.get(key) ?? '';
        return `export default ${JSON.stringify(content)};\n`;
      }

      return null;
    },
  };
}
