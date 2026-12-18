import type { AuthenticatedUser } from '@gumasta/types';
import { canAccess, getCafePermissions } from './cafe-role-access';

export type InventoryCapability =
  | 'inventory.view'
  | 'inventory.manage'
  | 'inventory.consume'
  | 'inventory.movement.purchase'
  | 'inventory.movement.consumption'
  | 'inventory.movement.wastage'
  | 'inventory.movement.adjustment';

export function canInventoryAccess(
  user: AuthenticatedUser | null,
  capability: InventoryCapability,
): boolean {
  if (!user) return false;
  const perms = getCafePermissions(user);
  const full = perms.includes('cafe.inventory');
  const consume = perms.includes('cafe.inventory.consume');

  switch (capability) {
    case 'inventory.view':
      return canAccess(user, 'route.CafeInventoryAdmin');
    case 'inventory.manage':
      return full && canAccess(user, 'route.CafeInventoryMaterialForm');
    case 'inventory.consume':
      return consume || full || canAccess(user, 'tab.raw');
    case 'inventory.movement.purchase':
    case 'inventory.movement.wastage':
    case 'inventory.movement.adjustment':
      return full && canAccess(user, 'route.CafeInventoryMaterialDetail');
    case 'inventory.movement.consumption':
      return (full || consume) && (canAccess(user, 'route.CafeInventoryMaterialDetail') || canAccess(user, 'tab.raw'));
    default:
      return false;
  }
}
