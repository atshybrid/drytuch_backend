import {
  approverMeetsHandoverRule,
  requiredHandoverApproverRole,
} from './cafe-user.util';

describe('cafe handover approval rules', () => {
  const manager = {
    id: 'mgr',
    roles: [{ id: '1', code: 'CAFE_MANAGER', name: 'Manager' }],
    permissions: ['cafe.cash.approve', 'cafe.manage'],
  };
  const biller = {
    id: 'bill',
    roles: [{ id: '2', code: 'CAFE_COUNTER', name: 'Counter' }],
    permissions: ['cafe.billing', 'cafe.cash.shift', 'cafe.manage'],
  };
  const owner = {
    id: 'own',
    roles: [{ id: '3', code: 'TENANT_ADMIN', name: 'Owner' }],
    permissions: ['cafe.cash.approve'],
  };

  it('biller with cafe.manage still needs manager_or_owner approver (role-based)', () => {
    expect(requiredHandoverApproverRole(biller)).toBe('manager_or_owner');
    expect(approverMeetsHandoverRule(manager, biller).ok).toBe(true);
    expect(approverMeetsHandoverRule(owner, biller).ok).toBe(true);
  });

  it('CAFE_MANAGER shift settlement needs owner', () => {
    const shiftMgr = {
      id: 'sm',
      roles: [{ id: '4', code: 'CAFE_MANAGER', name: 'Manager' }],
      permissions: ['cafe.manage'],
    };
    expect(requiredHandoverApproverRole(shiftMgr)).toBe('owner');
    expect(approverMeetsHandoverRule(manager, shiftMgr).ok).toBe(false);
    expect(approverMeetsHandoverRule(owner, shiftMgr).ok).toBe(true);
  });
});
