import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeTone = 'neutral' | 'ink' | 'quink' | 'marker' | 'danger';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-sheet-sunk text-graphite',
  ink: 'bg-ink text-sheet',
  quink: 'bg-quink-wash text-quink-deep',
  marker: 'bg-marker text-marker-ink',
  danger: 'bg-danger-wash text-danger',
};

type BadgeBaseProps = {
  tone?: BadgeTone;
  icon?: ReactNode;
  children: ReactNode;
};

const base =
  'inline-flex max-w-full items-center gap-1 rounded-chip px-2.5 py-0.5 text-[0.8125rem] font-medium leading-5 [&_svg]:size-3.5 [&_svg]:shrink-0';

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
  ...rest
}: BadgeBaseProps & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn(base, tones[tone], className)} {...rest}>
      {icon}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Tıklanabilir rozet (ör. "Grupta" → grup sayfası). */
export function Chip({
  tone = 'neutral',
  icon,
  children,
  className,
  type = 'button',
  ...rest
}: BadgeBaseProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        base,
        tones[tone],
        'cursor-pointer transition-[filter] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...rest}
    >
      {icon}
      <span className="truncate">{children}</span>
    </button>
  );
}
