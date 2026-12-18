'use client';

import { MoreVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type MobileCardField = {
  label: string;
  value: ReactNode;
};

type Props = {
  title: string;
  subtitle?: string;
  status?: ReactNode;
  fields?: MobileCardField[];
  onPress?: () => void;
  onMore?: () => void;
  leading?: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function MobileDataCard({
  title,
  subtitle,
  status,
  fields,
  onPress,
  onMore,
  leading,
  footer,
  className,
}: Props) {
  const Tag = onPress ? 'button' : 'div';

  return (
    <Tag
      type={onPress ? 'button' : undefined}
      onClick={onPress}
      className={cn(
        'w-full rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm',
        onPress && 'active:scale-[0.99] transition-transform',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {leading ? <div className="shrink-0">{leading}</div> : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-stone-900">{title}</p>
              {subtitle ? <p className="truncate text-sm text-stone-500">{subtitle}</p> : null}
            </div>
            {status ? <div className="shrink-0">{status}</div> : null}
          </div>
          {fields?.length ? (
            <dl className="mt-3 space-y-2">
              {fields.map((f) => (
                <div key={f.label} className="flex items-center justify-between gap-3 text-sm">
                  <dt className="text-stone-500">{f.label}</dt>
                  <dd className="font-medium text-stone-900 text-right">{f.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {footer ? <div className="mt-3">{footer}</div> : null}
        </div>
        {onMore ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMore();
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100"
            aria-label="More actions"
          >
            <MoreVertical size={18} />
          </button>
        ) : null}
      </div>
    </Tag>
  );
}
