'use client';

import { useMemo, useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import {
  SalonCard,
  SalonFieldLabel,
  SalonTouchButton,
  SalonTouchSelect,
} from '@/components/salon/salon-ui';
import { AddRoomInline } from '@/components/salon/billing-client-bar';

type VisitService = {
  id: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  durationMins: number | null;
  service: { id: string; name: string; durationMins: number; price: number };
  staff: { id: string; name: string } | null;
};

type ActiveVisit = {
  id: string;
  status: string;
  openedAt: string;
  closedAt: string | null;
  client: { id: string; name: string; mobile: string };
  room: { id: string; name: string; code: string; status: string };
  services: VisitService[];
};

export type { ActiveVisit };

type RoomRow = {
  id: string;
  name: string;
  code: string;
  status: string;
  activeVisit: ActiveVisit | null;
};

function elapsedLabel(from: string) {
  const ms = Date.now() - new Date(from).getTime();
  const mins = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function statusColor(status: string) {
  if (status === 'AVAILABLE') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (status === 'OCCUPIED') return 'bg-amber-100 text-amber-900 border-amber-200';
  if (status === 'CLEANING') return 'bg-sky-100 text-sky-900 border-sky-200';
  return 'bg-gray-100 text-gray-700 border-gray-200';
}

function serviceStatusLabel(s: string) {
  if (s === 'IN_PROGRESS') return 'In service';
  if (s === 'DONE') return 'Done';
  return 'Pending';
}

function ServiceChipGrid({
  services,
  selected,
  onToggle,
}: {
  services: Array<{ id: string; name: string }>;
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {services.map((s) => {
        const on = selected.includes(s.id);
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onToggle(s.id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              on
                ? 'border-[#1F4D3A] bg-[#1F4D3A] text-[#F7F3EC]'
                : 'border-[#1F4D3A]/20 bg-white text-[#1A2420] hover:border-[#1F4D3A]/40'
            }`}
          >
            {s.name}
          </button>
        );
      })}
    </div>
  );
}

type Props = {
  clientId: string;
  clientName?: string;
  onClientChange: (id: string) => void;
  services: Array<{ id: string; name: string }>;
  staff: Array<{ id: string; name: string }>;
  activeVisitId: string | null;
  onVisitChange: (visit: ActiveVisit | null) => void;
  onSyncCartFromVisit?: (visit: ActiveVisit) => void;
  onNavigateToBill?: (visit: ActiveVisit) => void;
  variant?: 'desk' | 'billing';
  collapsible?: boolean;
};

export function BillingVisitPanel({
  clientId,
  clientName,
  onClientChange,
  services,
  staff,
  activeVisitId,
  onVisitChange,
  onSyncCartFromVisit,
  onNavigateToBill,
  variant = 'billing',
  collapsible,
}: Props) {
  const isDesk = variant === 'desk';
  const useBillNavigation = Boolean(onNavigateToBill);

  function handleBill(visit: ActiveVisit) {
    onVisitChange(visit);
    onClientChange(visit.client.id);
    if (onNavigateToBill) {
      onNavigateToBill(visit);
      return;
    }
    onSyncCartFromVisit?.(visit);
  }
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(Boolean(activeVisitId));

  useEffect(() => {
    if (activeVisitId) setExpanded(true);
  }, [activeVisitId]);

  const { data, refetch } = useQuery({
    queryKey: ['salon-rooms'],
    queryFn: salonApi.rooms,
    refetchInterval: 15000,
  });

  const rooms = (data?.rooms ?? []) as RoomRow[];
  const [roomId, setRoomId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [preStartServiceIds, setPreStartServiceIds] = useState<string[]>([]);

  const toggleService = (id: string, preStart = false) => {
    const setter = preStart ? setPreStartServiceIds : setSelectedServiceIds;
    setter((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectedVisit = useMemo(() => {
    if (!activeVisitId) return null;
    for (const r of rooms) {
      if (r.activeVisit?.id === activeVisitId) return r.activeVisit;
    }
    return null;
  }, [rooms, activeVisitId]);

  const start = useMutation({
    mutationFn: async () => {
      if (!clientId || !roomId) throw new Error('Select client and room');
      const res = await salonApi.startVisit({ clientId, roomId });
      const visitId = (res.visit as ActiveVisit).id;
      if (preStartServiceIds.length) {
        await salonApi.bulkAddVisitServices(
          visitId,
          preStartServiceIds.map((serviceId) => ({
            serviceId,
            staffId: staffId || undefined,
          })),
        );
      }
      return res;
    },
    onSuccess: (res) => {
      toast.success(
        preStartServiceIds.length
          ? `Visit started with ${preStartServiceIds.length} service(s)`
          : 'Visit started — room opened',
      );
      const v = res.visit as ActiveVisit;
      onVisitChange(v);
      onClientChange(v.client.id);
      setPreStartServiceIds([]);
      qc.invalidateQueries({ queryKey: ['salon-rooms'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not start visit'),
  });

  const bulkAddServices = useMutation({
    mutationFn: () => {
      if (!activeVisitId || selectedServiceIds.length === 0) {
        throw new Error('Select at least one service');
      }
      return salonApi.bulkAddVisitServices(
        activeVisitId,
        selectedServiceIds.map((serviceId) => ({
          serviceId,
          staffId: staffId || undefined,
        })),
      );
    },
    onSuccess: (res) => {
      const count = (res as { services?: unknown[] }).services?.length ?? selectedServiceIds.length;
      toast.success(`${count} service(s) added to visit`);
      setSelectedServiceIds([]);
      qc.invalidateQueries({ queryKey: ['salon-rooms'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const startSvc = useMutation({
    mutationFn: ({ visitId, lineId }: { visitId: string; lineId: string }) =>
      salonApi.startVisitService(visitId, lineId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salon-rooms'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const endSvc = useMutation({
    mutationFn: ({ visitId, lineId }: { visitId: string; lineId: string }) =>
      salonApi.endVisitService(visitId, lineId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salon-rooms'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const closeVisit = useMutation({
    mutationFn: (visitId: string) => salonApi.closeVisit(visitId),
    onSuccess: () => {
      toast.success('Visit closed — room needs cleaning');
      onVisitChange(null);
      qc.invalidateQueries({ queryKey: ['salon-rooms'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const markAvailable = useMutation({
    mutationFn: (id: string) => salonApi.markRoomAvailable(id),
    onSuccess: () => {
      toast.success('Room ready');
      refetch();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const availableRooms = rooms.filter((r) => r.status === 'AVAILABLE');
  const occupiedCount = rooms.filter((r) => r.status === 'OCCUPIED').length;

  if (!isDesk && collapsible && !expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#1F4D3A]/10 bg-white/80 px-3 py-2 text-left text-sm shadow-sm touch-manipulation"
      >
        <span className="text-[#1A2420]">
          <span className="text-2xs font-semibold uppercase tracking-wide text-[#5C6B63]">
            Step 2 · Room
          </span>
          <span className="ml-2">
            {occupiedCount > 0 ? `${occupiedCount} in use` : 'Open room & timers'}
            {clientName ? ` · ${clientName}` : ''}
          </span>
        </span>
        <ChevronDown size={16} className="shrink-0 text-[#5C6B63]" />
      </button>
    );
  }

  return (
    <SalonCard className={isDesk ? 'space-y-4' : collapsible ? 'space-y-3 !p-3' : 'space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-2xs font-semibold uppercase tracking-wide text-[#5C6B63]">
            {isDesk ? 'Rooms · live status' : 'Step 2 · Room & service time'}
          </p>
          <p className="text-xs text-[#1A2420] md:text-sm">
            {isDesk
              ? 'Assign customer → open room → track services → final bill on checkout'
              : `${clientName ? `${clientName} · ` : ''}Open room → add service → start/end timer`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AddRoomInline />
          <button
            type="button"
            onClick={() => refetch()}
            className="text-xs text-[#1F4D3A] underline"
          >
            Refresh
          </button>
          {!isDesk && collapsible && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="flex items-center gap-0.5 text-xs text-[#5C6B63]"
              aria-label="Collapse room panel"
            >
              <ChevronUp size={14} />
              Hide
            </button>
          )}
        </div>
      </div>

      {!clientId ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {isDesk
            ? 'Search and select a customer above, then open a room for their visit.'
            : 'Select or add a client above first, then start a room visit.'}
        </p>
      ) : (
        <>
      <div className={isDesk ? undefined : 'billing-pos-scroll max-h-[9rem] md:max-h-[7.5rem]'}>
      <div className={`grid gap-2 ${isDesk ? 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
        {rooms.map((room) => {
          const v = room.activeVisit;
          const isActive = v?.id === activeVisitId;
          return (
            <div
              key={room.id}
              className={`rounded-2xl border p-3 transition ${
                isActive ? 'border-[#1F4D3A] ring-2 ring-[#1F4D3A]/20' : 'border-[#1F4D3A]/10'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#1F4D3A]">{room.name}</p>
                  <p className="text-xs text-[#5C6B63]">{room.code}</p>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-2xs font-semibold uppercase ${statusColor(room.status)}`}
                >
                  {room.status === 'AVAILABLE'
                    ? 'Open'
                    : room.status === 'OCCUPIED'
                      ? 'In use'
                      : 'Cleaning'}
                </span>
              </div>
              {v ? (
                <div className="mt-2 space-y-1 text-xs text-[#1A2420]">
                  <p className="font-medium">{v.client.name}</p>
                  <p className="text-[#5C6B63]">
                    {v.status.replace('_', ' ')} · {elapsedLabel(v.openedAt)}
                  </p>
                  {v.services.map((s) => (
                    <p key={s.id} className="truncate text-[#5C6B63]">
                      {s.service.name} — {serviceStatusLabel(s.status)}
                      {s.durationMins ? ` (${s.durationMins}m)` : ''}
                    </p>
                  ))}
                  <div className="flex flex-wrap gap-1 pt-1">
                    <button
                      type="button"
                      className={`rounded-lg px-2 py-1 text-2xs font-semibold touch-manipulation ${
                        useBillNavigation
                          ? 'bg-[#C4A484] text-[#1A2420] hover:brightness-105'
                          : 'bg-[#1F4D3A]/10 text-[#1F4D3A]'
                      }`}
                      onClick={() => handleBill(v)}
                    >
                      {useBillNavigation ? 'Final bill →' : 'Bill'}
                    </button>
                    {room.status === 'CLEANING' && (
                      <button
                        type="button"
                        className="rounded-lg bg-emerald-100 px-2 py-1 text-2xs font-medium text-emerald-800"
                        onClick={() => markAvailable.mutate(room.id)}
                      >
                        Room ready
                      </button>
                    )}
                  </div>
                </div>
              ) : room.status === 'CLEANING' ? (
                <button
                  type="button"
                  className="mt-2 w-full rounded-xl bg-emerald-50 py-2 text-xs font-medium text-emerald-800"
                  onClick={() => markAvailable.mutate(room.id)}
                >
                  Mark available
                </button>
              ) : (
                <p className="mt-2 text-xs text-[#5C6B63]">Ready for client</p>
              )}
            </div>
          );
        })}
      </div>
      </div>

      {!activeVisitId ? (
        <div className="space-y-3 border-t border-[#1F4D3A]/10 pt-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <SalonFieldLabel>Available room</SalonFieldLabel>
              <SalonTouchSelect value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">Select room</option>
                {availableRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </SalonTouchSelect>
            </div>
            <div>
              <SalonFieldLabel>Default therapist (optional)</SalonFieldLabel>
              <SalonTouchSelect value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Any / assign later</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </SalonTouchSelect>
            </div>
          </div>
          <div>
            <SalonFieldLabel>Add services when opening room (multi-select)</SalonFieldLabel>
            <p className="mb-2 text-xs text-[#5C6B63]">
              Tap services to select — {preStartServiceIds.length} selected
            </p>
            <ServiceChipGrid
              services={services}
              selected={preStartServiceIds}
              onToggle={(id) => toggleService(id, true)}
            />
          </div>
          <SalonTouchButton
            type="button"
            variant="primary"
            className="w-full sm:w-auto"
            disabled={!clientId || !roomId || start.isPending}
            onClick={() => start.mutate()}
          >
            {start.isPending
              ? 'Opening…'
              : preStartServiceIds.length
                ? `Open room · ${preStartServiceIds.length} service(s)`
                : 'Open room · Start visit'}
          </SalonTouchButton>
        </div>
      ) : selectedVisit ? (
        <div className="space-y-3 border-t border-[#1F4D3A]/10 pt-4">
          <p className="text-sm font-medium text-[#1F4D3A]">
            {selectedVisit.client.name} in {selectedVisit.room.name} ·{' '}
            {elapsedLabel(selectedVisit.openedAt)}
          </p>
          <div>
            <SalonFieldLabel>Therapist for new services</SalonFieldLabel>
            <SalonTouchSelect value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Optional</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SalonTouchSelect>
          </div>
          <div>
            <SalonFieldLabel>Add services (multi-select)</SalonFieldLabel>
            <p className="mb-2 text-xs text-[#5C6B63]">
              Tap to select multiple · {selectedServiceIds.length} selected
            </p>
            <ServiceChipGrid
              services={services}
              selected={selectedServiceIds}
              onToggle={(id) => toggleService(id)}
            />
          </div>
          <SalonTouchButton
            type="button"
            variant="primary"
            className="w-full sm:w-auto"
            disabled={selectedServiceIds.length === 0 || bulkAddServices.isPending}
            onClick={() => bulkAddServices.mutate()}
          >
            {bulkAddServices.isPending
              ? 'Adding…'
              : `Add ${selectedServiceIds.length || ''} service(s) to visit`}
          </SalonTouchButton>
            {selectedVisit.services.length > 0 && (
              <ul className="space-y-2">
                {selectedVisit.services.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F3EC] px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium text-[#1A2420]">{s.service.name}</span>
                      <span className="ml-2 text-xs text-[#5C6B63]">
                        {serviceStatusLabel(s.status)}
                        {s.startedAt && !s.endedAt
                          ? ` · ${elapsedLabel(s.startedAt)}`
                          : s.durationMins
                            ? ` · ${s.durationMins} min`
                            : ''}
                      </span>
                    </div>
                    <div className="flex gap-1">
                      {s.status === 'PENDING' && (
                        <button
                          type="button"
                          className="rounded-lg bg-[#1F4D3A] px-2 py-1 text-xs text-white"
                          onClick={() =>
                            startSvc.mutate({ visitId: selectedVisit.id, lineId: s.id })
                          }
                        >
                          Start
                        </button>
                      )}
                      {s.status === 'IN_PROGRESS' && (
                        <button
                          type="button"
                          className="rounded-lg bg-[#C4A484] px-2 py-1 text-xs text-[#1A2420]"
                          onClick={() =>
                            endSvc.mutate({ visitId: selectedVisit.id, lineId: s.id })
                          }
                        >
                          End
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <SalonTouchButton
                type="button"
                variant="accent"
                onClick={() => handleBill(selectedVisit)}
              >
                {useBillNavigation ? 'Final bill → GST checkout' : 'Load services to bill'}
              </SalonTouchButton>
              {!useBillNavigation && (
              <SalonTouchButton
                type="button"
                variant="ghost"
                onClick={() => closeVisit.mutate(selectedVisit.id)}
              >
                Close visit (no bill yet)
              </SalonTouchButton>
              )}
            </div>
          </div>
      ) : (
        <p className="border-t border-[#1F4D3A]/10 pt-4 text-sm text-[#5C6B63]">
          Loading visit details…
        </p>
      )}
        </>
      )}
    </SalonCard>
  );
}
