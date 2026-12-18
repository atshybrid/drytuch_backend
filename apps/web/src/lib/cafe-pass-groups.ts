/** Default pass item groups — shown even before menu items are tagged. */
export const DEFAULT_PASS_GROUPS = [
  { code: 'breakfast-plate', label: 'Breakfast plate (Idli / Poori / Dosa)' },
  { code: 'hot-drinks', label: 'Hot drinks (Tea / Coffee)' },
  { code: 'snacks', label: 'Snacks' },
] as const;

export function passGroupLabel(code: string) {
  return DEFAULT_PASS_GROUPS.find((g) => g.code === code)?.label ?? code.replace(/-/g, ' ');
}

export type PassGroupRow = {
  code: string;
  label: string;
  items: Array<{ id: string; name: string }>;
  itemCount: number;
};

/** Merge API groups with built-in defaults so dropdowns always have options. */
export function mergePassGroups(
  apiGroups: PassGroupRow[] | undefined,
): PassGroupRow[] {
  const byCode = new Map<string, PassGroupRow>();

  for (const g of DEFAULT_PASS_GROUPS) {
    byCode.set(g.code, { code: g.code, label: g.label, items: [], itemCount: 0 });
  }
  for (const g of apiGroups ?? []) {
    byCode.set(g.code, {
      code: g.code,
      label: g.label || passGroupLabel(g.code),
      items: g.items ?? [],
      itemCount: g.itemCount ?? g.items?.length ?? 0,
    });
  }

  return [...byCode.values()].sort((a, b) => a.label.localeCompare(b.label));
}
