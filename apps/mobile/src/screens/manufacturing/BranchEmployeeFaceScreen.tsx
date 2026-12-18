import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type NavigationProp, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ParamListBase } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../../components/mfg-icons';
import {
  BranchFaceLivenessCamera,
  type FaceCaptureFile,
} from '../../components/branch-face-liveness-camera';
import { prepareFaceUploadUri } from '../../lib/face-liveness-capture';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { manufacturingApi } from '../../lib/api';
import { resolvePublicUrl } from '../../lib/media-url';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';
import { speakHrmEnrollSuccess, speakHrmError } from '../../lib/hrm-face-speak';
import { navigateAfterHrmFaceFlow } from '../../lib/hrm-face-nav';
import { MaterialIcon } from '../../components/material-icon';
import { FaceSavingOverlay } from '../../components/face-scanning-lottie';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCanManageFaceEnrollment } from '../../lib/branch-permissions';

export function BranchEmployeeFaceScreen() {
  const { user } = useAuth();
  const canManageFace = mfgCanManageFaceEnrollment(getUserPermissions(user));
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchEmployeeFace'>>();
  const { employeeId, employeeName, employeeCode, selfEnroll, autoStart } = route.params;
  const [loading, setLoading] = useState(true);
  const [enrolledUrl, setEnrolledUrl] = useState<string | null>(null);
  const [enrollmentStatus, setEnrollmentStatus] = useState<string | null>(null);
  const [liveMode, setLiveMode] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const res = await manufacturingApi.hrmFaceEnrollment(employeeId);
        const data = unwrapData<{
          enrollment?: Record<string, unknown> | null;
          punchReady?: boolean;
        }>(res.data);
        const status = String(data.enrollment?.status ?? '');
        setEnrollmentStatus(status || null);
        const url =
          data.enrollment?.photoUrl && (data.punchReady || status === 'ACTIVE' || status === 'PENDING')
            ? String(data.enrollment.photoUrl)
            : null;
        setEnrolledUrl(url);
        const hasEnrollment = Boolean(url && (status === 'ACTIVE' || status === 'PENDING' || data.punchReady));
        if (hasEnrollment) {
          setLiveMode(false);
        } else if (autoStart) {
          setLiveMode(true);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [employeeId, selfEnroll, autoStart]);

  const uploadAndEnroll = async (capture: FaceCaptureFile) => {
    try {
      const frameUris = capture.enrollFrameUris?.length ? capture.enrollFrameUris : [capture.uri];
      const uploaded: string[] = [];
      for (const uri of frameUris) {
        const file = await prepareFaceUploadUri(uri);
        const up = await manufacturingApi.uploadHrmDocument(file);
        const upData = unwrapData<{ url?: string }>(up.data);
        if (!upData.url) throw new Error('Upload failed');
        uploaded.push(upData.url);
      }
      const enrollRes = await manufacturingApi.hrmFaceEnroll(
        employeeId,
        uploaded[0],
        uploaded.slice(1),
      );
      const enrollBody = unwrapData<{
        message?: string;
        enrollment?: { status?: string; photoUrl?: string };
      }>(enrollRes.data);
      const status = enrollBody.enrollment?.status ?? 'PENDING';
      const photoUrl = enrollBody.enrollment?.photoUrl ?? uploaded[0];
      setEnrollmentStatus(status);
      setEnrolledUrl(photoUrl);
      setLiveMode(false);
      await speakHrmEnrollSuccess();
      if (selfEnroll) {
        const active = status === 'ACTIVE';
        if (active) {
          Alert.alert('Face enrolled', enrollBody.message ?? 'You can check in or visit shops now.', [
            { text: 'OK', onPress: () => navigateAfterHrmFaceFlow(navigation as NavigationProp<ParamListBase>) },
          ]);
        } else {
          Alert.alert(
            'Submitted for approval',
            enrollBody.message ?? 'Branch manager or HR must approve your face before visit punch.',
            [{ text: 'OK', onPress: () => navigateAfterHrmFaceFlow(navigation as NavigationProp<ParamListBase>) }],
          );
        }
      } else {
        navigation.goBack();
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not enroll face';
      await speakHrmError(msg);
      Alert.alert('Failed', msg);
      setLiveMode(true);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading…" />;

  if (liveMode) {
    return (
      <View style={styles.fullRoot}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={[styles.backBtn, { top: insets.top + 8 }]}
          hitSlop={12}
          disabled={saving}
        >
          <MaterialIcon name="chevron-left" size={28} color="#fff" />
        </Pressable>
        {!saving ? (
          <BranchFaceLivenessCamera
            mode="enroll"
            autoCapture
            fullScreen
            previewEnabled={!saving}
            onCaptured={(file) => {
              setSaving(true);
              void uploadAndEnroll(file);
            }}
            onCancel={() => navigation.goBack()}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} />
        )}
        {saving ? <FaceSavingOverlay message="Saving your face…" /> : null}
      </View>
    );
  }

  return (
    <View style={[styles.summaryRoot, { paddingTop: insets.top + 12 }]}>
      <Pressable onPress={() => navigation.goBack()} style={styles.summaryBack}>
        <MaterialIcon name="chevron-left" size={24} color={TRADE_DESK.text} />
        <Text style={styles.summaryBackText}>Back</Text>
      </Pressable>

      <Text style={styles.summaryTitle}>{selfEnroll ? 'My face' : 'Face enroll'}</Text>
      <Text style={styles.summarySub}>{employeeName} · {employeeCode}</Text>

      {enrolledUrl && enrollmentStatus === 'PENDING' ? (
        <View style={[styles.activeBox, { backgroundColor: '#FFF8E1' }]}>
          <Text style={[styles.activeText, { color: '#E65100' }]}>Waiting for manager approval</Text>
          <Image source={{ uri: resolvePublicUrl(enrolledUrl) }} style={styles.thumb} />
          {canManageFace || !selfEnroll ? (
            <Pressable onPress={() => setLiveMode(true)} style={styles.retryBtn}>
              <MfgIcon name="scan" size={18} color={TRADE_DESK.forestDeep} />
              <Text style={styles.retryText}>Take new photo</Text>
            </Pressable>
          ) : (
            <Text style={{ fontSize: 13, color: TRADE_DESK.muted, textAlign: 'center', marginTop: 8 }}>
              Ask branch manager or HR to approve or re-enroll — you cannot retake from here.
            </Text>
          )}
        </View>
      ) : null}

      {enrolledUrl && enrollmentStatus === 'ACTIVE' ? (
        <View style={styles.activeBox}>
          <Text style={styles.activeText}>Face active</Text>
          <Image source={{ uri: resolvePublicUrl(enrolledUrl) }} style={styles.thumb} />
          {canManageFace || !selfEnroll ? (
            <Pressable onPress={() => setLiveMode(true)} style={styles.retryBtn}>
              <MfgIcon name="scan" size={18} color={TRADE_DESK.forestDeep} />
              <Text style={styles.retryText}>Re-enroll</Text>
            </Pressable>
          ) : (
            <Text style={{ fontSize: 13, color: TRADE_DESK.muted, textAlign: 'center', marginTop: 8 }}>
              Photo changes only through branch manager or HR re-enroll.
            </Text>
          )}
        </View>
      ) : null}

      {!enrolledUrl ? (
        <Pressable onPress={() => setLiveMode(true)} style={styles.startBtn}>
          <Text style={styles.startBtnText}>Start camera</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fullRoot: { flex: 1, backgroundColor: '#000' },
  backBtn: { position: 'absolute', left: 12, zIndex: 10, padding: 8 },
  summaryRoot: { flex: 1, backgroundColor: TRADE_DESK.bg, paddingHorizontal: 20 },
  summaryBack: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 16 },
  summaryBackText: { fontWeight: '700', color: TRADE_DESK.text },
  summaryTitle: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  summarySub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 4, marginBottom: 20 },
  activeBox: {
    backgroundColor: TRADE_DESK.kpi.sales.bg,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  activeText: { fontWeight: '800', color: TRADE_DESK.forest },
  thumb: { width: 96, height: 96, borderRadius: 48 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.surface,
  },
  retryText: { fontWeight: '700', color: TRADE_DESK.forestDeep },
  startBtn: {
    backgroundColor: TRADE_DESK.forestDeep,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  startBtnText: { color: '#fff', fontWeight: '800' },
});
