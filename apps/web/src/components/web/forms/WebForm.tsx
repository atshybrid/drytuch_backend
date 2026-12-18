'use client';

import type { FormHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> & {
  children: ReactNode;
  onSubmit: () => void;
  width?: 'narrow' | 'full';
};

export function WebForm({ children, onSubmit, width = 'full', className, ...props }: Props) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className={cn(width === 'narrow' ? 'mx-auto max-w-3xl' : 'w-full', className)}
      {...props}
    >
      {children}
    </form>
  );
}
