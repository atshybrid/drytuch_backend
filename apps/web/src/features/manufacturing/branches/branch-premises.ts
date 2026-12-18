/** Client-side mirror of API branch premises completeness (branchProfile.premises). */

export type BranchPremisesProfile = {
  landOwner?: { name?: string };
  houseOwner?: { name?: string };
  monthlyRentInr?: number;
  rentAdvanceInr?: number;
};

export function premisesFromProfile(profile: Record<string, unknown> | undefined): BranchPremisesProfile | undefined {
  if (!profile?.premises || typeof profile.premises !== 'object') return undefined;
  return profile.premises as BranchPremisesProfile;
}

export function isBranchPremisesComplete(profile: Record<string, unknown> | undefined): boolean {
  const premises = premisesFromProfile(profile);
  if (!premises) return false;
  const hasOwner = Boolean(premises.landOwner?.name?.trim() || premises.houseOwner?.name?.trim());
  const hasRent =
    (premises.monthlyRentInr != null && premises.monthlyRentInr > 0) ||
    (premises.rentAdvanceInr != null && premises.rentAdvanceInr > 0);
  return hasOwner && hasRent;
}

export function branchDocumentsCount(profile: Record<string, unknown> | undefined): number {
  const docs = profile?.documents;
  return Array.isArray(docs) ? docs.length : 0;
}

export function branchComplianceNeedsAttention(input: {
  opsOverdue?: number;
  opsDue?: number;
  premisesComplete?: boolean;
  hasDocuments?: boolean;
  fleetPending?: boolean;
  flaggedLogs?: number;
}): boolean {
  if ((input.opsOverdue ?? 0) > 0 || (input.opsDue ?? 0) > 0) return true;
  if (input.premisesComplete === false) return true;
  if (input.hasDocuments === false) return true;
  if (input.fleetPending) return true;
  if ((input.flaggedLogs ?? 0) > 0) return true;
  return false;
}
