import { CafeCashSessionStatus } from '@prisma/client';

/** Avoid showing OPEN when shift was never formally opened. */
export function normalizeCashSession<T extends {
  status: CafeCashSessionStatus;
  openedAt: Date | null;
  closedAt?: Date | null;
}>(session: T): T {
  if (session.closedAt) {
    if (session.status === CafeCashSessionStatus.OPEN) {
      return { ...session, status: CafeCashSessionStatus.CLOSED_PENDING };
    }
    return session;
  }
  if (session.status === CafeCashSessionStatus.OPEN && !session.openedAt) {
    return { ...session, status: CafeCashSessionStatus.NOT_OPENED };
  }
  if (
    session.status === CafeCashSessionStatus.NOT_OPENED &&
    session.openedAt &&
    !session.closedAt
  ) {
    return { ...session, status: CafeCashSessionStatus.OPEN };
  }
  return session;
}
