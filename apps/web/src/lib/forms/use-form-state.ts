'use client';

import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldErrors, FormValidator } from './form-types';

type Options<T extends Record<string, unknown>> = {
  initialValues: T;
  validate: FormValidator<T>;
  onSubmit: (values: T) => void | Promise<void>;
};

export function useFormState<T extends Record<string, unknown>>({
  initialValues,
  validate,
  onSubmit,
}: Options<T>) {
  const baselineRef = useRef(initialValues);
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<FieldErrors<T>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(baselineRef.current),
    [values],
  );

  const setField = useCallback(<K extends keyof T>(name: K, value: T[K]) => {
    setValues((prev) => ({ ...prev, [name]: value }));
  }, []);

  const setFieldTouched = useCallback((name: keyof T) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
  }, []);

  const validateAll = useCallback(() => {
    const next = validate(values);
    setErrors(next);
    return next;
  }, [validate, values]);

  const validateField = useCallback(
    (name: keyof T) => {
      const next = validate(values);
      setErrors((prev) => {
        const copy = { ...prev };
        if (next[name]) copy[name] = next[name];
        else delete copy[name];
        return copy;
      });
    },
    [validate, values],
  );

  const reset = useCallback((next?: T) => {
    const base = next ?? baselineRef.current;
    baselineRef.current = base;
    setValues(base);
    setErrors({});
    setTouched({});
    setSubmitAttempted(false);
  }, []);

  const focusFirstError = useCallback((nextErrors: FieldErrors<T>) => {
    const first = Object.keys(nextErrors)[0];
    if (!first) return;
    const el = document.getElementById(String(first));
    el?.focus();
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const handleSubmit = useCallback(
    async (event?: FormEvent) => {
      event?.preventDefault();
      setSubmitAttempted(true);
      const nextErrors = validateAll();
      if (Object.keys(nextErrors).length > 0) {
        focusFirstError(nextErrors);
        return;
      }
      setIsSubmitting(true);
      try {
        await onSubmit(values);
        baselineRef.current = values;
      } finally {
        setIsSubmitting(false);
      }
    },
    [focusFirstError, onSubmit, validateAll, values],
  );

  const fieldError = useCallback(
    (name: keyof T) => {
      const err = errors[name];
      if (!err) return undefined;
      if (submitAttempted || touched[name]) return err;
      return undefined;
    },
    [errors, submitAttempted, touched],
  );

  return {
    values,
    errors,
    touched,
    isDirty,
    isSubmitting,
    submitAttempted,
    setValues,
    setField,
    setFieldTouched,
    validateField,
    validateAll,
    handleSubmit,
    reset,
    fieldError,
  };
}
