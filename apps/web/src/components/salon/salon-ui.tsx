import { cn } from '@/lib/utils';
import * as React from 'react';

type ReactNode = React.ReactNode;

export function SalonPageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        {eyebrow ? (
          <p className="text-caption font-semibold uppercase tracking-[0.18em] text-[#8B6B4A]">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl tracking-tight text-[#1F4D3A] md:text-4xl">
          {title}
        </h1>
        {subtitle ? <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#5C6B63] md:text-base">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}

export function SalonCard({
  children,
  className,
  padding = 'md',
}: {
  children: ReactNode;
  className?: string;
  padding?: 'sm' | 'md' | 'none';
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[1.35rem] border border-[#1F4D3A]/10 bg-white/85 shadow-[0_16px_48px_-36px_rgba(31,77,58,0.55)] backdrop-blur-sm',
        padding === 'md' && 'p-4 md:p-5',
        padding === 'sm' && 'p-3 md:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SalonFieldLabel({
  children,
  htmlFor,
}: {
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-caption font-semibold uppercase tracking-wide text-[#5C6B63]"
    >
      {children}
    </label>
  );
}

export function SalonTouchSelect({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn('salon-touch-input appearance-none', className)}>
      {children}
    </select>
  );
}

export function SalonTouchInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn('salon-touch-input', className)} />;
}

export function SalonTouchButton({
  className,
  variant = 'primary',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
}) {
  return (
    <button
      {...props}
      className={cn(
        'salon-touch-btn w-full disabled:opacity-60',
        variant === 'primary' && 'bg-[#1F4D3A] text-[#F7F3EC]',
        variant === 'secondary' && 'bg-white text-[#1F4D3A] border border-[#1F4D3A]/15',
        variant === 'accent' && 'bg-[#C4A484] text-[#1A2420]',
        variant === 'ghost' && 'bg-[#1F4D3A]/8 text-[#1F4D3A]',
        variant === 'danger' && 'bg-[#A33B3B]/10 text-[#A33B3B] border border-[#A33B3B]/15',
        className,
      )}
    />
  );
}

export function SalonToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-[#1F4D3A]/12 bg-white px-4 py-3 touch-manipulation active:scale-[0.99]"
    >
      <span className="text-left text-sm font-medium text-[#1A2420]">{label}</span>
      <span
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition',
          checked ? 'bg-[#1F4D3A]' : 'bg-[#1F4D3A]/20',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition',
            checked ? 'left-[1.35rem]' : 'left-0.5',
          )}
        />
      </span>
    </button>
  );
}

export function SalonBillPreviewCard({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[1.35rem] border border-[#C4A484]/30 bg-linear-to-br from-[#1F4D3A] via-[#1a4334] to-[#163B2C] p-4 text-[#F7F3EC] shadow-[0_20px_50px_-24px_rgba(31,77,58,0.85)] md:p-5">
      <p className="text-caption font-semibold uppercase tracking-caps text-[#C4A484]">
        Bill preview
      </p>
      {children}
      {footer}
    </div>
  );
}

export function SalonStickyCta({
  label,
  sublabel,
  onClick,
  disabled,
  loading,
  formId,
}: {
  label: string;
  sublabel?: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  formId?: string;
}) {
  return (
    <div className="salon-sticky-cta md:hidden">
      <button
        type={formId ? 'submit' : 'button'}
        form={formId}
        disabled={disabled || loading}
        onClick={onClick}
        className="salon-touch-btn w-full bg-[#C4A484] text-[#1A2420] shadow-lg disabled:opacity-60"
      >
        <span className="flex flex-col items-center gap-0.5">
          <span>{loading ? 'Please wait…' : label}</span>
          {sublabel && !loading ? (
            <span className="text-caption font-medium opacity-80">{sublabel}</span>
          ) : null}
        </span>
      </button>
    </div>
  );
}
