'use client';

import type { FormHTMLAttributes, ReactNode } from 'react';

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> & {
  children: ReactNode;
  onSubmit: () => void;
};

export function MobileForm({ children, onSubmit, className, ...props }: Props) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className={className}
      {...props}
    >
      {children}
    </form>
  );
}
