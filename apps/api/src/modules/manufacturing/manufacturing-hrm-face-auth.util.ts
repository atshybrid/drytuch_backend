/** Who may enroll or approve face photos for attendance. */
export function canManageFaceEnrollment(permissions?: string[]): boolean {
  if (!permissions?.length) return false;
  const set = new Set(permissions);
  return (
    set.has('manufacture.manage') ||
    set.has('manufacture.hrm.manage') ||
    set.has('manufacture.branch.manage')
  );
}

export function canReadFaceEnrollment(permissions?: string[]): boolean {
  if (!permissions?.length) return false;
  const set = new Set(permissions);
  return (
    canManageFaceEnrollment(permissions) ||
    set.has('manufacture.hrm.read') ||
    set.has('manufacture.hrm.attendance.self')
  );
}
