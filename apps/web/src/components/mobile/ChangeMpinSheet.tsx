'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { formInputClass } from '@/lib/forms/input-classes';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { setMfgMpinMustChange } from '@/lib/mfg-auth';

type Props = {
  open: boolean;
  forced?: boolean;
  onComplete: () => void;
};

export function ChangeMpinSheet({ open, forced, onComplete }: Props) {
  const [currentMpin, setCurrentMpin] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [loading, setLoading] = useState(false);

  const needsCurrent = !forced;

  const submit = async () => {
    if (needsCurrent && (currentMpin.length < 4 || currentMpin.length > 6)) {
      toast.error('Enter your current MPIN (4–6 digits)');
      return;
    }
    if (newMpin.length < 4 || newMpin.length > 6) {
      toast.error('New MPIN must be 4–6 digits');
      return;
    }
    if (newMpin !== confirmMpin) {
      toast.error('MPIN confirmation does not match');
      return;
    }
    if (needsCurrent && newMpin === currentMpin) {
      toast.error('Choose a different MPIN than your current one');
      return;
    }
    setLoading(true);
    try {
      await manufacturingApi.setMpin({
        mpin: newMpin,
        currentMpin: needsCurrent ? currentMpin : undefined,
      });
      setMfgMpinMustChange(false);
      toast.success('MPIN updated successfully');
      setCurrentMpin('');
      setNewMpin('');
      setConfirmMpin('');
      onComplete();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not update MPIN');
    } finally {
      setLoading(false);
    }
  };

  const canSave =
    newMpin.length >= 4 &&
    confirmMpin.length >= 4 &&
    (!needsCurrent || currentMpin.length >= 4);

  return (
    <MobileBottomSheet
      open={open}
      onClose={onComplete}
      dismissOnBackdrop={!forced}
      title={forced ? 'Set your new MPIN' : 'Change MPIN'}
      footer={
        <button
          type="button"
          disabled={loading || !canSave}
          onClick={() => void submit()}
          className="flex w-full min-h-11 items-center justify-center rounded-xl bg-emerald-800 text-sm font-bold text-white disabled:opacity-50 md:min-h-12"
        >
          {loading ? 'Saving…' : 'Save new MPIN'}
        </button>
      }
    >
      <form
        className="space-y-4 pb-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave && !loading) void submit();
        }}
      >
        {forced ? (
          <p className="text-sm text-amber-900 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            You signed in with the default MPIN (last 4 digits of mobile). Choose a new personal MPIN (4–6 digits) to
            continue — you don&apos;t need to enter the old one again.
          </p>
        ) : null}
        {needsCurrent ? (
          <label className="block text-sm font-medium text-stone-700">
            Current MPIN
            <input
              className={`${formInputClass()} mt-1 max-w-full`}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={currentMpin}
              onChange={(e) => setCurrentMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
        ) : null}
        <label className="block text-sm font-medium text-stone-700">
          New MPIN
          <input
            className={`${formInputClass()} mt-1 max-w-full`}
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            value={newMpin}
            onChange={(e) => setNewMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </label>
        <label className="block text-sm font-medium text-stone-700">
          Confirm new MPIN
          <input
            className={`${formInputClass()} mt-1 max-w-full`}
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            value={confirmMpin}
            onChange={(e) => setConfirmMpin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </label>
      </form>
    </MobileBottomSheet>
  );
}
