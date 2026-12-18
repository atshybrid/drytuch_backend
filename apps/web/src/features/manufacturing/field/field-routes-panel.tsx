'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { MfgBtn, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { cn } from '@/lib/utils';

const WEEKDAY_CODES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
const WEEKDAY_LABELS: Record<(typeof WEEKDAY_CODES)[number], string> = {
  MON: 'Mon',
  TUE: 'Tue',
  WED: 'Wed',
  THU: 'Thu',
  FRI: 'Fri',
  SAT: 'Sat',
  SUN: 'Sun',
};

const DEFAULT_SCHEDULE_DAYS: (typeof WEEKDAY_CODES)[number][] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
];

function sortWeekdays(days: string[]): (typeof WEEKDAY_CODES)[number][] {
  const set = new Set(days.map((d) => d.trim().toUpperCase()));
  return WEEKDAY_CODES.filter((c) => set.has(c));
}

/** API: empty / all 7 = every day */
function scheduleDaysForApi(days: string[]): string | undefined {
  const sorted = sortWeekdays(days);
  if (sorted.length === 0 || sorted.length === WEEKDAY_CODES.length) return undefined;
  return sorted.join(',');
}

function formatScheduleHint(days: string | null | undefined): string {
  if (!days?.trim()) return 'Every day';
  const sorted = sortWeekdays(days.split(','));
  if (sorted.length === WEEKDAY_CODES.length) return 'Every day';
  return sorted.map((c) => WEEKDAY_LABELS[c]).join(', ');
}

type WorkSiteOpt = { id: string; name: string; code: string };
type RouteStop = { workSiteId: string; sortOrder: number; workSiteName?: string; workSiteCode?: string };
type RouteRow = {
  id: string;
  code: string;
  name: string;
  isActive?: boolean;
  stopCount?: number;
  stops?: RouteStop[];
  assignments?: Array<{ employeeName?: string; scheduleDays?: string | null }>;
};

type Props = {
  repOptions: Array<{ value: string; label: string; description?: string }>;
};

