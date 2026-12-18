'use client';

import { MobileBottomSheet } from './MobileBottomSheet';

type Action = {
  label: string;
  onClick: () => void;
  destructive?: boolean;
};

export function MobileActionSheet({
  open,
  onClose,
  title,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  actions: Action[];
}) {
  return (
    <MobileBottomSheet open={open} onClose={onClose} title={title}>
      <div className="space-y-2">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            onClick={() => {
              action.onClick();
              onClose();
            }}
            className={`flex min-h-11 w-full items-center rounded-xl px-4 py-3 text-left text-sm font-semibold ${
              action.destructive
                ? 'text-red-700 hover:bg-red-50'
                : 'text-stone-800 hover:bg-stone-50'
            }`}
          >
            {action.label}
          </button>
        ))}
      </div>
    </MobileBottomSheet>
  );
}
