import { EntityStatus } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseBranchProfile } from './manufacturing-branch-profile.util';
import {
  brandingFromSettings,
  type MfgPrintBranding,
} from './manufacturing-invoice-config.util';
import { embedBrandingMedia } from './manufacturing-print-media.util';

function pickString(...values: Array<string | null | undefined>): string | null {
  for (const v of values) {
    const s = v?.trim();
    if (s) return s;
  }
  return null;
}

/** Merge legal entity + warehouse + optional retail branch onto group print templates. */
export async function resolveBillPrintBranding(
  prisma: PrismaService,
  tenantId: string,
  opts: {
    warehouseId?: string | null;
    retailBranchId?: string | null;
  },
): Promise<MfgPrintBranding> {
  const settings = await prisma.manufactureSettings.findUnique({ where: { tenantId } });
  let branding = brandingFromSettings(settings);

  let warehouse:
    | {
        gstin: string | null;
        address: string | null;
        city: string | null;
        state: string | null;
        pincode: string | null;
        legalEntityId: string | null;
        branch: { legalEntityId: string | null };
      }
    | null = null;

  if (opts.warehouseId) {
    warehouse = await prisma.warehouse.findFirst({
      where: { id: opts.warehouseId, tenantId, deletedAt: null },
      select: {
        gstin: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
        legalEntityId: true,
        branch: { select: { legalEntityId: true } },
      },
    });
  }

  const legalEntityId =
    warehouse?.legalEntityId ?? warehouse?.branch?.legalEntityId ?? null;

  if (legalEntityId) {
    const entity = await prisma.legalEntity.findFirst({
      where: { id: legalEntityId, tenantId, status: EntityStatus.ACTIVE },
    });
    if (entity) {
      branding = {
        ...branding,
        legalName: entity.legalName,
        gstin: pickString(warehouse?.gstin, entity.gstin, branding.gstin),
        pan: pickString(entity.pan, branding.pan),
        address: pickString(entity.address, warehouse?.address, branding.address),
        city: pickString(entity.city, warehouse?.city, branding.city),
        state: pickString(entity.state, warehouse?.state, branding.state),
        pincode: pickString(entity.pincode, warehouse?.pincode, branding.pincode),
      };
    }
  } else if (warehouse) {
    branding = {
      ...branding,
      gstin: pickString(warehouse.gstin, branding.gstin),
      address: pickString(warehouse.address, branding.address),
      city: pickString(warehouse.city, branding.city),
      state: pickString(warehouse.state, branding.state),
      pincode: pickString(warehouse.pincode, branding.pincode),
    };
  }

  if (opts.retailBranchId) {
    const rb = await prisma.manufactureRetailBranch.findFirst({
      where: { id: opts.retailBranchId, tenantId },
      select: {
        name: true,
        address: true,
        city: true,
        state: true,
        branchProfile: true,
      },
    });
    if (rb) {
      const profile = parseBranchProfile(rb.branchProfile);
      branding = {
        ...branding,
        businessName:
          pickString(profile.invoiceName, profile.displayName, rb.name, branding.businessName) ??
          branding.businessName,
        gstin: pickString(profile.gstin, branding.gstin),
        address: pickString(profile.invoiceAddress, rb.address, branding.address),
        city: pickString(profile.invoiceCity, rb.city, branding.city),
        state: pickString(profile.invoiceState, rb.state, branding.state),
        pincode: pickString(profile.invoicePincode, branding.pincode),
        logoUrl: pickString(profile.logoUrl, branding.logoUrl),
      };
    }
  }

  return embedBrandingMedia(branding);
}
