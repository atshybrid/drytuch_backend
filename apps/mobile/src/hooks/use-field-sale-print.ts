import { useCallback } from 'react';
import { billFromApiResponse } from '@gumasta/thermal-print';
import { usePrinter } from '../lib/printer-context';
import { fieldMetaFromDesk } from '../lib/field-print-meta';
import type { FieldDeskContext } from '../lib/field-context';

export function useFieldSalePrint() {
  const { printBill } = usePrinter();

  return useCallback(
    async (desk: FieldDeskContext, billPayload: Record<string, unknown>) => {
      const meta = fieldMetaFromDesk(desk);
      const bill = billFromApiResponse(billPayload);
      await printBill(meta, bill);
    },
    [printBill],
  );
}
