import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** İşlem sürerken Esc / arka plan tıklamasıyla kapanmayı engeller. */
  dismissible?: boolean;
};

const widths = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
};

/**
 * Yerel <dialog> tabanlı modal: odak hapsi, Esc ve erişilebilirlik tarayıcıdan gelir.
 * Mobilde alttan açılan sayfa, masaüstünde ortalanmış kağıt yaprağı.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose();
      }}
      className={cn(
        'm-0 mt-auto w-full max-w-none bg-transparent p-0 text-ink',
        'sm:m-auto sm:w-[calc(100%-2rem)]',
        widths[size],
        'backdrop:bg-black/55 backdrop:backdrop-blur-[2px]',
        'open:animate-[modal-in_180ms_ease-out]',
      )}
    >
      {open && (
        <div className="flex max-h-[90dvh] flex-col rounded-t-sheet bg-sheet shadow-lift sm:rounded-sheet">
          <header className="flex items-start gap-4 px-5 pt-5 pb-3 sm:px-6 sm:pt-6">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-xl leading-tight">
                {title}
              </h2>
              {description && (
                <div id={descId} className="mt-1.5 text-[0.9375rem] text-graphite">
                  {description}
                </div>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center rounded-control text-graphite hover:bg-sheet-sunk hover:text-ink"
              >
                <X className="size-5" />
              </button>
            )}
          </header>
          {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-2 sm:px-6">{children}</div>}
          {footer && (
            <footer className="flex flex-col-reverse gap-2 px-5 pt-3 pb-5 sm:flex-row sm:justify-end sm:px-6 sm:pb-6">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
