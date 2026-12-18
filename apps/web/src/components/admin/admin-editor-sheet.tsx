'use client';

import { useEffect, type FormEvent, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';

/**
 * Edit screen used by admin list pages. Phone: fills the screen with Close · title · Save
 * pinned on top (styles in globals.css `.adm-editor*`). Desktop: centred dialog.
 */
export function AdminEditorSheet({
  open,
  title,
  onClose,
  onSubmit,
  saving,
  saveDisabled,
  saveLabel = 'Save',
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  saving?: boolean;
  saveDisabled?: boolean;
  saveLabel?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="adm-editor-wrap fixed inset-0 z-[150] flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
        className="adm-editor w-full max-w-lg bg-sand shadow-xl"
      >
        <div className="adm-editor-head">
          <button
            type="button"
            onClick={onClose}
            className="adm-editor-close"
            aria-label="Close without saving"
          >
            <X size={20} />
          </button>
          <h2
            className="min-w-0 flex-1 truncate text-[1.1rem] font-bold"
            style={{ fontFamily: 'var(--font-archivo)' }}
          >
            {title}
          </h2>
          <button
            type="submit"
            disabled={saving || saveDisabled}
            className="rounded-full bg-forest px-4 py-1.5 text-sm font-semibold text-sand disabled:opacity-60"
          >
            {saving ? 'Saving…' : saveLabel}
          </button>
        </div>
        <div className="adm-editor-body space-y-4">{children}</div>
      </form>
    </div>
  );
}

/** Page title row with the Add button (floats above the tab bar on phones). */
export function AdminListHeader({
  title,
  subtitle,
  addLabel,
  onAdd,
  extra,
}: {
  title: string;
  subtitle?: ReactNode;
  addLabel: string;
  onAdd: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1
          className="text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
          style={{ fontFamily: 'var(--font-archivo)' }}
        >
          {title}
        </h1>
        {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        {extra}
        <button
          type="button"
          onClick={onAdd}
          className="adm-fab rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-sand"
        >
          <Plus size={18} className="shrink-0" aria-hidden />
          {addLabel}
        </button>
      </div>
    </div>
  );
}

export function FieldLabel({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-[var(--nc-ink)]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] px-3 py-2.5 text-sm';
