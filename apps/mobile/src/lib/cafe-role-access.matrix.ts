/**
 * Executable access matrix checks for demo seed permission sets.
 * Run: npx tsx apps/mobile/src/lib/cafe-role-access.matrix.ts
 */
import {
  CAFE_ROLES,
  canAccess,
  mockCafeUser,
  type CafeCapability,
  type CafeRole,
} from './cafe-role-access';

type Row = { feature: string; cap: CafeCapability; admin: boolean; manager: boolean; biller: boolean; kitchen: boolean };

const ROWS: Row[] = [
  { feature: 'Desk tab', cap: 'tab.desk', admin: true, manager: true, biller: true, kitchen: false },
  { feature: 'Bill tab', cap: 'tab.bill', admin: false, manager: true, biller: false, kitchen: false },
  { feature: 'Kitchen tab', cap: 'tab.kitchen', admin: false, manager: false, biller: false, kitchen: true },
  { feature: 'Raw tab', cap: 'tab.raw', admin: false, manager: false, biller: false, kitchen: true },
  { feature: 'POS billing', cap: 'pos.billing', admin: false, manager: true, biller: true, kitchen: false },
  { feature: 'Menu admin', cap: 'route.CafeMenuAdmin', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Inventory', cap: 'route.CafeInventoryAdmin', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Purchases', cap: 'route.CafePurchasesHub', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Branch bills', cap: 'route.CafeBills', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Sell pass', cap: 'route.CafePassSale', admin: true, manager: true, biller: true, kitchen: false },
  { feature: 'Pass list', cap: 'route.CafePassesList', admin: true, manager: true, biller: true, kitchen: false },
  { feature: 'Customers', cap: 'route.CafeCustomers', admin: true, manager: true, biller: true, kitchen: false },
  { feature: 'Attendance', cap: 'route.CafeStaffAttendance', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Payroll', cap: 'route.CafePayroll', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Team', cap: 'route.CafeTeam', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Cash hub', cap: 'route.CafeFinanceHub', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Bank', cap: 'cash.bank', admin: true, manager: false, biller: false, kitchen: false },
  { feature: 'Expenses', cap: 'route.CafeExpenses', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Reports', cap: 'route.CafeReportsHub', admin: true, manager: true, biller: false, kitchen: false },
  { feature: 'Business settings', cap: 'route.CafeBusinessSettings', admin: true, manager: false, biller: false, kitchen: false },
  { feature: 'Cafe setup', cap: 'route.CafeOperationsSettings', admin: true, manager: false, biller: false, kitchen: false },
  { feature: 'Printer', cap: 'route.PrinterSettings', admin: true, manager: true, biller: true, kitchen: false },
  { feature: 'Kitchen route (more)', cap: 'route.CafeKitchen', admin: true, manager: true, biller: false, kitchen: true },
  { feature: 'Raw log', cap: 'route.CafeRaw', admin: true, manager: true, biller: false, kitchen: true },
];

function roleResult(role: CafeRole, cap: CafeCapability) {
  return canAccess(mockCafeUser(role), cap);
}

export function runCafeAccessMatrix(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const row of ROWS) {
    const expected: Record<CafeRole, boolean> = {
      TENANT_ADMIN: row.admin,
      CAFE_MANAGER: row.manager,
      CAFE_COUNTER: row.biller,
      CAFE_KITCHEN: row.kitchen,
    };
    for (const role of CAFE_ROLES) {
      const got = roleResult(role, row.cap);
      const exp = expected[role];
      if (got !== exp) {
        errors.push(`${row.feature} / ${role}: expected ${exp}, got ${got}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

if (require.main === module) {
  const r = runCafeAccessMatrix();
  if (!r.ok) {
    console.error('Matrix failures:\n', r.errors.join('\n'));
    process.exit(1);
  }
  console.log(`Cafe access matrix OK (${ROWS.length} features × ${CAFE_ROLES.length} roles)`);
}
