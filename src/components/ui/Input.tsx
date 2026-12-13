import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/utils/cn';

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  label?: string;
  hint?: string;
  error?: string | null;
  leadingIcon?: ReactNode;
  /** type="password" ise göster/gizle düğmesi eklenir. */
  revealable?: boolean;
  /** Karakter sayacı için üst sınır. Verilirse sayaç gösterilir. */
  maxChars?: number;
};

export const fieldBase =
  'w-full rounded-control bg-sheet text-ink placeholder:text-pencil ' +
  'shadow-[inset_0_0_0_1px_var(--color-rule)] transition-shadow duration-150 ' +
  'hover:shadow-[inset_0_0_0_1px_var(--color-rule-strong)] ' +
  'focus:outline-none focus-visible:outline-none focus:shadow-[inset_0_0_0_2px_var(--color-quink)] ' +
  'disabled:cursor-not-allowed disabled:bg-sheet-sunk disabled:text-graphite';

export const fieldError =
  'shadow-[inset_0_0_0_1px_var(--color-danger)] hover:shadow-[inset_0_0_0_1px_var(--color-danger)] ' +
  'focus:shadow-[inset_0_0_0_2px_var(--color-danger)]';

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
      {children}
    </label>
  );
}

export function FieldMessage({ id, error, hint }: { id: string; error?: string | null; hint?: string }) {
  if (error) {
    return (
      <p id={id} role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={id} className="text-sm text-graphite">
        {hint}
      </p>
    );
  }
  return null;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    leadingIcon,
    revealable,
    maxChars,
    type = 'text',
    id,
    className,
    value,
    defaultValue,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-msg`;
  const counterId = `${inputId}-count`;
  const [revealed, setRevealed] = useState(false);

  const isPassword = type === 'password';
  const showToggle = isPassword && (revealable ?? true);
  const effectiveType = isPassword && revealed ? 'text' : type;

  const length = String(value ?? defaultValue ?? '').length;
  const over = maxChars !== undefined && length > maxChars;
  const near = maxChars !== undefined && !over && length >= maxChars * 0.9;

  const describedBy = [error || hint ? messageId : null, maxChars !== undefined ? counterId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && <FieldLabel htmlFor={inputId}>{label}</FieldLabel>}
      <div className="relative">
        {leadingIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-pencil [&_svg]:size-4">
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          type={effectiveType}
          value={value}
          defaultValue={defaultValue}
          aria-invalid={error || over ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            fieldBase,
            'h-11 px-3.5 text-[0.9375rem]',
            leadingIcon && 'pl-9',
            showToggle && 'pr-11',
            (error || over) && fieldError,
          )}
          {...rest}
        />
        {showToggle && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? 'Şifreyi gizle' : 'Şifreyi göster'}
            aria-pressed={revealed}
            className="absolute inset-y-1 right-1 grid w-9 place-items-center rounded-control text-graphite hover:bg-sheet-sunk hover:text-ink"
          >
            {revealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {(error || hint || maxChars !== undefined) && (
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
      )}
    </div>
  );
});
