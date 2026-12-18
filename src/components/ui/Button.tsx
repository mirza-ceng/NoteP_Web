import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Yükleme sırasında gösterilecek metin (verilmezse çocuklar korunur). */
  loadingText?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  fullWidth?: boolean;
};

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-quink text-white hover:bg-quink-deep active:translate-y-px disabled:bg-quink/50',
  secondary:
    'bg-sheet text-ink shadow-sheet hover:bg-sheet-sunk/60 hover:shadow-[0_0_0_1px_var(--color-rule-strong)] disabled:text-pencil',
  ghost: 'bg-transparent text-graphite hover:bg-sheet-sunk hover:text-ink disabled:text-pencil',
  danger: 'bg-danger text-white hover:bg-[#931c24] active:translate-y-px disabled:bg-danger/50',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-[0.9375rem] gap-2',
  lg: 'h-12 px-5 text-base gap-2',
  icon: 'size-10 justify-center',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    loadingText,
    leadingIcon,
    trailingIcon,
    fullWidth,
    disabled,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control font-medium whitespace-nowrap',
        'transition-[background-color,box-shadow,color,transform] duration-150 select-none',
        'disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size="sm" label={loadingText ?? 'İşleniyor'} /> : leadingIcon}
      {size !== 'icon' && (loading && loadingText ? loadingText : children)}
      {size === 'icon' && !loading && children}
      {!loading && trailingIcon}
    </button>
  );
});
