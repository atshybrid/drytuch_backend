'use client';

import { FormEvent, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { SalonTouchButton, SalonTouchInput } from '@/components/salon/salon-ui';

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (client: { id: string; name: string; mobile: string }) => void;
};

export function QuickAddClientModal({ open, onClose, onCreated }: Props) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');

  const create = useMutation({
    mutationFn: () =>
      salonApi.createClient({
        name: name.trim(),
        mobile: mobile.trim(),
      }),
    onSuccess: (res) => {
      const c = ((res as { client?: Record<string, unknown> }).client ??
        res) as Record<string, unknown>;
      toast.success('Client added');
      qc.invalidateQueries({ queryKey: ['salon-clients'] });
      onCreated({
        id: String(c.id ?? ''),
        name: String(c.name ?? ''),
        mobile: String(c.mobile ?? ''),
      });
      setName('');
      setMobile('');
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  if (!open) return null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || mobile.trim().length !== 10) {
      toast.error('Name and 10-digit mobile required');
      return;
    }
    create.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-3xl bg-[#F7F3EC] p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#1F4D3A]">
            <UserPlus size={20} />
            <h2 className="font-semibold">Quick add client</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-black/5">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-semibold uppercase text-[#5C6B63]">
            Name
            <SalonTouchInput
              className="mt-1 normal-case"
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </label>
          <label className="block text-xs font-semibold uppercase text-[#5C6B63]">
            Mobile
            <SalonTouchInput
              className="mt-1 normal-case"
              placeholder="10-digit mobile"
              inputMode="numeric"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
          </label>
          <SalonTouchButton type="submit" className="w-full" disabled={create.isPending}>
            {create.isPending ? 'Saving…' : 'Add & select client'}
          </SalonTouchButton>
        </form>
      </div>
    </div>
  );
}
