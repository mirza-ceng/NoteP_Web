import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/** Korumalı sayfaların ortak başlık + içerik düzeni. */
export function PageContainer({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10', className)}>
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-title sm:text-[2.125rem]">{title}</h1>
          {description && <p className="mt-1.5 text-graphite">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
