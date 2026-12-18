import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefetchAttendanceGps, resolveAttendanceGps } from '../../lib/attendance-gps';
import { useNavigation, useRoute, type NavigationProp, type RouteProp } from '@react-navigation/native';
import type { ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { manufacturingApi } from '../../lib/api';
import { useBranchOptional } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import { haversineMeters } from '../../lib/geo-distance';
import { LoadingState } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';
import {
  speakHrmCheckoutConfirm,
  speakHrmFacePunchFailure,
  speakHrmPunchStart,
  speakHrmPunchSuccess,
  speakHrmSentToHr,
} from '../../lib/hrm-face-speak';
import {
  formatWorkEndLabel,
  isBeforeBranchShiftEnd,
} from '../../lib/branch-attendance-shift-checkout';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { billerCheckoutBlockedMessage } from '../../lib/biller-counter-attendance-order';
import { navigateAfterHrmFaceFlow } from '../../lib/hrm-face-nav';
import * as Speech from 'expo-speech';
import FaceAttendance from '../../features/face/FaceAttendance';
import type { FaceKind, FaceResult } from '../../features/face/types';
import {
  buildLocationLabel,
  faceKindFromPunch,
  submitFacePunchHrVerify,
  verifyFacePunchPhoto,
} from '../../features/face/face-punch-flow';

export function BranchFacePunchScreen() {
  const insets = useSafeAreaInsets();
  const branch = useBranchOptional()?.branch ?? null;
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchFacePunch'>>();
  const {
    employeeId,
    employeeName,
    employeeCode,
    punchType,
    afterSuccess,
    workSiteId,
    workSiteName,
    workSiteLat,
    workSiteLng,
    workSiteRadiusM,
  } = route.params;
  const isVisit = punchType === 'VISIT' && Boolean(workSiteId);
  const isCheckout = punchType === 'CHECK_OUT' && !isVisit;
  const faceKind = faceKindFromPunch(punchType);
  const { reload: reloadCounter } = useBillerCounterGate(isVisit ? null : branch?.id);
  const [checkoutConfirmed, setCheckoutConfirmed] = useState(!isCheckout);
  const [geoStatus, setGeoStatus] = useState<'loading' | 'ok' | 'fail'>('loading');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; accuracy?: number } | null>(null);
  const [geoRules, setGeoRules] = useState<{
    enabled: boolean;
    radiusM: number;
    lat: number | null;
    lng: number | null;
    label: string;
    branchWorkEnd?: string;
    quickPunch?: boolean;
  } | null>(null);
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const spoke = React.useRef(false);
  const spokeCheckoutGate = React.useRef(false);

  const refreshLocation = useCallback(async () => {
    setGeoStatus('loading');
    setGeoMessage('Locating…');
    const pos = await resolveAttendanceGps();
    if (!pos) {
      setGeoStatus('fail');
      setGeoMessage('Turn on location');
      return;
    }
    setCoords({
      latitude: pos.latitude,
      longitude: pos.longitude,
      accuracy: pos.accuracy,
    });
    setGeoStatus('ok');
    const acc =
      pos.accuracy != null
        ? `GPS ±${Math.round(pos.accuracy)}m`
        : pos.source === 'last_known'
          ? 'GPS (cached)'
          : 'GPS OK';
    setGeoMessage(acc);
  }, []);

  React.useEffect(() => {
    prefetchAttendanceGps();
    void refreshLocation();
  }, [refreshLocation]);

  React.useEffect(() => {
    if (isVisit && workSiteLat != null && workSiteLng != null) {
      setGeoRules({
        enabled: true,
        radiusM: workSiteRadiusM ?? 120,
        lat: workSiteLat,
        lng: workSiteLng,
        label: workSiteName ?? 'Shop',
      });
      return;
    }
    if (!branch) return;
    void (async () => {
      try {
        const geoApi = manufacturingApi as typeof manufacturingApi & {
          branchAttendanceGeo?: (id: string) => ReturnType<typeof manufacturingApi.branchAttendanceDesk>;
        };
        const res = geoApi.branchAttendanceGeo
          ? await geoApi.branchAttendanceGeo(branch.id)
          : await manufacturingApi.branchAttendanceDesk(branch.id, new Date().toISOString().slice(0, 10));
        const g = unwrapData<{ geo?: Record<string, unknown> }>(res.data).geo;
        if (!g) return;
        setGeoRules({
          enabled: g.enabled === true,
          radiusM: Number(g.radiusM ?? 100),
          lat: g.latitude != null ? Number(g.latitude) : null,
          lng: g.longitude != null ? Number(g.longitude) : null,
          label: 'Branch',
          branchWorkEnd: g.branchWorkEnd != null ? String(g.branchWorkEnd) : '21:30',
          quickPunch: g.quickPunch === true,
        });
      } catch {
        setGeoRules(null);
      }
    })();
  }, [branch?.id, isVisit, workSiteLat, workSiteLng, workSiteName, workSiteRadiusM]);

  React.useEffect(() => {
    if (!coords || !geoRules?.enabled || geoRules.lat == null || geoRules.lng == null) {
      setDistanceM(null);
      return;
    }
    setDistanceM(haversineMeters(coords.latitude, coords.longitude, geoRules.lat, geoRules.lng));
  }, [coords, geoRules]);

  const quickPunch = geoRules?.quickPunch === true;

  React.useEffect(() => {
    if (geoStatus !== 'ok' || spokeCheckoutGate.current) return;
    if (quickPunch) return;
    if (isCheckout && !checkoutConfirmed) {
      spokeCheckoutGate.current = true;
      const workEnd = geoRules?.branchWorkEnd ?? '21:30';
      const beforeEnd = isBeforeBranchShiftEnd(workEnd);
      void speakHrmCheckoutConfirm(beforeEnd, formatWorkEndLabel(workEnd));
      return;
    }
    if (!spoke.current && checkoutConfirmed) {
      spoke.current = true;
      void speakHrmPunchStart(punchType === 'CHECK_IN');
    }
  }, [geoStatus, punchType, isCheckout, checkoutConfirmed, geoRules?.branchWorkEnd, quickPunch]);

  const confirmCheckout = () => {
    setCheckoutConfirmed(true);
    if (quickPunch) return;
    if (!spoke.current) {
      spoke.current = true;
      void speakHrmPunchStart(false);
    }
  };

  const workEndLabel = formatWorkEndLabel(geoRules?.branchWorkEnd);
  const earlyCheckout = isBeforeBranchShiftEnd(geoRules?.branchWorkEnd);

  const clockLabel = useMemo(
    () =>
      new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }),
    [],
  );

  const locationLabel = useMemo(
    () => buildLocationLabel(geoRules, distanceM, geoMessage),
    [geoRules, distanceM, geoMessage],
  );

  const punchCtx = useMemo(() => {
    if (!coords) return null;
    return {
      employeeId,
      employeeName,
      punchType,
      branchId: branch?.id,
      workSiteId,
      workSiteName,
      coords,
      geoRules,
      distanceM,
      isVisit,
    };
  }, [
    coords,
    employeeId,
    employeeName,
    punchType,
    branch?.id,
    workSiteId,
    workSiteName,
    geoRules,
    distanceM,
    isVisit,
  ]);

  const onVerify = useCallback(
    async (photoUri: string, kind: FaceKind): Promise<FaceResult> => {
      if (!punchCtx) {
        return {
          ok: false,
          name: employeeName,
          timeLabel: clockLabel,
          error: 'Wait for GPS.',
        };
      }
      if (punchType === 'CHECK_OUT' && !isVisit && branch?.id) {
        const fresh = await reloadCounter();
        const block = billerCheckoutBlockedMessage(fresh);
        if (block) {
          if (fresh.billingStatus === 'OPEN' || fresh.billingStatus === 'OPEN_STALE') {
            navigation.replace('BranchCounterHandover');
            return { ok: false, name: employeeName, timeLabel: clockLabel, error: block };
          }
          return { ok: false, name: employeeName, timeLabel: clockLabel, error: block };
        }
      }
      return verifyFacePunchPhoto(photoUri, kind, punchCtx);
    },
    [punchCtx, employeeName, clockLabel, punchType, isVisit, branch?.id, reloadCounter, navigation],
  );

  const onHrVerify = useCallback(
    async (photoUri: string, kind: FaceKind): Promise<FaceResult> => {
      if (!punchCtx) {
        return { ok: false, name: employeeName, timeLabel: clockLabel, error: 'Wait for GPS.' };
      }
      return submitFacePunchHrVerify(photoUri, kind, punchCtx);
    },
    [punchCtx, employeeName, clockLabel],
  );

  const onDone = useCallback(
    async (r: FaceResult) => {
      if (!r.ok) return;
      if (r.pendingHr) {
        Alert.alert(
          'Sent to HR',
          'Your photo is with HR. Attendance will show after they approve.',
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );
        return;
      }
      if (!quickPunch) await speakHrmPunchSuccess(punchType === 'CHECK_IN');
      Speech.stop();
      if (isVisit) {
        Alert.alert('Visit recorded', workSiteName ? `Punched at ${workSiteName}` : 'Shop visit saved', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
        return;
      }
      if (afterSuccess === 'handover') {
        navigation.replace('BranchCounterHandover');
        return;
      }
      if (afterSuccess === 'open_counter') {
        navigation.navigate('BranchTabs', {
          screen: 'BranchHome',
          params: { promptOpenCounter: true },
        });
        return;
      }
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigateAfterHrmFaceFlow(navigation as NavigationProp<ParamListBase>);
      }
    },
    [afterSuccess, isVisit, navigation, punchType, workSiteName, quickPunch],
  );

  const onClose = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  if (!isVisit && !branch) return <LoadingState message="Branch…" />;

  if (geoStatus === 'ok' && isCheckout && !checkoutConfirmed) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.checkoutGate}>
          <Text style={styles.gateTitle}>Confirm check-out</Text>
          <Text style={styles.gateBody}>
            {earlyCheckout
              ? `You are leaving before shift end (${workEndLabel}). Half day attendance may apply. Close counter first if billing is open.`
              : `Shift end is ${workEndLabel}. Tap only when you are ready to check out.`}
          </Text>
          <Text style={styles.gateHint}>
            {quickPunch ? 'Confirm when you are ready to check out.' : 'Listen to the voice note, then confirm.'}
          </Text>
          {!quickPunch ? (
          <Pressable
            onPress={() => {
              const workEnd = geoRules?.branchWorkEnd ?? '21:30';
              void speakHrmCheckoutConfirm(isBeforeBranchShiftEnd(workEnd), formatWorkEndLabel(workEnd));
            }}
            style={styles.gateReplay}
          >
            <Text style={styles.gateReplayText}>Play voice again</Text>
          </Pressable>
          ) : null}
          <Pressable onPress={confirmCheckout} style={styles.gateConfirm}>
            <Text style={styles.gateConfirmText}>Ready — check out</Text>
          </Pressable>
          <Pressable onPress={() => navigation.goBack()} style={styles.gateCancel}>
            <Text style={styles.gateCancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (geoStatus !== 'ok' || !checkoutConfirmed) {
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingHorizontal: 24 }]}>
        <View style={styles.wait}>
          <Text style={styles.waitText}>
            {geoStatus === 'loading' ? 'Getting location…' : 'Location required for attendance'}
          </Text>
          {geoStatus === 'fail' ? (
            <Pressable onPress={() => void refreshLocation()} style={styles.gateReplay}>
              <Text style={styles.gateReplayText}>Retry GPS</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => navigation.goBack()} style={styles.gateCancel}>
            <Text style={styles.gateCancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <FaceAttendance
      kind={faceKind}
      userName={employeeName}
      branchName={isVisit ? (workSiteName ?? 'Visit') : (branch?.name ?? 'Branch')}
      locationLabel={locationLabel}
      clockLabel={clockLabel}
      onVerify={async (uri, kind) => {
        const r = await onVerify(uri, kind);
        if (!r.ok && !quickPunch) {
          await speakHrmFacePunchFailure(r.error ?? 'Could not verify face', r.httpStatus);
        }
        return r;
      }}
      onHrVerify={async (uri, kind) => {
        const r = await onHrVerify(uri, kind);
        if (!r.ok && !quickPunch) {
          await speakHrmFacePunchFailure(r.error ?? 'Could not send to HR', r.httpStatus);
        }
        return r;
      }}
      onHrVerifySuccess={() => {
        if (!quickPunch) void speakHrmSentToHr();
      }}
      quickPunch={quickPunch}
      onDone={onDone}
      onClose={onClose}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f1410' },
  wait: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  waitText: { color: 'rgba(255,255,255,0.7)', fontWeight: '600', textAlign: 'center' },
  checkoutGate: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    justifyContent: 'center',
    gap: 14,
  },
  gateTitle: { color: '#FCA5A5', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  gateBody: { color: 'rgba(255,255,255,0.88)', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  gateHint: { color: 'rgba(255,255,255,0.55)', fontSize: 13, textAlign: 'center', fontWeight: '600' },
  gateReplay: { alignItems: 'center', paddingVertical: 8 },
  gateReplayText: { color: TRADE_DESK.kpi.sales.tint, fontWeight: '700', fontSize: 14 },
  gateConfirm: {
    backgroundColor: '#DC2626',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  gateConfirmText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  gateCancel: { alignItems: 'center', paddingVertical: 10 },
  gateCancelText: { color: '#81C784', fontWeight: '700', fontSize: 15 },
});
