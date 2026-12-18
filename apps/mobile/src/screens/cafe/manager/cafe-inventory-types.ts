export type CafeMaterialRow = {
  id: string;
  name: string;
  unit: string;
  stock: number;
  reorder: number;
  isActive: boolean;
};

export type CafeMovementRow = {
  id: string;
  materialId: string;
  materialName: string;
  unit: string;
  movementType: string;
  quantity: number;
  unitCost: number | null;
  notes: string | null;
  movementDate: string;
};

export type StockFilter = 'all' | 'low' | 'out';

export function parseMaterials(data: {
  materials?: Array<{
    id: string;
    name: string;
    unit: string;
    currentStock: number | string;
    reorderLevel: number | string;
    isActive?: boolean;
  }>;
}): CafeMaterialRow[] {
  return (data.materials ?? []).map((m) => ({
    id: m.id,
    name: m.name,
    unit: m.unit,
    stock: Number(m.currentStock),
    reorder: Number(m.reorderLevel),
    isActive: m.isActive !== false,
  }));
}

export function stockStatus(m: CafeMaterialRow): 'ok' | 'low' | 'out' {
  if (m.stock <= 0) return 'out';
  if (m.stock <= m.reorder) return 'low';
  return 'ok';
}

export function parseMovements(data: { movements?: Array<Record<string, unknown>> }): CafeMovementRow[] {
  return (data.movements ?? []).map((mv) => {
    const mat = mv.material as { name?: string; unit?: string } | undefined;
    return {
      id: String(mv.id),
      materialId: String(mv.materialId),
      materialName: mat?.name ?? '—',
      unit: mat?.unit ?? '',
      movementType: String(mv.movementType ?? ''),
      quantity: Number(mv.quantity ?? 0),
      unitCost: mv.unitCost != null ? Number(mv.unitCost) : null,
      notes: mv.notes != null ? String(mv.notes) : null,
      movementDate: String(mv.movementDate ?? mv.createdAt ?? ''),
    };
  });
}

export function formatMovementWhen(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
