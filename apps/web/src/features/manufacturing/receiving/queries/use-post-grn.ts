'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { receivingErrorMessage } from '../receiving.utils';

export function usePostGrn() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (grnId: string) => manufacturingApi.postGrn(grnId),
    onSuccess: () => {
      toast.success('GRN posted — lots moved to quarantine');
      qc.invalidateQueries({ queryKey: ['mfg-grns'] });
      qc.invalidateQueries({ queryKey: ['mfg-lots-quarantine'] });
      qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
    },
    onError: (e) => toast.error(receivingErrorMessage(e instanceof ApiError ? e : e)),
  });
}
