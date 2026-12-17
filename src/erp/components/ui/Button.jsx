import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cx } from './cx';

const BASE = 'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export const BUTTON_VARIANTS = {
  primary: 'rounded-btn bg-primary text-white hover:bg-primary-700',
  secondary: 'rounded-btn border border-line-strong bg-white text-ink-body hover:bg-surface-subtle',
  outline: 'rounded-btn border border-primary text-primary hover:bg-primary-50',
  ghost: 'rounded-btn text-ink-soft hover:bg-surface-sunken',
  danger: 'rounded-btn bg-danger text-white hover:bg-danger-700',
  success: 'rounded-btn bg-success text-white hover:bg-success-700',
  link: 'text-primary underline-offset-2 hover:underline',
};

export const BUTTON_SIZES = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-base',
  icon: 'h-9 w-9 p-0',
};

/** Class string for places that must style a <Link> or <a> as a button. */
export function buttonClasses({ variant = 'primary', size = 'md', className } = {}) {
  return cx(BASE, BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary, variant === 'link' ? '' : BUTTON_SIZES[size], className);
}

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, icon: Icon, iconRight: IconRight, type = 'button', className, disabled, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      data-variant={variant}
      className={buttonClasses({ variant, size, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : Icon && <Icon size={16} aria-hidden="true" />}
      {children}
      {IconRight && <IconRight size={16} aria-hidden="true" />}
    </button>
  );
});

/** Square icon-only button; `label` is required for screen readers. */
export const IconButton = forwardRef(function IconButton({ icon: Icon, label, variant = 'ghost', className, ...rest }, ref) {
  return (
    <Button ref={ref} variant={variant} size="icon" aria-label={label} title={label} className={cx('rounded-full', className)} {...rest}>
      <Icon size={18} aria-hidden="true" />
    </Button>
  );
});
