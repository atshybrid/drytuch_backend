export type IdCardOrientation = 'vertical' | 'horizontal';

export type HrmPayrollCycleConfig = {
  periodStartDay?: number;
  periodEndDay?: number;
  creditDayOfMonth?: number;
  creditDaysAfterPeriodEnd?: number;
};

export type HrmIncentiveCycleConfig = {
  salesPeriodStartDay?: number;
  salesPeriodEndDay?: number;
  creditDayOfMonth?: number;
};

export type ManufacturingHrmConfig = {
  factoryLatitude?: number;
  factoryLongitude?: number;
  geofenceRadiusMeters?: number;
  requireGeofenceForFactoryCheckIn?: boolean;
  /** Employee ID card layout — default vertical (portrait CR80). */
  idCardOrientation?: IdCardOrientation;
  /** Card theme — passed to template.js primaryColor / accentColor. */
  idCardPrimaryColor?: string;
  idCardAccentColor?: string;
  payrollCycle?: HrmPayrollCycleConfig;
  incentiveCycle?: HrmIncentiveCycleConfig;
};

export function parseHrmConfig(raw: unknown): ManufacturingHrmConfig {
  if (!raw || typeof raw !== 'object') return { idCardOrientation: 'vertical' };
  const c = raw as Record<string, unknown>;
  const orient = c.idCardOrientation === 'horizontal' ? 'horizontal' : 'vertical';
  const primary =
    typeof c.idCardPrimaryColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c.idCardPrimaryColor.trim())
      ? c.idCardPrimaryColor.trim()
      : undefined;
  const accent =
    typeof c.idCardAccentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c.idCardAccentColor.trim())
      ? c.idCardAccentColor.trim()
      : undefined;
  const payrollCycle =
    c.payrollCycle && typeof c.payrollCycle === 'object'
      ? (c.payrollCycle as HrmPayrollCycleConfig)
      : undefined;
  const incentiveCycle =
    c.incentiveCycle && typeof c.incentiveCycle === 'object'
      ? (c.incentiveCycle as HrmIncentiveCycleConfig)
      : undefined;
  return {
    factoryLatitude: c.factoryLatitude != null ? Number(c.factoryLatitude) : undefined,
    factoryLongitude: c.factoryLongitude != null ? Number(c.factoryLongitude) : undefined,
    geofenceRadiusMeters:
      c.geofenceRadiusMeters != null ? Number(c.geofenceRadiusMeters) : undefined,
    requireGeofenceForFactoryCheckIn: Boolean(c.requireGeofenceForFactoryCheckIn),
    idCardOrientation: orient,
    idCardPrimaryColor: primary,
    idCardAccentColor: accent,
    payrollCycle,
    incentiveCycle,
  };
}

export function mergeHrmConfig(
  existing: unknown,
  patch: Partial<ManufacturingHrmConfig>,
): ManufacturingHrmConfig {
  const base = parseHrmConfig(existing);
  return { ...base, ...patch };
}
