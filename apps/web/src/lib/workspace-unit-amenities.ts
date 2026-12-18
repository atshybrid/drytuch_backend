/** Structured amenities / inclusions for workspace units (stored as JSON on unit). */

export type UnitAmenityEntry = {
  enabled: boolean;
  quantity?: number;
  location?: string;
  notes?: string;
};

export type UnitCustomAmenity = {
  label: string;
  enabled: boolean;
  quantity?: number;
  location?: string;
  notes?: string;
};

export type UnitAmenitiesData = {
  custom?: UnitCustomAmenity[];
  [key: string]: UnitAmenityEntry | UnitCustomAmenity[] | undefined;
};

export type AmenityCategory = 'parking' | 'access' | 'services' | 'infrastructure' | 'business';

export type UnitAmenityDefinition = {
  key: string;
  label: string;
  category: AmenityCategory;
  hasQuantity?: boolean;
  quantityLabel?: string;
  quantityPlaceholder?: string;
  hasLocation?: boolean;
  locationLabel?: string;
  locationPlaceholder?: string;
  hasNotes?: boolean;
  notesPlaceholder?: string;
};

export const AMENITY_CATEGORY_LABELS: Record<AmenityCategory, string> = {
  parking: 'Parking & vehicles',
  access: 'Building access',
  services: 'Included services',
  infrastructure: 'Infrastructure',
  business: 'Business support',
};

export const WORKSPACE_UNIT_AMENITY_CATALOG: UnitAmenityDefinition[] = [
  {
    key: 'car_parking',
    label: 'Car parking',
    category: 'parking',
    hasQuantity: true,
    quantityLabel: 'Car slots',
    quantityPlaceholder: 'e.g. 2',
    hasLocation: true,
    locationLabel: 'Where',
    locationPlaceholder: 'Basement B1, surface lot, valet…',
  },
  {
    key: 'bike_parking',
    label: 'Bike / scooter parking',
    category: 'parking',
    hasQuantity: true,
    quantityLabel: 'Bike slots',
    quantityPlaceholder: 'e.g. 4',
    hasLocation: true,
    locationLabel: 'Where',
    locationPlaceholder: 'Ground floor rack, basement…',
  },
  {
    key: 'visitor_parking',
    label: 'Visitor parking',
    category: 'parking',
    hasQuantity: true,
    quantityLabel: 'Visitor slots',
    quantityPlaceholder: 'Shared count',
    hasNotes: true,
    notesPlaceholder: 'Valet, basement, time limits…',
  },
  {
    key: 'ev_charging',
    label: 'EV charging',
    category: 'parking',
    hasQuantity: true,
    quantityLabel: 'Charging points',
    hasLocation: true,
    locationLabel: 'Location',
    locationPlaceholder: 'Basement B2',
  },
  {
    key: 'access_card',
    label: 'Access card / biometric',
    category: 'access',
  },
  {
    key: 'lift',
    label: 'Lift access',
    category: 'access',
    hasNotes: true,
    notesPlaceholder: 'Passenger + freight, 24×7…',
  },
  {
    key: 'wifi',
    label: 'Wi‑Fi / internet',
    category: 'services',
    hasNotes: true,
    notesPlaceholder: 'Dedicated lease line, 1 Gbps…',
  },
  {
    key: 'meeting_room',
    label: 'Meeting room',
    category: 'services',
    hasQuantity: true,
    quantityLabel: 'Hours / month',
    quantityPlaceholder: 'e.g. 8',
    hasNotes: true,
    notesPlaceholder: 'Board room, 6-seater…',
  },
  {
    key: 'conference_room',
    label: 'Conference / board room',
    category: 'services',
    hasQuantity: true,
    quantityLabel: 'Hours / month',
    hasNotes: true,
    notesPlaceholder: 'AV, projector included…',
  },
  {
    key: 'reception',
    label: 'Reception / front desk',
    category: 'services',
    hasNotes: true,
    notesPlaceholder: 'Mail handling, visitor log…',
  },
  {
    key: 'housekeeping',
    label: 'Housekeeping',
    category: 'services',
    hasNotes: true,
    notesPlaceholder: 'Daily / weekly cleaning',
  },
  {
    key: 'tea_coffee',
    label: 'Tea / coffee',
    category: 'services',
  },
  {
    key: 'pantry',
    label: 'Pantry / breakout',
    category: 'services',
    hasNotes: true,
    notesPlaceholder: 'Microwave, water dispenser…',
  },
  {
    key: 'ac',
    label: 'Air conditioning',
    category: 'infrastructure',
    hasNotes: true,
    notesPlaceholder: 'Central HVAC, split AC…',
  },
  {
    key: 'power_backup',
    label: 'Power backup',
    category: 'infrastructure',
    hasNotes: true,
    notesPlaceholder: 'DG, UPS, full backup…',
  },
  {
    key: 'security_24x7',
    label: '24×7 security',
    category: 'infrastructure',
  },
  {
    key: 'cctv',
    label: 'CCTV surveillance',
    category: 'infrastructure',
  },
  {
    key: 'fire_safety',
    label: 'Fire safety systems',
    category: 'infrastructure',
    hasNotes: true,
    notesPlaceholder: 'Sprinklers, alarms, exits…',
  },
  {
    key: 'printing',
    label: 'Printing / photocopy',
    category: 'business',
    hasNotes: true,
    notesPlaceholder: 'B&W / colour limits…',
  },
  {
    key: 'locker',
    label: 'Locker / storage',
    category: 'business',
    hasQuantity: true,
    quantityLabel: 'Lockers',
    hasLocation: true,
    locationLabel: 'Location',
    locationPlaceholder: 'Near unit, basement…',
  },
  {
    key: 'dedicated_storage',
    label: 'Dedicated storage room',
    category: 'business',
    hasNotes: true,
    notesPlaceholder: 'SFT or shelf space…',
  },
];

