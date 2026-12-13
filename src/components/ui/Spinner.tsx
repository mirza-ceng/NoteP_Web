import { cn } from '@/utils/cn';

type SpinnerProps = {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
};

const sizes = {
  sm: 'size-4 border-2',
  md: 'size-6 border-2',
  lg: 'size-9 border-[3px]',
};

export function Spinner({ size = 'md', className, label = 'Yükleniyor' }: SpinnerProps) {
  return (
    <span role="status" aria-label={label} className={cn('inline-flex', className)}>
      <span
        aria-hidden
        className={cn(
          'animate-spin-slow rounded-full border-current border-r-transparent opacity-80',
          sizes[size],
        )}
      />
    </span>
  );
}

type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className }: SkeletonProps) {
  return (
    <span
      aria-hidden
      className={cn('block animate-pulse rounded-control bg-sheet-sunk', className)}
    />
  );
}

/** Tam ekran zarif yükleme durumu (rota korumaları için). */
export function FullScreenLoader({ label = 'Hazırlanıyor' }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper text-graphite">
      <div className="flex flex-col items-center gap-4">
        <Spinner size="lg" className="text-quink" label={label} />
        <p className="font-serif text-lg text-ink">{label}…</p>
      </div>
    </div>
  );
}
