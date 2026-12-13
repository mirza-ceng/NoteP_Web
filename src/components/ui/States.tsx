import type { ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from './Button';

type StateProps = {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/** Boş ekran: ne yapılacağını söyleyen bir davet. */
export function EmptyState({ icon, title, description, action, className }: StateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center px-6 py-14 text-center',
        className,
      )}
    >
      {icon && (
        <div className="mb-5 grid size-14 place-items-center rounded-full bg-sheet text-graphite shadow-sheet [&_svg]:size-6">
          {icon}
        </div>
      )}
      <h3 className="text-xl">{title}</h3>
      {description && <p className="mt-2 max-w-[42ch] text-graphite">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

type ErrorStateProps = Omit<StateProps, 'action' | 'icon'> & {
  onRetry?: () => void;
  retrying?: boolean;
};

/** Hata durumu: ne olduğunu söyler, "Tekrar Dene" ile yeniden dener. */
export function ErrorState({
  title = 'İçerik yüklenemedi',
  description,
  onRetry,
  retrying,
  className,
}: Partial<ErrorStateProps>) {
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <div className="mb-5 grid size-14 place-items-center rounded-full bg-danger-wash text-danger">
        <AlertTriangle className="size-6" />
      </div>
      <h3 className="text-xl">{title}</h3>
      {description && <p className="mt-2 max-w-[42ch] text-graphite">{description}</p>}
      {onRetry && (
        <Button
          variant="secondary"
          className="mt-6"
          onClick={onRetry}
          loading={retrying}
          leadingIcon={<RotateCcw className="size-4" />}
        >
          Tekrar Dene
        </Button>
      )}
    </div>
  );
}
