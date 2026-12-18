import type { PrismaService } from '../../common/prisma/prisma.service';
import {
  mergeBranchProfile,
  parseBranchProfile,
  branchProfileToJson,
  type BranchProfile,
} from './manufacturing-branch-profile.util';
import { ManufactureRetailBranchStaffApprovalStatus, type Prisma } from '@gumasta/database';

const ACTIVE_MANAGER_WHERE = {
  staffRole: 'MANAGER' as const,
  approvalStatus: 'ACTIVE' as const,
};

/** One manager per outlet — includes pending HR approval. */
const MANAGER_SLOT_OCCUPIED_WHERE = {
  staffRole: 'MANAGER' as const,
  approvalStatus: {
    in: [
      ManufactureRetailBranchStaffApprovalStatus.ACTIVE,
      ManufactureRetailBranchStaffApprovalStatus.PENDING_APPROVAL,
    ],
  },
};

export async function listActiveBranchManagers(
  prisma: PrismaService,
  tenantId: string,
  retailBranchId: string,
) {
  return prisma.manufactureRetailBranchStaff.findMany({
    where: { tenantId, retailBranchId, ...ACTIVE_MANAGER_WHERE },
    include: {
      employee: {
        select: { id: true, fullName: true, employeeCode: true, userId: true },
      },
    },
    orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'asc' }],
  });
}

export async function assertSingleBranchManagerSlot(
  prisma: PrismaService,
  tenantId: string,
  retailBranchId: string,
  employeeId: string,
) {
  const other = await prisma.manufactureRetailBranchStaff.findFirst({
    where: {
      tenantId,
      retailBranchId,
      ...MANAGER_SLOT_OCCUPIED_WHERE,
      NOT: { employeeId },
    },
    include: { employee: { select: { fullName: true } } },
  });
  if (other) {
    const pending = other.approvalStatus === 'PENDING_APPROVAL';
    return {
      ok: false as const,
      message: pending
        ? `This outlet already has branch manager ${other.employee.fullName} (pending approval). Remove or change their duty before assigning another manager.`
        : `This outlet already has branch manager ${other.employee.fullName}. Remove or change their duty before assigning another manager.`,
    };
  }
  return { ok: true as const };
}

/** Default handover approver: profile setting → sole manager → primary manager → first manager. */
export async function resolveHandoverManagerEmployeeId(
  prisma: PrismaService,
  tenantId: string,
  retailBranchId: string,
  branchProfileRaw: unknown,
): Promise<string | null> {
  const profile = parseBranchProfile(branchProfileRaw);
  if (profile.defaultHandoverManagerEmployeeId) {
    const linked = await prisma.manufactureRetailBranchStaff.findFirst({
      where: {
        tenantId,
        retailBranchId,
        employeeId: profile.defaultHandoverManagerEmployeeId,
        ...ACTIVE_MANAGER_WHERE,
      },
      select: { employeeId: true },
    });
    if (linked) return linked.employeeId;
  }
  const managers = await listActiveBranchManagers(prisma, tenantId, retailBranchId);
  if (managers.length === 1) return managers[0].employeeId;
  const primary = managers.find((m) => m.isPrimary);
  if (primary) return primary.employeeId;
  return managers[0]?.employeeId ?? null;
}

export async function syncDefaultHandoverManagerInProfile(
  prisma: PrismaService,
  tenantId: string,
  retailBranchId: string,
  branchProfileRaw: unknown,
) {
  const profile = parseBranchProfile(branchProfileRaw);
  const managers = await listActiveBranchManagers(prisma, tenantId, retailBranchId);
  let nextDefault = profile.defaultHandoverManagerEmployeeId;
  if (nextDefault && !managers.some((m) => m.employeeId === nextDefault)) {
    nextDefault = undefined;
  }
  if (!nextDefault && managers.length === 1) {
    nextDefault = managers[0].employeeId;
  }
  if (!nextDefault && managers.length > 1) {
    const primary = managers.find((m) => m.isPrimary);
    nextDefault = primary?.employeeId ?? managers[0]?.employeeId;
  }
  if (nextDefault === profile.defaultHandoverManagerEmployeeId) return null;
  const merged = mergeBranchProfile(branchProfileRaw, {
    defaultHandoverManagerEmployeeId: nextDefault,
  });
  return branchProfileToJson(merged) as Prisma.InputJsonValue;
}

const HANDOVER_MANAGER_LINE = /^handoverManagerEmployeeId:([0-9a-f-]{36})$/i;

/** Biller-selected approver on close counter (first line of settlement notes). */
export function encodeCounterHandoverSettlementNotes(
  handoverManagerEmployeeId: string,
  userNotes?: string,
) {
  const lines = [`handoverManagerEmployeeId:${handoverManagerEmployeeId.trim()}`];
  const rest = userNotes?.trim();
  if (rest) lines.push(rest);
  return lines.join('\n');
}

export function parseCounterHandoverManagerEmployeeId(settlementNotes: string | null | undefined) {
  if (!settlementNotes?.trim()) return null;
  for (const line of settlementNotes.split('\n')) {
    const m = line.trim().match(HANDOVER_MANAGER_LINE);
    if (m?.[1]) return m[1];
  }
  return null;
}

export function validateDefaultHandoverManager(
  profile: BranchProfile,
  managerEmployeeIds: Set<string>,
): string | null {
  const id = profile.defaultHandoverManagerEmployeeId?.trim();
  if (!id) return null;
  if (!managerEmployeeIds.has(id)) {
    return 'Default handover manager must be an active branch manager on this outlet';
  }
  return null;
}
