import { useId, type HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type LoaderProps = HTMLAttributes<HTMLDivElement> & {
  size?: number;
};

/**
 * Official shadcn/ui AI Elements <Loader> component:
 * Crisp radial optical SVG spinner with unique clipPath ID & reduced-motion safety.
 */
function LoaderIcon({ size = 16 }: { size?: number }) {
  const clipId = useId();
  return (
    <svg
      height={size}
      strokeLinejoin="round"
      style={{ color: 'currentcolor' }}
      viewBox="0 0 16 16"
      width={size}
      aria-hidden="true"
    >
      <g clipPath={`url(#${clipId})`}>
        <path d="M8 0V4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path
          opacity="0.5"
          d="M8 16V12"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.9"
          d="M3.29773 1.52783L5.64887 4.7639"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.1"
          d="M12.7023 1.52783L10.3511 4.7639"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.4"
          d="M12.7023 14.472L10.3511 11.236"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.6"
          d="M3.29773 14.472L5.64887 11.236"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.2"
          d="M15.6085 5.52783L11.8043 6.7639"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.7"
          d="M0.391602 10.472L4.19583 9.23598"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.3"
          d="M15.6085 10.4722L11.8043 9.2361"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          opacity="0.8"
          d="M0.391602 5.52783L4.19583 6.7639"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
      <defs>
        <clipPath id={clipId}>
          <rect width="16" height="16" fill="white" />
        </clipPath>
      </defs>
    </svg>
  );
}

export function Loader({ className, size = 16, ...props }: LoaderProps) {
  return (
    <div
      className={cn(
        'inline-flex items-center justify-center shrink-0 motion-safe:animate-spin',
        className,
      )}
      {...props}
    >
      <LoaderIcon size={size} />
    </div>
  );
}
