import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { navigateFromFieldTab } from '../../navigation/field-stack-nav';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { loadExpoLocation } from '../../lib/expo-location-lazy';
import { haversineMeters } from '../../lib/geo-distance';
import { todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState, PrimaryButton, Screen } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';
import { FieldRouteMapPreview } from '../../components/manufacturing/field-route-map-preview';

type WorkSite = {
  id: string;
  name: string;
  code: string;
  siteType: string;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusM: number | null;
  address?: string | null;
};

type PunchRow = { punchType: string; punchedAt: string; workSite?: { name?: string } };

export function BranchFieldVisitsScreen() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const canGoBack = navigation.canGoBack();
  const [loading, setLoading] = useState(true);
  const [employee, setEmployee] = useState<{ id: string; fullName: string; employeeCode: string } | null>(null);
  const [sites, setSites] = useState<WorkSite[]>([]);
  const [visits, setVisits] = useState<PunchRow[]>([]);
  const [faceReady, setFaceReady] = useState(false);
  const [facePending, setFacePending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [routeInfo, setRouteInfo] = useState<{
    name: string;
    code: string;
    visited: number;
    total: number;
  } | null>(null);
  const [visitedSiteIds, setVisitedSiteIds] = useState<Set<string>>(new Set());

  const refreshGps = useCallback(async () => {
    const Location = await loadExpoLocation();
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const meRes = await manufacturingApi.hrmMyEmployee();
      const me = unwrapData<{ employee?: Record<string, unknown> }>(meRes.data).employee;
      if (!me) {
        setLoadError('Your login is not linked to an employee. Ask HR on web.');
        setEmployee(null);
        return;
      }
      const emp = {
        id: String(me.id),
        fullName: String(me.fullName ?? 'Employee'),
        employeeCode: String(me.employeeCode ?? ''),
      };
      setEmployee(emp);

      const sitesRes = await manufacturingApi.hrmMyWorkSites();
      const siteData = unwrapData<{ sites?: WorkSite[] }>(sitesRes.data);
      let siteList = siteData.sites ?? [];

      try {
        const routeRes = await manufacturingApi.fieldMyRoute();
        const routeData = unwrapData<{
          route?: { name: string; code: string } | null;
          progress?: { visited: number; total: number };
          stops?: Array<{
            workSiteId: string;
            sortOrder: number;
            name: string;
            code: string;
            siteType?: string;
            latitude: number | null;
            longitude: number | null;
            geofenceRadiusM: number | null;
            address?: string | null;
            visitedAt?: string | null;
          }>;
        }>(routeRes.data);
        if (routeData.route && routeData.stops?.length) {
          setRouteInfo({
            name: routeData.route.name,
            code: routeData.route.code,
            visited: routeData.progress?.visited ?? 0,
            total: routeData.progress?.total ?? routeData.stops.length,
          });
          const visited = new Set<string>();
          const ordered: WorkSite[] = routeData.stops.map((s) => {
            if (s.visitedAt) visited.add(s.workSiteId);
            return {
              id: s.workSiteId,
              name: s.name,
              code: s.code,
              siteType: s.siteType ?? 'STALL',
              latitude: s.latitude,
              longitude: s.longitude,
              geofenceRadiusM: s.geofenceRadiusM,
              address: s.address ?? null,
            };
          });
          setVisitedSiteIds(visited);
          const routeIds = new Set(ordered.map((s) => s.id));
          const extra = siteList.filter((s) => !routeIds.has(s.id));
          siteList = [...ordered, ...extra];
        } else {
          setRouteInfo(null);
          setVisitedSiteIds(new Set());
        }
      } catch {
        setRouteInfo(null);
      }

      setSites(siteList);

      const today = todayIso();
      const punchRes = await manufacturingApi.hrmAttendancePunches(today, today, emp.id);
      const punchData = unwrapData<{ punches?: PunchRow[] }>(punchRes.data);
      setVisits((punchData.punches ?? []).filter((p) => p.punchType === 'VISIT'));

      try {
        const faceRes = await manufacturingApi.hrmFaceEnrollment(emp.id);
        const face = unwrapData<{ punchReady?: boolean; enrollment?: { status?: string } | null }>(faceRes.data);
        setFaceReady(Boolean(face.punchReady));
        setFacePending(face.enrollment?.status === 'PENDING');
      } catch {
        setFaceReady(false);
        setFacePending(false);
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load shops');
    } finally {
      setLoading(false);
    }
    try {
      await refreshGps();
    } catch {
      /* GPS optional until punch */
    }
  }, [refreshGps]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const startVisit = (site: WorkSite) => {
    if (!employee) return;
    if (facePending) {
      Alert.alert('Face pending', 'Manager must approve your face photo before shop visit punch.');
      return;
    }
    if (!faceReady) {
      navigateFromFieldTab(navigation, 'BranchEmployeeFace', {
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeCode: employee.employeeCode,
        selfEnroll: true,
        autoStart: true,
      });
      return;
    }
    if (site.latitude == null || site.longitude == null) {
      Alert.alert('Shop GPS missing', 'Ask HR to pin this shop location on web (HR settings → Field shops).');
      return;
    }
    const radius = site.geofenceRadiusM ?? 120;
    if (coords) {
      const dist = haversineMeters(coords.lat, coords.lng, site.latitude, site.longitude);
      if (dist > radius) {
        Alert.alert(
          'Not at shop yet',
          `You are about ${Math.round(dist)}m away. Move within ${radius}m of ${site.name}, then try again.`,
        );
        return;
      }
    }
    navigateFromFieldTab(navigation, 'BranchFacePunch', {
      employeeId: employee.id,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      punchType: 'VISIT',
      workSiteId: site.id,
      workSiteName: site.name,
      workSiteLat: site.latitude,
      workSiteLng: site.longitude,
      workSiteRadiusM: radius,
    });
  };

  if (loading) return <LoadingState message="Loading shops…" />;
  if (!employee) {
    return (
      <Screen scroll style={tradeDeskScreenStyle()}>
        <HrmScreenHeader
          title="Shop visits"
          subtitle="Field & marketing"
          onBack={canGoBack ? () => navigation.goBack() : undefined}
        />
        <EmptyState message={loadError ?? 'No employee profile'} />
      </Screen>
    );
  }

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title={routeInfo ? `Route · ${routeInfo.code}` : 'Shop visits'}
        subtitle={
          routeInfo
            ? `${routeInfo.name} · ${routeInfo.visited}/${routeInfo.total} done today`
            : 'Face + GPS at assigned shops'
        }
        onBack={canGoBack ? () => navigation.goBack() : undefined}
      />

      {loadError ? (
        <Text style={{ color: TRADE_DESK.alert, marginBottom: spacing.md, fontSize: 13 }}>{loadError}</Text>
      ) : null}

      {routeInfo && sites.length > 0 ? (
        <View style={[cardStyle, { marginBottom: spacing.sm }]}>
          <Text style={{ fontWeight: '800', color: TRADE_DESK.text, marginBottom: spacing.sm }}>Route map</Text>
          <FieldRouteMapPreview
            stops={sites.slice(0, routeInfo.total).map((s) => ({
              workSiteId: s.id,
              name: s.name,
              latitude: s.latitude,
              longitude: s.longitude,
              visitedAt: visitedSiteIds.has(s.id) ? '1' : null,
            }))}
            userLat={coords?.lat}
            userLng={coords?.lng}
          />
        </View>
      ) : null}

      <View style={cardStyle}>
        <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{employee.fullName}</Text>
        <Text style={{ color: TRADE_DESK.muted, fontSize: 12 }}>{employee.employeeCode}</Text>
        {!faceReady ? (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.alert }}>
            Enroll face once — manager approves, then you can punch at shops.
          </Text>
        ) : (
          <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.forest }}>Face ready · tap a shop to visit punch</Text>
        )}
        <Text style={{ marginTop: 8, fontSize: 12, color: TRADE_DESK.muted }}>
          Today’s visits: {visits.length}
        </Text>
      </View>

      {sites.length === 0 ? (
        <EmptyState
          message="No shops assigned yet. HR adds shops under Manufacturing → HR settings → Field shops, then assigns you."
        />
      ) : (
        sites.map((site, index) => {
          const radius = site.geofenceRadiusM ?? 120;
          const done = visitedSiteIds.has(site.id);
          let distLabel = '';
          if (coords && site.latitude != null && site.longitude != null) {
            const d = haversineMeters(coords.lat, coords.lng, site.latitude, site.longitude);
            distLabel = d <= radius ? `Inside area · ${Math.round(d)}m` : `~${Math.round(d)}m away · need ≤${radius}m`;
          }
          return (
            <Pressable
              key={site.id}
              onPress={() => startVisit(site)}
              style={[cardStyle, { marginTop: spacing.sm }]}
            >
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>
                {routeInfo && index < routeInfo.total ? `${index + 1}. ` : ''}
                {site.name}
                {done ? ' ✓' : ''}
              </Text>
              <Text style={{ color: TRADE_DESK.muted, fontSize: 12 }}>
                {site.code} · {site.siteType.replace(/_/g, ' ')}
              </Text>
              {site.address ? (
                <Text style={{ color: TRADE_DESK.muted, fontSize: 12, marginTop: 4 }}>{site.address}</Text>
              ) : null}
              {distLabel ? (
                <Text
                  style={{
                    marginTop: 6,
                    fontSize: 12,
                    color: distLabel.startsWith('Inside') ? TRADE_DESK.forest : '#B45309',
                  }}
                >
                  {distLabel}
                </Text>
              ) : null}
              <Text style={{ marginTop: 8, fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest }}>
                Visit punch →
              </Text>
            </Pressable>
          );
        })
      )}

      <PrimaryButton
        label="Refresh GPS"
        onPress={() => void refreshGps()}
        style={{ marginTop: spacing.lg }}
      />
    </Screen>
  );
}

const cardStyle = {
  backgroundColor: TRADE_DESK.card,
  borderRadius: 14,
  padding: spacing.lg,
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
};
