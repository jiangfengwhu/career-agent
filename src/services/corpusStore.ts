import { builtInBooks } from 'virtual:corpus-catalog';
import { builtInChapterLoaders } from 'virtual:corpus-loaders';
import type { BookCatalogItem } from '@/types/corpus';

export function estimateTokens(text: string): number {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x4e00 && code <= 0x9fff) cjk++;
    else other++;
  }
  return Math.max(1, Math.ceil(cjk * 0.75 + other * 0.3));
}

const chapterMemoryCache = new Map<string, string>();

export function getInternalBooks(): BookCatalogItem[] {
  return builtInBooks;
}

export async function loadChapterContent(
  bookId: string,
  chapterId: string,
): Promise<{ content: string; loadMs: number; source: string }> {
  const start = performance.now();
  const key = `${bookId}/${chapterId}`;

  if (chapterMemoryCache.has(key)) {
    return {
      content: chapterMemoryCache.get(key)!,
      loadMs: Math.round((performance.now() - start) * 10) / 10,
      source: 'memory-cache',
    };
  }

  const builtInLoader = builtInChapterLoaders[key];
  if (builtInLoader) {
    const mod = await builtInLoader();
    const content = mod.default ?? '';
    chapterMemoryCache.set(key, content);
    return {
      content,
      loadMs: Math.round((performance.now() - start) * 10) / 10,
      source: 'lazy-chunk',
    };
  }

  throw new Error(`未找到内部章节：${key}`);
}

export function buildCompactCatalogPrompt(books: BookCatalogItem[]): string {
  return books
    .map((book, bIdx) => {
      const chLines = book.chapters
        .map((ch) => {
          const scenariosStr =
            ch.scenarios.length > 0 ? ` | 适用场景: ${ch.scenarios.join('；')}` : '';
          const kwStr = ch.keywords.length > 0 ? ` | 关键词: ${ch.keywords.join('、')}` : '';
          return `  - [${book.id}/${ch.id}] ${ch.title} (${ch.charCount}字)\n    摘要: ${ch.summary}${scenariosStr}${kwStr}`;
        })
        .join('\n');

      return `【专题${bIdx + 1}】${book.title} (bookId: "${book.id}", 领域: ${book.category})\n简介: ${book.summary}\n章节:\n${chLines}`;
    })
    .join('\n\n');
}
