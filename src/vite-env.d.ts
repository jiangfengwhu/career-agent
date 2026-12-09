/// <reference types="vite/client" />

declare module 'virtual:corpus-catalog' {
  import type { BookCatalogItem } from '@/types/corpus';
  export const builtInBooks: BookCatalogItem[];
}

declare module 'virtual:corpus-loaders' {
  export const builtInChapterLoaders: Record<string, () => Promise<{ default: string }>>;
}
