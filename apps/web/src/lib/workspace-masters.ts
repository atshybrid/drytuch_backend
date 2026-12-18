import {
  Building2,
  CalendarCheck,
  DoorClosed,
  LayoutGrid,
  Package,
  Users,
  type LucideIcon,
} from 'lucide-react';

/** Office / space types — matches API WorkspaceUnitType enum */
export const WORKSPACE_UNIT_TYPES: Array<{
  value: string;
  label: string;
  short: string;
  desc: string;
  icon: LucideIcon;
  color: string;
}> = [
  {
    value: 'PRIVATE_OFFICE',
    label: 'Private office',
    short: 'Private',
    desc: 'Dedicated lockable office — 1 team, full privacy',
    icon: DoorClosed,
    color: 'bg-indigo-100 text-indigo-800 ring-indigo-200',
  },
  {
    value: 'CABIN',
    label: 'Private cabin',
    short: 'Cabin',
    desc: 'Glass-front cabin — 4 to 12 seats',
    icon: Building2,
    color: 'bg-blue-100 text-blue-800 ring-blue-200',
  },
  {
    value: 'DESK',
    label: 'Dedicated desk',
    short: 'Desk',
    desc: 'Fixed desk in shared floor',
    icon: LayoutGrid,
    color: 'bg-sky-100 text-sky-800 ring-sky-200',
  },
  {
    value: 'OPEN_SEAT',
    label: 'Open coworking',
    short: 'Cowork',
    desc: 'Hot / open seating area',
    icon: Users,
    color: 'bg-teal-100 text-teal-800 ring-teal-200',
  },
  {
    value: 'MEETING_ROOM',
    label: 'Meeting room',
    short: 'Meeting',
    desc: 'Hourly or monthly — AV ready',
    icon: CalendarCheck,
    color: 'bg-violet-100 text-violet-800 ring-violet-200',
  },
  {
    value: 'WAREHOUSE',
    label: 'Warehouse / storage',
    short: 'Storage',
    desc: 'Bulk / storage space',
    icon: Package,
    color: 'bg-amber-100 text-amber-900 ring-amber-200',
  },
];

export function unitTypeLabel(type: string): string {
  return WORKSPACE_UNIT_TYPES.find((t) => t.value === type)?.label ?? type.replace(/_/g, ' ');
}

export function unitTypeMeta(type: string) {
  return WORKSPACE_UNIT_TYPES.find((t) => t.value === type);
}

/** Furnishing options for offices */
export const WORKSPACE_FURNISHING = [
  { value: 'UNFURNISHED', label: 'Unfurnished', desc: 'Shell / bare — tenant brings furniture' },
  { value: 'SEMI_FURNISHED', label: 'Semi-furnished', desc: 'Workstations, chairs, basic setup' },
  { value: 'FURNISHED', label: 'Fully furnished', desc: 'Ready to move — desks, chairs, AC' },
] as const;

export function furnishingLabel(v: string): string {
  return WORKSPACE_FURNISHING.find((f) => f.value === v)?.label ?? v;
}

/** Simple 4-step flow — plain English labels */
export const WORKSPACE_FLOW_STEPS = [
  {
    step: 1,
    id: 'masters',
    title: 'Add offices',
    href: '/workspace/units',
    summary: 'Building → office → rent, CAM, power & GST',
    detail:
      'Add each office with size (SFT), monthly rent (per SFT or fixed), CAM, electricity mode, and optional GSTIN for that office.',
  },
  {
    step: 2,
    id: 'tenants',
    title: 'Add tenants',
    href: '/workspace/lessees',
    summary: 'Who pays rent — company or person',
    detail:
      'Tenant profile with GSTIN, billing address, mobile & email for invoices and WhatsApp reminders.',
  },
  {
    step: 3,
    id: 'lease',
    title: 'Create lease',
    href: '/workspace/leases',
    summary: 'Link tenant + vacant office → activate',
    detail:
      'Pick a vacant office and tenant, set start date & deposit. Agreement auto-fills from your template. Activate to start billing.',
  },
  {
    step: 4,
    id: 'billing',
    title: 'Bill & collect',
    href: '/workspace/billing',
    summary: 'Monthly invoice → payment',
    detail:
      'Generate monthly bills (rent + CAM + meter power). GST as per settings. Print, email, record payment.',
  },
] as const;
