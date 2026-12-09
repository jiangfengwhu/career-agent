export type DitherPattern = 'stairs' | 'bridge' | 'compass' | 'waves' | 'grid' | 'horizon';

export interface ChapterMeta {
  id: string;
  bookId: string;
  order: number;
  title: string;
  summary: string;
  scenarios: string[];
  keywords: string[];
  takeaways: string[];
  charCount: number;
  estimatedTokens: number;
  sourcePath?: string;
}

export interface BookCatalogItem {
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
  sourceType: 'builtin' | 'custom';
  chapters: ChapterMeta[];
}

export interface FullChapter extends ChapterMeta {
  bookTitle: string;
  bookAuthor: string;
  content: string;
}

export interface CustomBookJson {
  schemaVersion?: string;
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  category: string;
  tags?: string[];
  summary: string;
  recommendedFor?: string;
  accentColor?: string;
  ditherPattern?: string;
  chapters: Array<{
    id: string;
    order?: number;
    title: string;
    summary: string;
    scenarios?: string[];
    keywords?: string[];
    takeaways?: string[];
    content: string;
  }>;
}
