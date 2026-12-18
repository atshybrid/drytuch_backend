'use client';

export function MobileFormActions({
  onCancel,
  submitLabel = 'Save',
  submittingLabel = 'Saving…',
  isSubmitting,
  disabled,
}: {
  onCancel?: () => void;
  submitLabel?: string;
  submittingLabel?: string;
  isSubmitting?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {onCancel ? (
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="min-h-11 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-700"
        >
          Cancel
        </button>
      ) : null}
      <button
        type="submit"
        disabled={disabled || isSubmitting}
        className="min-h-11 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white disabled:opacity-50 col-span-1"
        style={onCancel ? undefined : { gridColumn: '1 / -1' }}
      >
        {isSubmitting ? submittingLabel : submitLabel}
      </button>
    </div>
  );
}
