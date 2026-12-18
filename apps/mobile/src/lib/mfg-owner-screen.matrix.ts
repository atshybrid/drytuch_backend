/**
 * Owner manufacturing desk — screen registry & navigation smoke checks.
 * Run: pnpm --filter @gumasta/mobile test:owner-screens
 */
import { getBranchNavProfile, getBranchTabOrder } from './branch-tab-config';
import { resolveMoreRole } from '../features/more/more-role';
import {
  OWNER_MORE_ROW_IDS,
  OWNER_STACK_ROUTES,
  OWNER_TAB_SCREENS,
} from './mfg-owner-screen-nav';

const OWNER_PERMS = ['manufacture.manage'];

export function runMfgOwnerScreenMatrix(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (getBranchNavProfile(OWNER_PERMS) !== 'owner') {
    errors.push('getBranchNavProfile(manufacture.manage) should be owner');
  }
  const hrPerms = [
    'manufacture.read',
    'manufacture.hrm.read',
    'manufacture.hrm.manage',
    'manufacture.branch.manage',
  ];
  if (getBranchNavProfile(hrPerms, 'MANAGER', ['MFG_HR_MANAGER']) !== 'hr_admin') {
    errors.push('HR with branch.manage should use hr_admin shell, not manager');
  }
  const mgrPerms = ['manufacture.read', 'manufacture.branch.manage', 'manufacture.hrm.read'];
  if (getBranchNavProfile(mgrPerms, 'MANAGER') !== 'manager') {
    errors.push('Branch manager should stay on manager shell');
  }
  if (resolveMoreRole(null, OWNER_PERMS) !== 'owner') {
    errors.push('resolveMoreRole(manufacture.manage) should be owner');
  }

  const tabIds = getBranchTabOrder('owner').map((t) => t.id);
  for (const id of OWNER_TAB_SCREENS) {
    if (!tabIds.includes(id)) {
      errors.push(`Owner tab missing from config: ${id}`);
    }
  }

  const uniqueStack = new Set(OWNER_STACK_ROUTES);
  if (uniqueStack.size !== OWNER_STACK_ROUTES.length) {
    errors.push('OWNER_STACK_ROUTES contains duplicates');
  }

  const uniqueMore = new Set(OWNER_MORE_ROW_IDS);
  if (uniqueMore.size !== OWNER_MORE_ROW_IDS.length) {
    errors.push('OWNER_MORE_ROW_IDS contains duplicates');
  }

  if (OWNER_STACK_ROUTES.length < 10) {
    errors.push('OWNER_STACK_ROUTES unexpectedly short — update registry when adding owner screens');
  }

  return { ok: errors.length === 0, errors };
}

if (require.main === module) {
  const r = runMfgOwnerScreenMatrix();
  if (!r.ok) {
    console.error('Owner screen matrix failures:\n', r.errors.join('\n'));
    process.exit(1);
  }
  console.log(
    `Mfg owner screen matrix OK — ${OWNER_STACK_ROUTES.length} stack routes, ${OWNER_TAB_SCREENS.length} tabs, ${OWNER_MORE_ROW_IDS.length} more rows`,
  );
}
