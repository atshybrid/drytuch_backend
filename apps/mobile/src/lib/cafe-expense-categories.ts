/** Suggested expense categories for picker UI (stored as string on CafeExpense). */
export const CAFE_EXPENSE_CATEGORY_PRESETS = [
  'Milk & Dairy',
  'Vegetables',
  'Fruits',
  'Meat & Chicken',
  'Groceries / Provisions',
  'Gas & Fuel',
  'Cleaning Supplies',
  'Maintenance',
  'Electricity / Utilities',
  'Packaging',
  'Staff Meals',
  'Marketing',
  'Transport',
  'Equipment',
  'Other',
] as const;

export function expenseCategoryIcon(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('milk') || c.includes('dairy')) return 'cup';
  if (c.includes('vegetable')) return 'carrot';
  if (c.includes('fruit')) return 'fruit-cherries';
  if (c.includes('meat') || c.includes('chicken')) return 'food-drumstick';
  if (c.includes('gas') || c.includes('fuel')) return 'gas-station';
  if (c.includes('clean')) return 'spray-bottle';
  if (c.includes('maint')) return 'wrench';
  if (c.includes('util') || c.includes('electric')) return 'flash';
  if (c.includes('pack')) return 'package-variant';
  if (c.includes('staff') || c.includes('meal')) return 'food';
  if (c.includes('market')) return 'bullhorn';
  if (c.includes('transport')) return 'truck';
  return 'receipt';
}

export function expenseCategoryTint(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('milk')) return '#e0f2fe';
  if (c.includes('vegetable')) return '#dcfce7';
  if (c.includes('fruit')) return '#fce7f3';
  if (c.includes('meat')) return '#fee2e2';
  if (c.includes('gas')) return '#fef3c7';
  return '#f1f5f9';
}
