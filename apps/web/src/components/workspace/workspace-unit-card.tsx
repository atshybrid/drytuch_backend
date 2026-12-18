'use client';

import { useState, type ComponentType } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ImageIcon,
  Pencil,
  Trash2,
  Zap,
  Building2,
  Gauge,
} from 'lucide-react';
import { SafeImage } from '@/components/ui/safe-image';
import { ImageLightbox } from '@/components/ui/image-lightbox';
import {
  WorkspaceStatusBadge,
  WorkspaceUnitTypeBadge,
  WorkspaceBtn,
} from '@/components/workspace/workspace-ui';
import { unitTypeLabel, furnishingLabel } from '@/lib/workspace-masters';
import {
  parseUnitAmenities,
  summarizeUnitAmenities,
} from '@/lib/workspace-unit-amenities';
import { workspaceMediaUrl } from '@/lib/workspace-media';
import { formatInr, cn } from '@/lib/utils';

export type WorkspaceUnitRow = {
  id: string;
  unitNo: string;
  floor: number;
  unitType: string;
  areaSft: number;
  status: string;
  furnishing?: string;
  seatCount?: number | null;
  rentPerSft: number;
  rentBillingMode?: string;
  rentMonthlyLumpsum?: number;
  gstPercentOverride?: number | null;
  billingGstin?: string | null;
  maintenanceMode: string;
  maintenancePerSft: number;
  maintenanceLumpsum: number;
  powerBillingMode: string;
  powerUnitRate: number;
  powerMonthlyFlat: number;
  meterNo?: string;
  notes?: string;
  images?: string[];
  amenities?: Record<string, unknown>;
  building?: { id: string; name: string };
  estMonthlyBill?: number;
  meterOpeningReading?: number | null;
  meterLastClosingReading?: number | null;
  rentGstTreatment?: string;
  maintenanceGstTreatment?: string;
};

function rentLabel(u: WorkspaceUnitRow) {
  if (u.rentBillingMode === 'MONTHLY_FLAT') {
    return `${formatInr(u.rentMonthlyLumpsum ?? 0)} / month flat`;
  }
  return `${formatInr(u.rentPerSft)} / SFT`;
}

function camLabel(u: WorkspaceUnitRow) {
  if (u.maintenanceMode === 'LUMPSUM') {
    return `${formatInr(u.maintenanceLumpsum)} flat`;
  }
  return `${formatInr(u.maintenancePerSft)} / SFT`;
}

function powerLabel(u: WorkspaceUnitRow) {
  if (u.powerBillingMode === 'MONTHLY_FLAT') {
    return `${formatInr(u.powerMonthlyFlat)} / month`;
  }
  return `${formatInr(u.powerUnitRate)} / unit`;
}

