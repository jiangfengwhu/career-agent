import { marked } from 'marked';

marked.setOptions({
  breaks: true,
  gfm: true,
});

const ALLOWED_ELEMENTS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'del',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'a',
  'span',
];

const ALLOWED_ATTRIBUTES = ['href', 'title', 'class'];

type DOMPurifyModule = typeof import('dompurify');
let domPurifyPromise: Promise<DOMPurifyModule['default']> | null = null;

function loadDOMPurify() {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? (mod as unknown as DOMPurifyModule['default']));
  return domPurifyPromise;
}

interface ElementWithSetHTML extends Element {
  setHTML(
    input: string,
    options?: {
      sanitizer?: {
        elements?: string[];
        attributes?: string[];
      };
    },
  ): void;
}

export function markdownToHtml(markdown: string): string {
  const rendered = marked.parse(markdown, { async: false });
  return typeof rendered === 'string' ? rendered : '';
}

/**
 * Safely sanitizes and inserts rendered Markdown HTML into a DOM container.
 * Uses native Sanitizer API (`Element.prototype.setHTML`) where available,
 * and lazy-loads DOMPurify only as a fallback matching native Sanitizer rules.
 */
export async function safeSetMarkdownHTML(el: HTMLElement, markdown: string): Promise<void> {
  const html = markdownToHtml(markdown);

  if ('setHTML' in Element.prototype) {
    (el as unknown as ElementWithSetHTML).setHTML(html, {
      sanitizer: {
        elements: ALLOWED_ELEMENTS,
        attributes: ALLOWED_ATTRIBUTES,
      },
    });
  } else {
    const DOMPurify = await loadDOMPurify();
    el.innerHTML = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [...ALLOWED_ELEMENTS, '#text'],
      ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: false,
    });
  }

  // Harden any rendered links safely
  el.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? '';
    if (!/^https?:\/\//i.test(href) && !href.startsWith('#')) {
      anchor.removeAttribute('href');
    } else {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });
}
