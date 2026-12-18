import type { BranchStackParamList } from '../../navigation/types';
import { navigateHrStack } from '../nav';

type LetterParams = BranchStackParamList['EmployeeLetterPreview'];

/** Offer / appointment — preview PDF from latest employee HR data (no separate letter form). */
export function navigateEmployeeLetterFlow(navigation: unknown, params: LetterParams) {
  navigateEmployeeLetterPreview(navigation, params);
}

export function navigateEmployeeLetterPreview(navigation: unknown, params: LetterParams) {
  navigateHrStack(navigation, 'EmployeeLetterPreview', params);
}

/** Where to fix missing letter fields on the employee record. */
export function letterMissingEditSheet(fieldCode: string): 'profile' | 'pay' {
  return fieldCode === 'ctc' ? 'pay' : 'profile';
}

export function letterMissingPrimarySheet(
  missing: Array<{ code: string }> | undefined,
): 'profile' | 'pay' {
  if (!missing?.length) return 'profile';
  if (missing.some((m) => m.code === 'ctc')) return 'pay';
  return 'profile';
}

export function navigateEmployeeLetterEdit(
  navigation: unknown,
  employeeId: string,
  sheet: 'profile' | 'pay',
) {
  navigateHrStack(navigation, 'HrEmployeeDetail', { employeeId, openSheet: sheet });
}