export function WorkspaceUnitCard({
  unit: u,
  hideBuildingName,
  variant = 'list',
  onEdit,
  onDelete,
}: {
  unit: WorkspaceUnitRow;
  hideBuildingName?: boolean;
  variant?: 'list' | 'grid';
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const amenities = parseUnitAmenities(u.amenities);
  const amenityLines = summarizeUnitAmenities(amenities, 12);
  const images = (u.images ?? []).filter(Boolean);
  const lightboxImages = images.map((src, i) => ({
    src: workspaceMediaUrl(src),
    alt: `${u.unitNo} photo ${i + 1}`,
  }));

  if (variant === 'grid') {
    return (
      <GridUnitCard
        unit={u}
        hideBuildingName={hideBuildingName}
        open={open}
        setOpen={setOpen}
        images={images}
        lightboxImages={lightboxImages}
        lightboxIdx={lightboxIdx}
        setLightboxIdx={setLightboxIdx}
        lightboxOpen={lightboxOpen}
        setLightboxOpen={setLightboxOpen}
        amenityLines={amenityLines}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    );
  }

  return (
    <article
      className={cn(
        'w-full min-w-0 rounded-xl border border-slate-200/90 bg-white transition',
        open ? 'shadow-md ring-1 ring-blue-900/10' : 'shadow-sm hover:border-slate-300',
      )}
    >
      <div className="flex flex-col gap-3 p-3 sm:grid sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-4 sm:p-4">
        <button
          type="button"
          className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 sm:h-[72px] sm:w-24"
          onClick={() => {
            if (images.length) {
              setLightboxIdx(0);
              setLightboxOpen(true);
            }
          }}
          aria-label={images.length ? 'View photos' : 'No photos'}
        >
          {images[0] ? (
            <SafeImage
              src={workspaceMediaUrl(images[0])}
              alt={u.unitNo}
              fill
              className="object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-slate-400">
              <ImageIcon size={22} />
            </span>
          )}
          {images.length > 1 ? (
            <span className="absolute bottom-1 right-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
              +{images.length - 1}
            </span>
          ) : null}
        </button>

        <div className="min-w-0 sm:col-span-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">{u.unitNo}</h3>
            <WorkspaceUnitTypeBadge type={u.unitType} />
            <WorkspaceStatusBadge status={u.status} />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
            <span className="font-medium text-slate-700">{u.areaSft.toLocaleString()} SFT</span>
            {u.furnishing && u.furnishing !== 'UNFURNISHED' ? (
              <> · {furnishingLabel(u.furnishing)}</>
            ) : null}
            {u.seatCount ? <> · {u.seatCount} seats</> : null}
            <> · Floor {u.floor}</>
          </p>
          {!hideBuildingName && u.building?.name ? (
            <p className="mt-0.5 truncate text-xs text-slate-500">{u.building.name}</p>
          ) : null}

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            <span>
              <span className="text-slate-400">Rent</span>{' '}
              <span className="font-medium">{rentLabel(u)}</span>
            </span>
            <span>
              <span className="text-slate-400">CAM</span>{' '}
              <span className="font-medium">{camLabel(u)}</span>
            </span>
            <span>
              <span className="text-slate-400">Power</span>{' '}
              <span className="font-medium">{powerLabel(u)}</span>
            </span>
          </div>

          {amenityLines.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {amenityLines.slice(0, 4).map((line) => (
                <span
                  key={line}
                  className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-100"
                >
                  {line}
                </span>
              ))}
              {amenityLines.length > 4 ? (
                <span className="text-[11px] text-slate-400">+{amenityLines.length - 4} more</span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2 sm:items-end">
          <div className="text-right">
            <p className="text-lg font-bold tabular-nums text-blue-900 sm:text-xl">
              {formatInr(u.estMonthlyBill ?? 0)}
            </p>
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              est. / month
            </p>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              title="Edit office"
              onClick={onEdit}
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="rounded-lg p-2 text-red-500 hover:bg-red-50"
              title="Delete"
              onClick={onDelete}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 px-3 pb-3 sm:px-4 sm:pb-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold text-blue-900 hover:text-blue-700"
        >
          {open ? (
            <>
              Hide details <ChevronUp size={14} />
            </>
          ) : (
            <>
              View full office details <ChevronDown size={14} />
            </>
          )}
        </button>

        {open ? (
          <div className="mt-1 space-y-4 rounded-xl bg-slate-50/80 p-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <DetailItem icon={Building2} label="Type" value={unitTypeLabel(u.unitType)} />
              <DetailItem icon={Gauge} label="Area" value={`${u.areaSft.toLocaleString()} SFT`} />
              <DetailItem
                label="Furnishing"
                value={furnishingLabel(u.furnishing ?? 'UNFURNISHED')}
              />
              <DetailItem label="Monthly rent" value={rentLabel(u)} />
              <DetailItem label="CAM / maintenance" value={camLabel(u)} />
              <DetailItem icon={Zap} label="Power billing" value={powerLabel(u)} />
              {u.meterNo ? <DetailItem label="Meter no." value={u.meterNo} /> : null}
              {u.meterOpeningReading != null ? (
                <DetailItem label="Meter opening" value={String(u.meterOpeningReading)} />
              ) : null}
              {u.meterLastClosingReading != null ? (
                <DetailItem label="Last closing" value={String(u.meterLastClosingReading)} />
              ) : null}
              {(u.billingGstin || u.gstPercentOverride != null) && (
                <DetailItem
                  label="GST on invoices"
                  value={`${u.billingGstin || 'Property default'}${u.gstPercentOverride != null ? ` · ${u.gstPercentOverride}%` : ''}`}
                />
              )}
              {u.rentGstTreatment ? (
                <DetailItem label="Rent GST" value={u.rentGstTreatment.replace('_', ' ')} />
              ) : null}
              {u.maintenanceGstTreatment ? (
                <DetailItem label="CAM GST" value={u.maintenanceGstTreatment.replace('_', ' ')} />
              ) : null}
            </div>

            {u.notes?.trim() ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</p>
                <p className="mt-1 text-slate-700">{u.notes}</p>
              </div>
            ) : null}

            {amenityLines.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Inclusions & amenities
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {amenityLines.map((line) => (
                    <span
                      key={line}
                      className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-emerald-900 ring-1 ring-emerald-100"
                    >
                      {line}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {images.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Photos ({images.length})
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {images.map((src, i) => (
                    <button
                      key={src}
                      type="button"
                      className="relative aspect-[4/3] overflow-hidden rounded-lg ring-1 ring-slate-200 hover:ring-blue-400"
                      onClick={() => {
                        setLightboxIdx(i);
                        setLightboxOpen(true);
                      }}
                    >
                      <SafeImage
                        src={workspaceMediaUrl(src)}
                        alt=""
                        fill
                        className="object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              <WorkspaceBtn size="sm" variant="secondary" onClick={onEdit}>
                <Pencil size={14} /> Edit office
              </WorkspaceBtn>
            </div>
          </div>
        ) : null}
      </div>

      <ImageLightbox
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        images={lightboxImages}
        initialIndex={lightboxIdx}
      />
    </article>
  );
}

function GridUnitCard({
  unit: u,
  hideBuildingName,
  open,
  setOpen,
  images,
  lightboxImages,
  lightboxIdx,
  setLightboxIdx,
  lightboxOpen,
  setLightboxOpen,
  amenityLines,
  onEdit,
  onDelete,
}: {
  unit: WorkspaceUnitRow;
  hideBuildingName?: boolean;
  open: boolean;
  setOpen: (v: boolean | ((prev: boolean) => boolean)) => void;
  images: string[];
  lightboxImages: Array<{ src: string; alt: string }>;
  lightboxIdx: number;
  setLightboxIdx: (i: number) => void;
  lightboxOpen: boolean;
  setLightboxOpen: (v: boolean) => void;
  amenityLines: string[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article
      className={cn(
        'w-full min-w-0 overflow-hidden rounded-xl border border-slate-200/90 bg-white transition',
        open ? 'shadow-md ring-1 ring-blue-900/10' : 'shadow-sm hover:border-slate-300',
      )}
    >
      <button
        type="button"
        className="relative block w-full aspect-[16/10] bg-slate-100"
        onClick={() => {
          if (images.length) {
            setLightboxIdx(0);
            setLightboxOpen(true);
          }
        }}
        aria-label={images.length ? 'View photos' : 'No photos'}
      >
        {images[0] ? (
          <SafeImage
            src={workspaceMediaUrl(images[0])}
            alt={u.unitNo}
            fill
            className="object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-slate-400">
            <ImageIcon size={32} />
          </span>
        )}
        {images.length > 1 ? (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-0.5 text-xs font-medium text-white">
            +{images.length - 1} photos
          </span>
        ) : null}
      </button>

      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900">{u.unitNo}</h3>
              <WorkspaceUnitTypeBadge type={u.unitType} />
              <WorkspaceStatusBadge status={u.status} />
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {u.areaSft.toLocaleString()} SFT
              {u.furnishing && u.furnishing !== 'UNFURNISHED'
                ? ` · ${furnishingLabel(u.furnishing)}`
                : ''}
              {u.seatCount ? ` · ${u.seatCount} seats` : ''}
            </p>
            {!hideBuildingName && u.building?.name ? (
              <p className="mt-0.5 truncate text-xs text-slate-500">{u.building.name}</p>
            ) : null}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-lg font-bold tabular-nums text-blue-900">
              {formatInr(u.estMonthlyBill ?? 0)}
            </p>
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              est. / month
            </p>
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg bg-slate-50 px-2 py-1.5 ring-1 ring-slate-100">
            <dt className="text-slate-400">Rent</dt>
            <dd className="mt-0.5 font-semibold text-slate-800">{rentLabel(u)}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5 ring-1 ring-slate-100">
            <dt className="text-slate-400">CAM</dt>
            <dd className="mt-0.5 font-semibold text-slate-800">{camLabel(u)}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5 ring-1 ring-slate-100">
            <dt className="text-slate-400">Power</dt>
            <dd className="mt-0.5 font-semibold text-slate-800">{powerLabel(u)}</dd>
          </div>
        </dl>

        {amenityLines.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {amenityLines.slice(0, 3).map((line) => (
              <span
                key={line}
                className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-100"
              >
                {line}
              </span>
            ))}
            {amenityLines.length > 3 ? (
              <span className="text-[11px] text-slate-400">+{amenityLines.length - 3}</span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-xs font-semibold text-blue-900 hover:text-blue-700"
          >
            {open ? 'Hide details' : 'View details'}
          </button>
          <div className="flex gap-1">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              title="Edit"
              onClick={onEdit}
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="rounded-lg p-2 text-red-500 hover:bg-red-50"
              title="Delete"
              onClick={onDelete}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {open ? (
          <div className="mt-3 rounded-xl bg-slate-50/80 p-3 text-sm">
            <UnitExpandedDetails unit={u} amenityLines={amenityLines} images={images} onEdit={onEdit} />
          </div>
        ) : null}
      </div>

      <ImageLightbox
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        images={lightboxImages}
        initialIndex={lightboxIdx}
      />
    </article>
  );
}

function UnitExpandedDetails({
  unit: u,
  amenityLines,
  images,
  onEdit,
}: {
  unit: WorkspaceUnitRow;
  amenityLines: string[];
  images: string[];
  onEdit: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <DetailItem icon={Building2} label="Type" value={unitTypeLabel(u.unitType)} />
        <DetailItem icon={Gauge} label="Area" value={`${u.areaSft.toLocaleString()} SFT`} />
        <DetailItem label="Furnishing" value={furnishingLabel(u.furnishing ?? 'UNFURNISHED')} />
        <DetailItem label="Floor" value={String(u.floor)} />
        {u.meterNo ? <DetailItem label="Meter no." value={u.meterNo} /> : null}
        {(u.billingGstin || u.gstPercentOverride != null) && (
          <DetailItem
            label="GST"
            value={`${u.billingGstin || 'Default'}${u.gstPercentOverride != null ? ` · ${u.gstPercentOverride}%` : ''}`}
          />
        )}
      </div>
      {u.notes?.trim() ? (
        <p className="text-slate-700">
          <span className="font-semibold text-slate-500">Notes: </span>
          {u.notes}
        </p>
      ) : null}
      {amenityLines.length > 3 ? (
        <div className="flex flex-wrap gap-1">
          {amenityLines.map((line) => (
            <span
              key={line}
              className="rounded-lg bg-white px-2 py-0.5 text-xs font-medium text-emerald-900 ring-1 ring-emerald-100"
            >
              {line}
            </span>
          ))}
        </div>
      ) : null}
      <WorkspaceBtn size="sm" variant="secondary" onClick={onEdit}>
        <Pencil size={14} /> Edit office
      </WorkspaceBtn>
    </div>
  );
}

function DetailItem({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-100">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {Icon ? <Icon size={12} className="text-slate-400" /> : null}
        {label}
      </p>
      <p className="mt-0.5 font-semibold text-slate-800">{value}</p>
    </div>
  );
}
