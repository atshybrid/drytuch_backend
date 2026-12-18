/**
 * Add random attendance rows for local HR / pay testing (additive only).
 *
 *   pnpm --filter @gumasta/api exec tsx scripts/mfg-seed-test-attendance.ts
 *   COUNT=12 pnpm --filter @gumasta/api exec tsx scripts/mfg-seed-test-attendance.ts
 */
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { ManufactureAttendanceStatus, PrismaClient } from '@gumasta/database';
import {
  addIstCalendarDays,
  dbDateFromIstCalendar,
  istCalendarDate,
} from '../src/modules/manufacturing/manufacturing-date.util';

config({ path: resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length > 0) {
    const i = Math.floor(Math.random() * copy.length);
    out.push(copy.splice(i, 1)[0]!);
  }
  return out;
}

function randomStatus(): ManufactureAttendanceStatus {
  const r = Math.random();
  if (r < 0.72) return ManufactureAttendanceStatus.PRESENT;
  if (r < 0.82) return ManufactureAttendanceStatus.HALF_DAY;
  if (r < 0.9) return ManufactureAttendanceStatus.ABSENT;
  if (r < 0.96) return ManufactureAttendanceStatus.LEAVE;
  return ManufactureAttendanceStatus.ON_DUTY;
}

async function main() {
  const count = Math.max(1, Number(process.env.COUNT ?? 10));
  const today = istCalendarDate();
  const monthStart = `${today.slice(0, 7)}-01`;

  const mfgTenant = await prisma.tenant.findFirst({
    where: {
      deletedAt: null,
      industry: { code: 'MANUFACTURING' },
    },
    select: { id: true, businessName: true },
  });
  if (!mfgTenant) {
    console.error('No MANUFACTURING tenant on this DATABASE_URL');
    process.exit(1);
  }

  const employees = await prisma.manufactureEmployee.findMany({
    where: { tenantId: mfgTenant.id, isActive: true },
    select: { id: true, fullName: true, employeeCode: true },
    orderBy: { fullName: 'asc' },
  });
  if (employees.length === 0) {
    console.error('No active manufacture employees');
    process.exit(1);
  }

  const picked = pickRandom(employees, Math.min(count, employees.length));
  let rowCount = 0;

  for (const emp of picked) {
    let day = monthStart;
    while (day <= today) {
      const status = randomStatus();
      let hoursWorked: number | null = 8;
      if (status === ManufactureAttendanceStatus.HALF_DAY) hoursWorked = 4;
      else if (
        status === ManufactureAttendanceStatus.ABSENT ||
        status === ManufactureAttendanceStatus.LEAVE
      ) {
        hoursWorked = null;
      }

      const workDate = dbDateFromIstCalendar(day);
      await prisma.manufactureEmployeeAttendance.upsert({
        where: { employeeId_workDate: { employeeId: emp.id, workDate } },
        create: {
          tenantId: mfgTenant.id,
          employeeId: emp.id,
          workDate,
          status,
          hoursWorked,
          notes: 'Test attendance (dev seed)',
        },
        update: {
          status,
          hoursWorked,
          notes: 'Test attendance (dev seed)',
        },
      });
      rowCount += 1;
      day = addIstCalendarDays(day, 1);
    }
  }

  console.log(`Tenant: ${mfgTenant.businessName}`);
  console.log(`Period: ${monthStart} → ${today}`);
  console.log(`Upserted ${rowCount} row(s) for ${picked.length} employee(s):`);
  for (const e of picked) {
    console.log(`  ${e.employeeCode} — ${e.fullName}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
