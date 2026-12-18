import type { ReactNode } from 'react';
import type { Health } from '../_lib/types';

export const tone: Record<Health, string> = {
  ok: 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950',
  warn: 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950',
  bad: 'text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-950',
  muted: 'text-slate-500 bg-slate-100 dark:bg-slate-800',
};

export function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-[15.5px] font-semibold">{title}</h2>
      {hint ? <p className="mb-4 mt-0.5 text-[13px] text-slate-500">{hint}</p> : null}
      {children}
    </section>
  );
}

export function Pill({ h, children }: { h: Health; children: ReactNode }) {
  return (
    <span
      className={`inline-flex w-max items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${tone[h]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 flex-none rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${checked ? 'bg-emerald-700' : 'bg-slate-300 dark:bg-slate-700'}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`}
      />
    </button>
  );
}

export function TabBtn({
  on,
  onClick,
  h,
  children,
}: {
  on: boolean;
  onClick: () => void;
  h?: Health;
  children: ReactNode;
}) {
  const dot = h ? { ok: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-red-500', muted: 'bg-slate-400' }[h] : '';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-semibold ${on ? 'border-emerald-700 text-slate-900 dark:text-white' : 'border-transparent text-slate-500'}`}
    >
      {h ? <span className={`h-2 w-2 rounded-full ${dot}`} /> : null}
      {children}
    </button>
  );
}

export function Field({
  label,
  sub,
  tag,
  error,
  action,
  children,
}: {
  label: string;
  sub?: string;
  tag?: string;
  error?: boolean;
  action?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12.5px] font-semibold">
        {label}
        {sub ? <span className="font-normal text-slate-500"> · {sub}</span> : null}
      </span>
      <div
        className={`flex min-w-0 items-center rounded-lg border focus-within:ring-4 focus-within:ring-emerald-100 dark:focus-within:ring-emerald-950 ${error ? 'border-red-500' : 'border-slate-200 focus-within:border-emerald-700 dark:border-slate-700'}`}
      >
        {children}
        {tag ? <span className="whitespace-nowrap px-2.5 text-xs text-slate-500">{tag}</span> : null}
        {action ? (
          <button
            type="button"
            onClick={action.onClick}
            className="whitespace-nowrap border-l border-slate-200 px-3 py-2 text-[12.5px] font-semibold text-emerald-700 dark:border-slate-700 dark:text-emerald-400"
          >
            {action.label}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Segmented({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { v: string; label: string; h: Health }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold ${value === o.v ? 'bg-white shadow-sm dark:bg-slate-900' : 'text-slate-500'}`}
        >
          <span
            className={`h-2 w-2 rounded-full ${o.h === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'}`}
          />
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CopyLink({
  text,
  label,
  onDone,
}: {
  text: string;
  label: string;
  onDone: (m: string) => void;
}) {
  return (
    <button
      type="button"
      className="text-left text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-400"
      onClick={() => void navigator.clipboard?.writeText(text).then(() => onDone('Copied'))}
    >
      {label}: {text}
    </button>
  );
}

export const pgInputClass =
  'min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[13px] outline-none';
export const pgSelectClass =
  'rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[13px] dark:border-slate-700 dark:bg-slate-900';
export const pgBtnClass =
  'rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900';
export const pgBtnPriClass =
  'rounded-lg bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50';

export function maskClientId(id: string) {
  return id.length > 14 ? `${id.slice(0, 7)}…${id.slice(-7)}` : id;
}
