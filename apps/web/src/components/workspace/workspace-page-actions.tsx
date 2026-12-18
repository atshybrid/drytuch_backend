'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WorkspaceBtn } from './workspace-ui';

type ActionItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  hidden?: boolean;
};

export function WorkspacePageActions({
  items,
  className,
}: {
  items: ActionItem[];
  className?: string;
}) {
  const visible = items.filter((i) => !i.hidden);
  const primary = visible.find((i) => i.variant === 'primary') ?? visible[0];
  const rest = visible.filter((i) => i !== primary);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuOpen]);

  if (visible.length === 0) return null;

  return (
    <div className={cn('w-full min-w-0', className)}>
      {/* Desktop: all actions in a row */}
      <div className="hidden flex-wrap items-center justify-end gap-2 lg:flex">
        {visible.map((item) => (
          <WorkspaceBtn
            key={item.id}
            variant={item.variant ?? 'secondary'}
            disabled={item.disabled}
            onClick={item.onClick}
          >
            {item.icon}
            {item.label}
          </WorkspaceBtn>
        ))}
      </div>

      {/* Tablet: 2-column grid */}
      <div className="hidden grid-cols-2 gap-2 sm:grid lg:hidden">
        {visible.map((item) => (
          <WorkspaceBtn
            key={item.id}
            variant={item.variant ?? 'secondary'}
            disabled={item.disabled}
            className="w-full justify-center"
            onClick={item.onClick}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </WorkspaceBtn>
        ))}
      </div>

      {/* Mobile: primary + overflow menu */}
      <div className="flex items-center gap-2 sm:hidden">
        {primary ? (
          <WorkspaceBtn
            variant={primary.variant ?? 'primary'}
            disabled={primary.disabled}
            className="min-w-0 flex-1"
            onClick={primary.onClick}
          >
            {primary.icon}
            <span className="truncate">{primary.label}</span>
          </WorkspaceBtn>
        ) : null}
        {rest.length > 0 ? (
          <div ref={menuRef} className="relative shrink-0">
            <WorkspaceBtn
              variant="secondary"
              size="icon"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <MoreHorizontal size={18} />
            </WorkspaceBtn>
            {menuOpen ? (
              <div
                className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl ring-1 ring-black/5"
                role="menu"
              >
                {rest.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    className={cn(
                      'flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium transition disabled:opacity-50',
                      item.variant === 'danger'
                        ? 'text-red-700 hover:bg-red-50'
                        : 'text-slate-700 hover:bg-slate-50',
                    )}
                    onClick={() => {
                      setMenuOpen(false);
                      item.onClick();
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function WorkspaceFilterChips({
  options,
  value,
  onChange,
  className,
}: {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      {options.map((opt) => (
        <button
          key={opt.value || 'all'}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            'shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition whitespace-nowrap',
            value === opt.value
              ? 'bg-blue-900 text-white shadow-sm'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function WorkspaceCollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-slate-800"
        onClick={() => setOpen((v) => !v)}
      >
        {title}
        <ChevronDown
          size={16}
          className={cn('shrink-0 text-slate-400 transition', open && 'rotate-180')}
        />
      </button>
      {open ? <div className="border-t border-slate-100 px-4 py-3">{children}</div> : null}
    </div>
  );
}