export function emptyAmenityEntry(): UnitAmenityEntry {
  return { enabled: false };
}

/** Read a catalog amenity row (not `custom`). */
export function amenityCatalogEntry(data: UnitAmenitiesData, key: string): UnitAmenityEntry {
  const v = data[key];
  if (!v || Array.isArray(v)) return emptyAmenityEntry();
  return v;
}

export function createEmptyAmenities(): UnitAmenitiesData {
  const data: UnitAmenitiesData = { custom: [] };
  for (const def of WORKSPACE_UNIT_AMENITY_CATALOG) {
    data[def.key] = emptyAmenityEntry();
  }
  return data;
}

export function parseUnitAmenities(raw: unknown): UnitAmenitiesData {
  const base = createEmptyAmenities();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  for (const def of WORKSPACE_UNIT_AMENITY_CATALOG) {
    const entry = obj[def.key];
    if (entry && typeof entry === 'object') {
      const e = entry as Record<string, unknown>;
      base[def.key] = {
        enabled: Boolean(e.enabled),
        quantity: e.quantity != null ? Number(e.quantity) : undefined,
        location: typeof e.location === 'string' ? e.location : undefined,
        notes: typeof e.notes === 'string' ? e.notes : undefined,
      };
    }
  }

  const custom = obj.custom;
  if (Array.isArray(custom)) {
    base.custom = custom
      .filter((c) => c && typeof c === 'object' && typeof (c as { label?: string }).label === 'string')
      .map((c) => {
        const row = c as Record<string, unknown>;
        return {
          label: String(row.label).trim(),
          enabled: Boolean(row.enabled),
          quantity: row.quantity != null ? Number(row.quantity) : undefined,
          location: typeof row.location === 'string' ? row.location : undefined,
          notes: typeof row.notes === 'string' ? row.notes : undefined,
        };
      });
  }

  return base;
}

/** Strip disabled / empty rows before API save. */
export function serializeUnitAmenities(data: UnitAmenitiesData): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const def of WORKSPACE_UNIT_AMENITY_CATALOG) {
    const entry = amenityCatalogEntry(data, def.key);
    if (!entry.enabled) continue;
    const row: Record<string, unknown> = { enabled: true };
    if (entry.quantity != null && entry.quantity > 0) row.quantity = entry.quantity;
    if (entry.location?.trim()) row.location = entry.location.trim();
    if (entry.notes?.trim()) row.notes = entry.notes.trim();
    out[def.key] = row;
  }

  const custom = (data.custom ?? [])
    .filter((c) => c.label.trim() && c.enabled)
    .map((c) => {
      const row: Record<string, unknown> = { label: c.label.trim(), enabled: true };
      if (c.quantity != null && c.quantity > 0) row.quantity = c.quantity;
      if (c.location?.trim()) row.location = c.location.trim();
      if (c.notes?.trim()) row.notes = c.notes.trim();
      return row;
    });

  if (custom.length) out.custom = custom;
  return out;
}

export function formatAmenityEntry(def: UnitAmenityDefinition, entry?: UnitAmenityEntry): string | null {
  if (!entry?.enabled) return null;
  const parts = [def.label];
  if (entry.quantity != null && entry.quantity > 0) {
    parts.push(
      def.hasQuantity && def.quantityLabel?.includes('Hours')
        ? `${entry.quantity} hrs/mo`
        : `${entry.quantity}`,
    );
  }
  if (entry.location?.trim()) parts.push(entry.location.trim());
  if (entry.notes?.trim()) parts.push(entry.notes.trim());
  return parts.join(' · ');
}

export function summarizeUnitAmenities(data: UnitAmenitiesData, max = 4): string[] {
  const lines: string[] = [];
  for (const def of WORKSPACE_UNIT_AMENITY_CATALOG) {
    const line = formatAmenityEntry(def, amenityCatalogEntry(data, def.key));
    if (line) lines.push(line);
  }
  for (const c of data.custom ?? []) {
    if (!c.enabled || !c.label.trim()) continue;
    const parts = [c.label.trim()];
    if (c.quantity != null && c.quantity > 0) parts.push(String(c.quantity));
    if (c.location?.trim()) parts.push(c.location.trim());
    lines.push(parts.join(' · '));
  }
  return lines.slice(0, max);
}

export function countEnabledAmenities(data: UnitAmenitiesData): number {
  let n = 0;
  for (const def of WORKSPACE_UNIT_AMENITY_CATALOG) {
    if (amenityCatalogEntry(data, def.key).enabled) n += 1;
  }
  n += (data.custom ?? []).filter((c) => c.enabled && c.label.trim()).length;
  return n;
}
