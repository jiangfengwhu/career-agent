import { useMemo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';

export interface ShimmerProps {
  children: string;
  as?: 'p' | 'span' | 'div';
  className?: string;
  duration?: number;
  spread?: number;
}

/**
 * Official shadcn/ui AI Elements <Shimmer> component:
 * Animated luminous specular gradient sweeping across live status text
 * (replaces block skeletons with refined typographic loading cues).
 */
export function Shimmer({
  children,
  as: Component = 'span',
  className,
  duration = 2,
  spread = 2,
}: ShimmerProps) {
  const dynamicSpread = useMemo(
    () => Math.min(Math.max(children.length * spread, 24), 72),
    [children, spread],
  );

  const style = useMemo(
    () =>
      ({
        '--shimmer-duration': `${duration}s`,
        '--shimmer-spread': `${dynamicSpread}px`,
      }) as CSSProperties,
    [duration, dynamicSpread],
  );

  return (
    <Component className={cn('ai-shimmer-text', className)} style={style}>
      {children}
    </Component>
  );
}
