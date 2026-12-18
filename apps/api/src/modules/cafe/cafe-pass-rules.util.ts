export type CafePassPickMode = 'ONE_FROM_GROUP' | 'ANY_IN_SLOT' | 'SPECIFIC_ITEMS';

export const DEFAULT_PASS_GROUP_LABELS: Record<string, string> = {
  'breakfast-plate': 'Breakfast plate (Idli / Poori / Dosa)',
  'hot-drinks': 'Hot drinks (Tea / Coffee)',
  snacks: 'Snacks',
};

export function passGroupLabel(code: string) {
  return DEFAULT_PASS_GROUP_LABELS[code] ?? code.replace(/-/g, ' ');
}

export interface CafePassEntitlement {
  key: string;
  label: string;
  mealSlot?: string;
  mealSize?: 'MINI' | 'FULL';
  qtyPerDay: number;
  pickMode: CafePassPickMode;
  passGroup?: string;
  itemIds?: string[];
}

export interface CafePassRulesJson {
  categories?: string[];
  itemsPerDay?: number;
  entitlements?: CafePassEntitlement[];
}

export interface PassMenuItem {
  id: string;
  name: string;
  passGroup?: string | null;
  mealSize?: string | null;
  category?: { mealSlot?: string | null };
}

function slotOf(item: PassMenuItem) {
  return (item.category?.mealSlot ?? 'ANY').toUpperCase();
}

export function normalizePassRules(raw: unknown): CafePassRulesJson {
  const rules = (raw ?? {}) as CafePassRulesJson;
  if (rules.entitlements?.length) return rules;

  const categories = rules.categories ?? [];
  if (!categories.length) return { entitlements: [] };

  return {
    ...rules,
    entitlements: categories.map((slot) => ({
      key: slot.toLowerCase(),
      label: `${slot} — ${rules.itemsPerDay ?? 1} per day`,
      mealSlot: slot,
      qtyPerDay: rules.itemsPerDay ?? 1,
      pickMode: 'ANY_IN_SLOT' as CafePassPickMode,
    })),
  };
}

function itemMatchesEntitlement(item: PassMenuItem, ent: CafePassEntitlement): boolean {
  if (ent.pickMode === 'SPECIFIC_ITEMS') {
    return !!ent.itemIds?.includes(item.id);
  }
  if (ent.pickMode === 'ONE_FROM_GROUP') {
    return !!ent.passGroup && item.passGroup === ent.passGroup;
  }
  if (ent.mealSlot && slotOf(item) !== ent.mealSlot.toUpperCase()) return false;
  if (ent.mealSize && item.mealSize !== ent.mealSize) return false;
  return true;
}

export function validatePassOrderLines(
  lines: Array<{ menuItemId: string; quantity: number }>,
  items: PassMenuItem[],
  rulesRaw: unknown,
  planName: string,
): void {
  const rules = normalizePassRules(rulesRaw);
  const entitlements = rules.entitlements ?? [];
  if (!entitlements.length) {
    throw new Error(`Pass plan "${planName}" has no rules configured`);
  }

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const usage = new Map<string, number>();
  const groupItems = new Map<string, Set<string>>();

  for (const line of lines) {
    const item = itemMap.get(line.menuItemId);
    if (!item) throw new Error('Invalid menu item');

    const matching = entitlements.filter((e) => itemMatchesEntitlement(item, e));
    if (!matching.length) {
      throw new Error(`${item.name} is not included in ${planName}`);
    }

    const ent = matching[0];
    const qty = Number(line.quantity);
    if (qty <= 0) throw new Error('Invalid quantity');

    usage.set(ent.key, (usage.get(ent.key) ?? 0) + qty);

    if (ent.pickMode === 'ONE_FROM_GROUP') {
      const gKey = `${ent.key}:${ent.passGroup}`;
      if (!groupItems.has(gKey)) groupItems.set(gKey, new Set());
      groupItems.get(gKey)!.add(item.id);
    }
  }

  for (const ent of entitlements) {
    const used = usage.get(ent.key) ?? 0;
    if (used > ent.qtyPerDay) {
      throw new Error(`${ent.label}: max ${ent.qtyPerDay} per day (you have ${used})`);
    }
    if (ent.pickMode === 'ONE_FROM_GROUP') {
      const gKey = `${ent.key}:${ent.passGroup}`;
      const picked = groupItems.get(gKey);
      if (picked && picked.size > 1) {
        throw new Error(`${ent.label}: pick only 1 item from the group per day`);
      }
      if (picked && used > ent.qtyPerDay) {
        throw new Error(`${ent.label}: max ${ent.qtyPerDay} plate(s) per day`);
      }
    }
  }
}

export function summarizeEntitlements(rulesRaw: unknown): string[] {
  const rules = normalizePassRules(rulesRaw);
  return (rules.entitlements ?? []).map((e) => {
    const qty = `${e.qtyPerDay}/day`;
    if (e.pickMode === 'ONE_FROM_GROUP') {
      const g = e.passGroup ? passGroupLabel(e.passGroup) : 'group';
      return `${e.label}: ${qty} — pick 1 from ${g}`;
    }
    if (e.pickMode === 'SPECIFIC_ITEMS') {
      return `${e.label}: ${qty}`;
    }
    const size = e.mealSize ? ` (${e.mealSize.toLowerCase()} meal)` : '';
    return `${e.label}${size}: ${qty}`;
  });
}

export function entitlementCoversItem(
  item: PassMenuItem,
  rulesRaw: unknown,
): CafePassEntitlement | null {
  const rules = normalizePassRules(rulesRaw);
  return (rules.entitlements ?? []).find((e) => itemMatchesEntitlement(item, e)) ?? null;
}
