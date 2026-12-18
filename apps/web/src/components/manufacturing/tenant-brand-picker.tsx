'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

type BrandRow = {
  id: string;
  legalEntityId: string | null;
  code: string;
  name: string;
  isPrimary?: boolean;
};

type Props = {
  value: string;
  onChange: (brandId: string) => void;
  required?: boolean;
  label?: string;
  enabled?: boolean;
};

export function TenantBrandPicker({
  value,
  onChange,
  required,
  label = 'Brand',
  enabled = true,
}: Props) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEntityId, setNewEntityId] = useState('');

  const brandsQ = useQuery({
    queryKey: ['mfg-org-brands'],
    queryFn: () => manufacturingApi.orgBrands(),
    enabled,
  });

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    enabled: enabled && adding,
  });

  const brands = (brandsQ.data?.brands ?? []) as BrandRow[];
  const entities = (entitiesQ.data?.legalEntities ?? []) as Array<{ id: string; legalName: string }>;

  const createM = useMutation({
    mutationFn: () =>
      manufacturingApi.createOrgBrand({
        name: newName.trim(),
        ...(newEntityId ? { legalEntityId: newEntityId } : {}),
      }),
    onSuccess: (data) => {
      const brand = (data as { brand?: { id: string; name: string } })?.brand;
      if (brand?.id) onChange(brand.id);
      toast.success(`Brand "${brand?.name ?? newName}" added`);
      qc.invalidateQueries({ queryKey: ['mfg-org-brands'] });
      setAdding(false);
      setNewName('');
      setNewEntityId('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not add brand'),
  });

  return (
    <MfgField label={required ? `${label} *` : label}>
      <div className="flex gap-2">
        <MfgSelect className="flex-1" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">— Select brand —</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {b.code ? ` (${b.code})` : ''}
            </option>
          ))}
        </MfgSelect>
        <MfgBtn type="button" variant="secondary" onClick={() => setAdding((v) => !v)}>
          <Plus size={16} className="mr-1" />
          New
        </MfgBtn>
      </div>

      {adding ? (
        <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
          <MfgInput
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Brand name — e.g. Vedic Hivery"
            autoFocus
          />
          <MfgSelect value={newEntityId} onChange={(e) => setNewEntityId(e.target.value)}>
            <option value="">GST company (optional)</option>
            {entities.map((ent) => (
              <option key={ent.id} value={ent.id}>{ent.legalName}</option>
            ))}
          </MfgSelect>
          <div className="flex gap-2">
            <MfgBtn
              type="button"
              className="flex-1"
              disabled={createM.isPending || !newName.trim()}
              onClick={() => createM.mutate()}
            >
              {createM.isPending ? 'Saving…' : 'Save brand'}
            </MfgBtn>
            <MfgBtn type="button" variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </MfgBtn>
          </div>
        </div>
      ) : null}
    </MfgField>
  );
}
