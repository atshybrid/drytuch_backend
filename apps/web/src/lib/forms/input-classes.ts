import { cn } from '@/lib/utils';

export const formInputClass = (invalid?: boolean) =>
  cn(
    'block w-full min-h-11 rounded-xl border bg-white px-3 text-sm shadow-sm transition',
    'focus:outline-none focus:ring-2',
    invalid
      ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
      : 'border-stone-200 focus:border-emerald-600 focus:ring-emerald-600/20',
  );

export const formTextareaClass = (invalid?: boolean) =>
  cn(formInputClass(invalid), 'min-h-[5.5rem] py-2.5');

export const formSelectClass = (invalid?: boolean) => cn(formInputClass(invalid), 'pr-8');
