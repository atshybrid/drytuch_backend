import type { ThermalPrintMeta } from '@gumasta/thermal-print';
import type { FieldDeskContext } from './field-context';

export function fieldMetaFromDesk(desk: FieldDeskContext): ThermalPrintMeta {
  const name = desk.employee.legalEntityName ?? 'Field sale';
  return {
    businessName: name,
    displayName: desk.warehouse?.name ?? name,
    address: desk.warehouse?.code ? `Van · ${desk.warehouse.code}` : null,
  };
}
