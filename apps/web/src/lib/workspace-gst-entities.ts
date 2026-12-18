export type WorkspaceGstEntity = {
  id: string;
  state: string;
  legalName: string;
  gstin: string;
  isPrimary?: boolean;
};

export type GstRegistrationRow = {
  id?: string;
  state: string;
  gstin: string;
  legalName?: string;
  invoicePrefix?: string;
};

/** All billable GST entities (primary + additional — same state allowed). */
export function buildGstEntitiesFromSettings(settings: {
  propertyName?: string | null;
  state?: string | null;
  gstin?: string | null;
  legalName?: string | null;
  gstRegistrations?: GstRegistrationRow[] | null;
}): WorkspaceGstEntity[] {
  const display = settings.propertyName?.trim() || 'Property';
  const list: WorkspaceGstEntity[] = [];

  if (settings.gstin?.trim()) {
    list.push({
      id: 'primary',
      isPrimary: true,
      state: settings.state?.trim() || '',
      gstin: settings.gstin.trim().toUpperCase(),
      legalName: settings.legalName?.trim() || display,
    });
  }

  for (const r of settings.gstRegistrations ?? []) {
    if (!r.gstin?.trim()) continue;
    list.push({
      id: r.id || r.gstin.trim().toUpperCase(),
      state: r.state?.trim() || '',
      gstin: r.gstin.trim().toUpperCase(),
      legalName: r.legalName?.trim() || display,
    });
  }

  return list;
}

export function formatGstEntityLabel(e: WorkspaceGstEntity): string {
  const parts = [e.legalName, e.state, e.gstin].filter(Boolean);
  return parts.join(' · ');
}
