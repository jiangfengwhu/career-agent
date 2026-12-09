import { useEffect, useState } from 'react';
import type { ThemePreference } from '@/types/settings';

export type ResolvedTheme = 'light' | 'dark';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  return preference === 'system' ? getSystemTheme() : preference;
}

export function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#05070d' : '#f4f7fc');
  }
}

/**
 * Reactive Light / Dark / System theme hook synchronized with DOM `data-theme`,
 * Tailwind `.dark` class, `color-scheme`, and mobile browser `theme-color`.
 */
export function useTheme(preference: ThemePreference): {
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
} {
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveTheme(preference),
  );

  useEffect(() => {
    const sync = () => {
      const next = resolveTheme(preference);
      setResolvedTheme(next);
      applyThemeToDocument(next);
    };

    sync();

    if (preference !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => sync();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  return { resolvedTheme, isDark: resolvedTheme === 'dark' };
}
