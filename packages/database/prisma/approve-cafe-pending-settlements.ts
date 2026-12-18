/**
 * Dev/local: approve all SUBMITTED cafe handovers + clear stuck counter sessions.
 * Run: pnpm --filter @gumasta/database db:approve-cafe-settlements
 */
import {
  CafeCashHandoverStatus,
  CafeCashSessionStatus,
  CafeTreasuryAccount,
  CafeTreasuryEntryType,
  PrismaClient,
} from '@prisma/client';
import { loadRootEnv } from './load-env';

loadRootEnv();

const prisma = new PrismaClient();

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function todayIstDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

async function postHandoverLedger(
  tenantId: string,
  handoverId: string,
  actualCash: number,
  businessDate: Date,
  userId: string,
) {
  const prefix = `handover-${handoverId}`;
  const existing = await prisma.cafeTreasuryLedgerEntry.findFirst({
    where: { tenantId, idempotencyKey: `${prefix}-from` },
  });
  if (existing) return;
  const amt = round2(actualCash);
  if (amt <= 0) return;
  await prisma.$transaction([
    prisma.cafeTreasuryLedgerEntry.create({
      data: {
        tenantId,
        account: CafeTreasuryAccount.COUNTER,
        amount: -amt,
        entryType: CafeTreasuryEntryType.COUNTER_HANDOVER_TO_CASH,
        refType: 'handover',
        refId: handoverId,
        businessDate,
        createdBy: userId,
        idempotencyKey: `${prefix}-from`,
      },
    }),
    prisma.cafeTreasuryLedgerEntry.create({
      data: {
        tenantId,
        account: CafeTreasuryAccount.CASH,
        amount: amt,
        entryType: CafeTreasuryEntryType.COUNTER_HANDOVER_TO_CASH,
        refType: 'handover',
        refId: handoverId,
        businessDate,
        createdBy: userId,
        idempotencyKey: `${prefix}-to`,
      },
    }),
  ]);
}

async function main() {
  const owner =
    (await prisma.user.findFirst({ where: { mobile: '9100100007', deletedAt: null } })) ??
    (await prisma.user.findFirst({ where: { deletedAt: null }, orderBy: { createdAt: 'asc' } }));
  if (!owner) throw new Error('No user found for reviewedBy');
  const ownerId = owner.id;

  const submitted = await prisma.cafeCashHandover.findMany({
    where: { status: CafeCashHandoverStatus.SUBMITTED },
  });
  console.log(`Approving ${submitted.length} submitted handover(s)...`);
  for (const h of submitted) {
    await prisma.cafeCashHandover.update({
      where: { id: h.id },
      data: {
        status: CafeCashHandoverStatus.APPROVED,
        reviewedBy: ownerId,
        reviewedAt: new Date(),
        ledgerPostedAt: h.ledgerPostedAt ?? new Date(),
      },
    });
    if (h.sessionId) {
      await prisma.cafeCashSession.update({
        where: { id: h.sessionId },
        data: { status: CafeCashSessionStatus.APPROVED },
      });
    }
    if (!h.ledgerPostedAt) {
      await postHandoverLedger(
        h.tenantId,
        h.id,
        Number(h.actualCash),
        h.businessDate,
        ownerId,
      );
      await prisma.cafeCashHandover.update({
        where: { id: h.id },
        data: { ledgerPostedAt: new Date() },
      });
    }
    console.log(`  ✓ handover ${h.id.slice(0, 8)}… actual ₹${h.actualCash}`);
  }

  const closedPending = await prisma.cafeCashSession.updateMany({
    where: { status: CafeCashSessionStatus.CLOSED_PENDING },
    data: { status: CafeCashSessionStatus.APPROVED },
  });
  console.log(`Cleared ${closedPending.count} CLOSED_PENDING session(s).`);

  const calendarToday = todayIstDate();
  const staleOpen = await prisma.cafeCashSession.findMany({
    where: { status: CafeCashSessionStatus.OPEN },
  });
  let staleClosed = 0;
  for (const s of staleOpen) {
    const d = s.businessDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (d >= calendarToday) continue;
    await prisma.cafeCashSession.update({
      where: { id: s.id },
      data: {
        status: CafeCashSessionStatus.APPROVED,
        closedAt: s.closedAt ?? new Date(),
        closedBy: s.closedBy ?? s.openedBy ?? ownerId,
      },
    });
    staleClosed += 1;
    console.log(`  ✓ stale OPEN session ${d} → APPROVED (${s.id.slice(0, 8)}…)`);
  }
  if (staleClosed === 0) console.log('No stale OPEN sessions from prior days.');

  console.log('Done. Biller/manager can open a new shift after app refresh.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
