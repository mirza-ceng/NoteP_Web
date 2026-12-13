import { forwardRef, useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';
import { FieldLabel, FieldMessage, fieldBase, fieldError } from './Input';

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  hint?: string;
  error?: string | null;
  /** Karakter sayacı için üst sınır. Verilirse sayaç gösterilir. */
  maxChars?: number;
  /** Not içeriği gibi uzun metinlerde serif okuma yazısı. */
  reading?: boolean;
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, maxChars, reading, id, className, value, defaultValue, rows = 6, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const messageId = `${fieldId}-msg`;
  const counterId = `${fieldId}-count`;

  const length = String(value ?? defaultValue ?? '').length;
  const over = maxChars !== undefined && length > maxChars;
  const near = maxChars !== undefined && !over && length >= maxChars * 0.9;

  const describedBy = [error || hint ? messageId : null, maxChars ? counterId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>}
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        value={value}
        defaultValue={defaultValue}
        aria-invalid={error || over ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(
          fieldBase,
          'resize-y px-3.5 py-3',
          reading ? 'font-serif text-[1.0625rem] leading-[1.75]' : 'text-[0.9375rem] leading-relaxed',
          (error || over) && fieldError,
        )}
        {...rest}
      />
      <div className="flex items-start justify-between gap-3">
        <FieldMessage id={messageId} error={error} hint={hint} />
        {maxChars !== undefined && (
          <span
            id={counterId}
            aria-live="polite"
            className={cn(
              'ml-auto shrink-0 text-sm tabular-nums',
              over ? 'font-semibold text-danger' : near ? 'text-ink' : 'text-pencil',
            )}
          >
            {length.toLocaleString('tr-TR')} / {maxChars.toLocaleString('tr-TR')}
          </span>
        )}
      </div>
    </div>
  );
});