export function FieldRoutesPanel({ repOptions }: Props) {
  const qc = useQueryClient();
  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [routeSiteIds, setRouteSiteIds] = useState<string[]>([]);
  const [addShopKey, setAddShopKey] = useState(0);
  const [assignRouteId, setAssignRouteId] = useState('');
  const [assignRouteRepId, setAssignRouteRepId] = useState('');
  const [scheduleDays, setScheduleDays] = useState<string[]>([...DEFAULT_SCHEDULE_DAYS]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editStopIds, setEditStopIds] = useState<string[]>([]);
  const [editAddKey, setEditAddKey] = useState(0);

  const routesQ = useQuery({
    queryKey: ['mfg-field-routes'],
    queryFn: () => manufacturingApi.fieldListRoutes(),
  });
  const routes = ((routesQ.data as { routes?: RouteRow[] })?.routes ?? []) as RouteRow[];

  const workSitesQ = useQuery({
    queryKey: ['mfg-hrm-work-sites-field'],
    queryFn: () => manufacturingApi.hrmWorkSites(true),
  });
  const workSites = (workSitesQ.data as { sites?: WorkSiteOpt[] })?.sites ?? [];
  const siteOptions = workSites.map((s) => ({ value: s.id, label: s.name, description: s.code }));

  const routeOptions = routes.map((r) => ({
    value: r.id,
    label: `${r.code} — ${r.name}`,
    description: `${r.stopCount ?? r.stops?.length ?? 0} shops`,
  }));

  const createRouteM = useMutation({
    mutationFn: () =>
      manufacturingApi.fieldCreateRoute({
        code: routeCode.trim(),
        name: routeName.trim(),
        stops: routeSiteIds.map((id, i) => ({ workSiteId: id, sortOrder: i })),
      }),
    onSuccess: (data) => {
      toast.success('Route created');
      const newId = (data as { route?: { id?: string } })?.route?.id;
      if (newId) setAssignRouteId(newId);
      setRouteCode('');
      setRouteName('');
      setRouteSiteIds([]);
      setAddShopKey((k) => k + 1);
      qc.invalidateQueries({ queryKey: ['mfg-field-routes'] });
      qc.invalidateQueries({ queryKey: ['mfg-field-overview'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const assignRouteM = useMutation({
    mutationFn: () =>
      manufacturingApi.fieldAssignRoute(assignRouteId, {
        employeeId: assignRouteRepId,
        scheduleDays: scheduleDaysForApi(scheduleDays),
      }),
    onSuccess: () => {
      toast.success('Route assigned to rep');
      qc.invalidateQueries({ queryKey: ['mfg-field-routes'] });
      qc.invalidateQueries({ queryKey: ['mfg-field-reps'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateRouteM = useMutation({
    mutationFn: (payload: { id: string; name: string; stopIds: string[] }) =>
      manufacturingApi.fieldUpdateRoute(payload.id, {
        name: payload.name.trim(),
        stops: payload.stopIds.map((id, i) => ({ workSiteId: id, sortOrder: i })),
      }),
    onSuccess: () => {
      toast.success('Route updated');
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ['mfg-field-routes'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const moveStop = (ids: string[], index: number, dir: -1 | 1) => {
    const next = [...ids];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    return next;
  };

  const startEdit = (r: RouteRow) => {
    setEditingId(r.id);
    setEditName(r.name);
    const ordered = (r.stops ?? []).sort((a, b) => a.sortOrder - b.sortOrder).map((s) => s.workSiteId);
    setEditStopIds(ordered);
    setEditAddKey((k) => k + 1);
  };

  const siteLabel = useMemo(() => {
    const map = new Map(workSites.map((s) => [s.id, s]));
    return (id: string) => {
      const s = map.get(id);
      return s ? `${s.name} (${s.code})` : id.slice(0, 8);
    };
  }, [workSites]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">Sales routes (beat)</h2>
        <p className="mt-1 text-sm text-stone-500">
          Ordered shop list per rep. Mobile shows sequence and ✓ when punched. Pick weekdays for the beat — none selected = every day.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <MfgField label="Route code">
          <MfgInput value={routeCode} onChange={(e) => setRouteCode(e.target.value)} placeholder="RT-NORTH-1" />
        </MfgField>
        <MfgField label="Route name">
          <MfgInput value={routeName} onChange={(e) => setRouteName(e.target.value)} placeholder="North beat" />
        </MfgField>
      </div>
      <MfgField label="Shops in visit order">
        <StopChips
          ids={routeSiteIds}
          label={siteLabel}
          onRemove={(id) => setRouteSiteIds((p) => p.filter((x) => x !== id))}
          onMove={(index, dir) => {
            const next = moveStop(routeSiteIds, index, dir);
            if (next) setRouteSiteIds(next);
          }}
        />
        <WebSearchSelect
          key={`add-${addShopKey}`}
          options={siteOptions.filter((o) => !routeSiteIds.includes(o.value))}
          value=""
          onChange={(id) => {
            if (id) {
              setRouteSiteIds((p) => [...p, id]);
              setAddShopKey((k) => k + 1);
            }
          }}
          placeholder="Add shop to route…"
        />
      </MfgField>
      <MfgBtn
        disabled={!routeCode.trim() || !routeName.trim() || routeSiteIds.length === 0 || createRouteM.isPending}
        onClick={() => createRouteM.mutate()}
      >
        Create route
      </MfgBtn>

      <div className="border-t pt-4 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <MfgField label="Assign route">
            <WebSearchSelect
              options={routeOptions}
              value={assignRouteId}
              onChange={setAssignRouteId}
              placeholder="Select route"
              emptyLabel={routesQ.isLoading ? 'Loading routes…' : 'No routes — click Create route above first'}
            />
          </MfgField>
          <MfgField label="Field rep">
            <WebSearchSelect
              options={repOptions}
              value={assignRouteRepId}
              onChange={setAssignRouteRepId}
              placeholder="Select employee"
              emptyLabel="No employees — add people in HR first"
            />
          </MfgField>
        </div>
        <MfgField label="Schedule days">
          <WeekdaySchedulePicker value={scheduleDays} onChange={setScheduleDays} />
        </MfgField>
      </div>
      <MfgBtn
        variant="secondary"
        disabled={!assignRouteId || !assignRouteRepId || assignRouteM.isPending}
        onClick={() => assignRouteM.mutate()}
      >
        Assign route to rep
      </MfgBtn>

      {routes.length > 0 ? (
        <ul className="space-y-3 text-sm">
          {routes.map((r) => {
            const isEdit = editingId === r.id;
            const assignHint = (r.assignments ?? [])
              .map(
                (a) =>
                  `${a.employeeName ?? 'Rep'} (${formatScheduleHint(a.scheduleDays ?? null)})`,
              )
              .join(' · ');
            return (
              <li key={r.id} className="rounded-lg border border-stone-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold">{r.code}</span> — {isEdit ? (
                      <MfgInput className="mt-1 inline-block max-w-xs" value={editName} onChange={(e) => setEditName(e.target.value)} />
                    ) : (
                      r.name
                    )}
                    <span className="text-stone-500"> · {r.stopCount ?? r.stops?.length ?? 0} shops</span>
                    {!r.isActive ? <span className="ml-2 text-amber-700">(inactive)</span> : null}
                    {assignHint ? <p className="mt-1 text-stone-500 text-xs">{assignHint}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    {isEdit ? (
                      <>
                        <MfgBtn
                          size="sm"
                          disabled={updateRouteM.isPending || !editName.trim() || editStopIds.length === 0}
                          onClick={() => updateRouteM.mutate({ id: r.id, name: editName, stopIds: editStopIds })}
                        >
                          Save
                        </MfgBtn>
                        <MfgBtn size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                          Cancel
                        </MfgBtn>
                      </>
                    ) : (
                      <MfgBtn size="sm" variant="secondary" onClick={() => startEdit(r)}>
                        Edit stops
                      </MfgBtn>
                    )}
                  </div>
                </div>
                {isEdit ? (
                  <div className="mt-3 border-t pt-3">
                    <StopChips
                      ids={editStopIds}
                      label={siteLabel}
                      onRemove={(id) => setEditStopIds((p) => p.filter((x) => x !== id))}
                      onMove={(index, dir) => {
                        const next = moveStop(editStopIds, index, dir);
                        if (next) setEditStopIds(next);
                      }}
                    />
                    <WebSearchSelect
                      key={`edit-add-${editAddKey}`}
                      options={siteOptions.filter((o) => !editStopIds.includes(o.value))}
                      value=""
                      onChange={(id) => {
                        if (id) {
                          setEditStopIds((p) => [...p, id]);
                          setEditAddKey((k) => k + 1);
                        }
                      }}
                      placeholder="Add shop…"
                    />
                  </div>
                ) : (
                  <ol className="mt-2 list-decimal pl-5 text-stone-600">
                    {(r.stops ?? [])
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((s) => (
                        <li key={`${s.workSiteId}-${s.sortOrder}`}>
                          {s.workSiteName ?? siteLabel(s.workSiteId)}
                        </li>
                      ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-stone-500">No routes yet — create one above.</p>
      )}
    </div>
  );
}

function WeekdaySchedulePicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (days: string[]) => void;
}) {
  const selected = sortWeekdays(value);

  const toggle = (code: (typeof WEEKDAY_CODES)[number]) => {
    if (selected.includes(code)) {
      onChange(selected.filter((d) => d !== code));
    } else {
      onChange(sortWeekdays([...selected, code]));
    }
  };

  const hint =
    selected.length === 0 || selected.length === WEEKDAY_CODES.length
      ? 'Every day on mobile'
      : selected.map((c) => WEEKDAY_LABELS[c]).join(', ');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAY_CODES.map((code) => {
          const on = selected.includes(code);
          return (
            <button
              key={code}
              type="button"
              onClick={() => toggle(code)}
              className={cn(
                'min-w-[2.75rem] rounded-lg border px-2.5 py-2 text-sm font-medium transition-colors',
                on
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                  : 'border-stone-200 bg-white text-stone-700 hover:border-emerald-300 hover:bg-emerald-50',
              )}
              aria-pressed={on}
            >
              {WEEKDAY_LABELS[code]}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="text-xs font-semibold text-emerald-800 underline"
          onClick={() => onChange([...WEEKDAY_CODES])}
        >
          All days
        </button>
        <button
          type="button"
          className="text-xs font-semibold text-emerald-800 underline"
          onClick={() => onChange(['MON', 'TUE', 'WED', 'THU', 'FRI'])}
        >
          Weekdays
        </button>
        <button
          type="button"
          className="text-xs font-semibold text-emerald-800 underline"
          onClick={() => onChange(['SAT', 'SUN'])}
        >
          Weekend
        </button>
        <button
          type="button"
          className="text-xs font-semibold text-stone-600 underline"
          onClick={() => onChange([])}
        >
          Every day (clear)
        </button>
      </div>
      <p className="text-xs text-stone-500">{hint}</p>
    </div>
  );
}

function StopChips({
  ids,
  label,
  onRemove,
  onMove,
}: {
  ids: string[];
  label: (id: string) => string;
  onRemove: (id: string) => void;
  onMove: (index: number, dir: -1 | 1) => void;
}) {
  if (!ids.length) return null;
  return (
    <ul className="mb-2 space-y-1">
      {ids.map((id, i) => (
        <li key={id} className="flex flex-wrap items-center gap-2 rounded-md bg-stone-50 px-2 py-1">
          <span className="font-medium text-stone-800">{i + 1}.</span>
          <span className="flex-1">{label(id)}</span>
          <button type="button" className="text-xs text-stone-600 underline" onClick={() => onMove(i, -1)} disabled={i === 0}>
            ↑
          </button>
          <button
            type="button"
            className="text-xs text-stone-600 underline"
            onClick={() => onMove(i, 1)}
            disabled={i === ids.length - 1}
          >
            ↓
          </button>
          <button type="button" className="text-red-600 text-xs" onClick={() => onRemove(id)}>
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}
