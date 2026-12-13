import { cn } from '@/utils/cn';

/** NoteP işareti: mürekkep kare üzerinde fosforlu kalem şeridi. */
export function BrandMark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-ink', className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect x="3" y="3" width="26" height="26" rx="5" fill="#1A2130" />
        <rect x="8" y="18" width="16" height="5" rx="1.5" fill="#E6F05A" />
        <path d="M10 22V10h2.4l6.2 8.4V10H21v12h-2.4l-6.2-8.4V22z" fill="#FBFCF8" />
      </svg>
      {!compact && <span className="font-serif text-[1.375rem] font-semibold tracking-[-0.01em]">NoteP</span>}
    </span>
  );
}
