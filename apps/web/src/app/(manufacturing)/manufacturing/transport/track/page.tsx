'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { MapPin, Navigation, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgCard, MfgLoadingPanel, MfgPageHeader, MfgStatusChip } from '@/components/manufacturing/manufacturing-ui';

type TrackSession = {
  transferNo: string;
  status: string;
  vehicleNo?: string | null;
  driverName?: string | null;
  fromWarehouse?: string | null;
  toWarehouse?: string | null;
  dispatchedAt?: string | null;
  lastLocationAt?: string | null;
};

export default function DriverTrackPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [session, setSession] = useState<TrackSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [tracking, setTracking] = useState(false);
  const [lastPing, setLastPing] = useState<string | null>(null);
  const watchRef = useRef<number | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    manufacturingApi
      .getDriverTrackSession(token)
      .then((data) => setSession((data.transfer ?? null) as TrackSession | null))
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Invalid track link'))
      .finally(() => setLoading(false));
  }, [token]);

  const pingOnce = async (pos: GeolocationPosition) => {
    try {
      await manufacturingApi.pingDriverLocation({
        token,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyM: pos.coords.accuracy,
      });
      setLastPing(new Date().toLocaleTimeString('en-IN'));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to send location');
    }
  };

  const startTracking = () => {
    if (!navigator.geolocation) {
      toast.error('Location not supported on this device');
      return;
    }
    setTracking(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pingOnce(pos);
        watchRef.current = navigator.geolocation.watchPosition(
          (p) => pingOnce(p),
          () => toast.error('Location permission denied'),
          { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
        );
        toast.success('Live tracking started');
      },
      () => toast.error('Allow location permission to share live position'),
      { enableHighAccuracy: true },
    );
  };

  const stopTracking = () => {
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    setTracking(false);
  };

  useEffect(() => () => stopTracking(), []);

  if (!token) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <MfgPageHeader title="Driver tracking" subtitle="Missing track link token" />
      </div>
    );
  }

  if (loading) return <MfgLoadingPanel label="Loading transfer…" />;

  if (!session) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <MfgPageHeader title="Driver tracking" subtitle="Link expired or transfer not in transit" />
      </div>
    );
  }

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4 pb-10">
      <MfgPageHeader
        eyebrow="Transport"
        title={session.transferNo}
        subtitle={`${session.fromWarehouse ?? '—'} → ${session.toWarehouse ?? '—'}`}
      />

      <MfgCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <MfgStatusChip status={session.status} />
          {session.vehicleNo ? (
            <span className="text-sm font-mono text-stone-600 flex items-center gap-1">
              <Truck size={14} /> {session.vehicleNo}
            </span>
          ) : null}
        </div>
        {session.driverName ? <p className="text-sm text-stone-600">Driver: {session.driverName}</p> : null}
        {session.dispatchedAt ? (
          <p className="text-xs text-stone-500">Dispatched: {new Date(session.dispatchedAt).toLocaleString('en-IN')}</p>
        ) : null}
        {session.lastLocationAt ? (
          <p className="text-xs text-emerald-700 flex items-center gap-1">
            <MapPin size={12} /> Last update: {new Date(session.lastLocationAt).toLocaleString('en-IN')}
          </p>
        ) : null}
      </MfgCard>

      <MfgCard className="p-4 space-y-3 bg-emerald-50/50 border-emerald-100">
        <p className="text-sm text-stone-700">
          Share your live location while driving. Open this page on mobile, allow location permission, and keep the tab open.
        </p>
        {lastPing ? <p className="text-xs text-stone-500">Last ping sent at {lastPing}</p> : null}
        {tracking ? (
          <MfgBtn variant="secondary" className="w-full" onClick={stopTracking}>
            Stop tracking
          </MfgBtn>
        ) : (
          <MfgBtn className="w-full" onClick={startTracking}>
            <Navigation size={16} className="mr-1.5" />
            Start live tracking
          </MfgBtn>
        )}
      </MfgCard>
    </div>
  );
}
