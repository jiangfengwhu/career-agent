import { useEffect, useRef } from 'react';
import { safeSetMarkdownHTML } from '@/lib/sanitizeHtml';
import { cn } from '@/lib/utils';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export function MarkdownContent({ content, className }: MarkdownContentProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    void safeSetMarkdownHTML(el, content).catch(() => {
      if (!cancelled) {
        el.textContent = content;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [content]);

  return <div ref={containerRef} className={cn('glass-prose', className)} />;
}
