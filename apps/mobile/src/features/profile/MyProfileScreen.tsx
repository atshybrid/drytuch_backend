import React, { useRef, useState } from 'react';
import {
  Clipboard,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  ToastAndroid,
  View,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../../components/mfg-icons';
import { MaterialIcon } from '../../components/material-icon';
import { EmptyState, LoadingState } from '../../components/ui';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { DocumentRow } from './DocumentRow';
import { ProfileCompletionRing } from './ProfileCompletionRing';
import { ProfileDocumentPreviewSheet } from './ProfileDocumentPreviewSheet';
import { ProfileRemoveSheet } from './ProfileRemoveSheet';
import { ProfileUploadSheet } from './ProfileUploadSheet';
import { PROFILE_T } from './profile-tokens';
import type { ProfileDocKey, ProfileDocumentRow, ProfileNav, ProfileScreenData, UploadSource } from './types';

function sectionLabel(text: string) {
  return (
    <Text
      style={{
        fontSize: 12,
        fontWeight: '800',
        color: PROFILE_T.muted,
        letterSpacing: 0.6,
        marginBottom: spacing.sm,
        marginTop: spacing.lg,
      }}
    >
      {text}
    </Text>
  );
}

function AttendanceTile({
  label,
  value,
  variant,
}: {
  label: string;
  value: number;
  variant?: 'present' | 'absent' | 'default';
}) {
  const isZero = value === 0;
  const absentHot = variant === 'absent' && value > 0;
  const presentSoft = variant === 'present';
  return (
    <View
      style={{
        flex: 1,
        minWidth: '30%',
        paddingVertical: 14,
        paddingHorizontal: 10,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: PROFILE_T.line,
        backgroundColor: presentSoft ? PROFILE_T.leafSoft : PROFILE_T.surface,
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '700', color: PROFILE_T.muted }}>{label}</Text>
      <Text
        style={{
          fontSize: 22,
          fontWeight: '800',
          marginTop: 4,
          color: absentHot ? PROFILE_T.remove : isZero ? PROFILE_T.muted : PROFILE_T.ink,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function ShortcutCard({
  title,
  hint,
  icon,
  onPress,
}: {
  title: string;
  hint: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          padding: spacing.md,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: PROFILE_T.line,
          backgroundColor: PROFILE_T.surface,
          minHeight: 88,
        },
        pressed && { opacity: 0.94, transform: [{ scale: 0.98 }] },
      ]}
    >
      <View style={{ marginBottom: 8 }}>{icon}</View>
      <Text style={{ fontWeight: '800', fontSize: 15, color: PROFILE_T.leaf }}>{title}</Text>
      <Text style={{ fontSize: 12, color: PROFILE_T.muted, marginTop: 4 }} numberOfLines={2}>
        {hint}
      </Text>
    </Pressable>
  );
}

export function MyProfileScreen({
  data,
  loading,
  refreshing,
  onRefresh,
  onBack,
  nav,
  uploadingKey,
  uploadProgress,
  onUpload,
  onRemove,
  onFetchDocumentPreview,
  documentsUploadOnly,
}: {
  data: ProfileScreenData | null;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onBack?: () => void;
  nav: ProfileNav;
  uploadingKey: ProfileDocKey | null;
  uploadProgress: number;
  onUpload: (key: ProfileDocKey, source: UploadSource) => Promise<void>;
  onRemove: (docId: string) => Promise<void>;
  onFetchDocumentPreview: (row: ProfileDocumentRow) => Promise<{
    fileUrl: string;
    fileName: string | null;
  } | null>;
  /** Manager/biller desk: upload missing docs only */
  documentsUploadOnly?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const docsOffsetY = useRef(0);
  const [uploadTarget, setUploadTarget] = useState<ProfileDocKey | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; label: string } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    label: string;
    fileUrl: string | null;
    fileName?: string | null;
    loading?: boolean;
    errorMessage?: string | null;
  } | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const copyMobile = (mobile: string) => {
    const digits = mobile.replace(/\D/g, '');
    if (!digits) return;
    Clipboard.setString(digits);
    if (Platform.OS === 'android') {
      ToastAndroid.show('Mobile number copied', ToastAndroid.SHORT);
    }
  };

  const openUpload = (key: ProfileDocKey) => {
    setUploadError('');
    setUploadTarget(key);
  };

  const handlePick = async (source: UploadSource) => {
    if (!uploadTarget) return;
    const key = uploadTarget;
    setUploadTarget(null);
    try {
      await onUpload(key, source);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed');
    }
  };

  const openDocumentPreview = (row: ProfileDocumentRow) => {
    if (row.status === 'missing') return;
    if (row.fileUrl) {
      setPreviewDoc({ label: row.label, fileUrl: row.fileUrl, fileName: row.fileName });
      return;
    }
    setPreviewDoc({
      label: row.label,
      fileUrl: null,
      fileName: row.fileName,
      loading: true,
    });
    void (async () => {
      try {
        const resolved = await onFetchDocumentPreview(row);
        setPreviewDoc((prev) => {
          if (!prev || prev.label !== row.label) return prev;
          if (!resolved?.fileUrl) {
            return {
              ...prev,
              loading: false,
              fileUrl: null,
              errorMessage: 'Could not load this document. Pull to refresh and try again.',
            };
          }
          return {
            label: row.label,
            fileUrl: resolved.fileUrl,
            fileName: resolved.fileName,
            loading: false,
          };
        });
      } catch {
        setPreviewDoc((prev) =>
          prev && prev.label === row.label
            ? {
                ...prev,
                loading: false,
                fileUrl: null,
                errorMessage: 'Could not load this document.',
              }
            : prev,
        );
      }
    })();
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoveBusy(true);
    try {
      await onRemove(removeTarget.id);
      setRemoveTarget(null);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Could not remove');
    } finally {
      setRemoveBusy(false);
    }
  };

  if (loading && !data) {
    return <LoadingState message="Loading your profile…" />;
  }

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: PROFILE_T.bg, paddingTop: insets.top }}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={10} style={{ padding: 20 }}>
            <View style={{ transform: [{ rotate: '90deg' }] }}>
              <MfgIcon name="chevron-down" size={22} color={PROFILE_T.ink} />
            </View>
          </Pressable>
        ) : null}
        <EmptyState message="No employee profile linked. Ask HR to connect your mobile login." />
      </View>
    );
  }

  const ringProgress = data.docsTotal > 0 ? data.docsOnFile / data.docsTotal : 0;
  const profileComplete = data.docsOnFile >= data.docsTotal;
  const pendingCount = data.docsTotal - data.docsOnFile;

  return (
      <View style={{ flex: 1, backgroundColor: PROFILE_T.bg }}>
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 4 }}>
          {onBack ? (
            <Pressable onPress={onBack} hitSlop={10} style={{ marginBottom: 8, alignSelf: 'flex-start' }}>
              <View style={{ transform: [{ rotate: '90deg' }] }}>
                <MfgIcon name="chevron-down" size={22} color={PROFILE_T.ink} />
              </View>
            </Pressable>
          ) : null}
          <Text style={{ fontSize: 32, fontWeight: '800', color: PROFILE_T.ink, letterSpacing: -0.5 }}>
            My profile
          </Text>
          <Text style={{ fontSize: 14, color: PROFILE_T.muted, marginTop: 4 }}>
            {documentsUploadOnly
              ? 'View-only contact details · upload missing KYC documents'
              : 'View-only contact details · update KYC documents'}
          </Text>
        </View>

        {uploadProgress > 0 ? (
          <View style={{ height: 3, backgroundColor: PROFILE_T.line, marginHorizontal: 20 }}>
            <View
              style={{
                height: 3,
                width: `${Math.round(uploadProgress * 100)}%`,
                backgroundColor: PROFILE_T.leaf,
              }}
            />
          </View>
        ) : null}

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          keyboardShouldPersistTaps="handled"
        >
          {data.agreementNotice ? (
            <View
              style={{
                marginTop: spacing.md,
                padding: spacing.md,
                borderRadius: 14,
                backgroundColor: data.agreementNotice.daysLeft < 0 ? PROFILE_T.removeSoft : PROFILE_T.pendingBg,
                borderWidth: 1,
                borderColor: data.agreementNotice.daysLeft < 0 ? PROFILE_T.remove : PROFILE_T.pendingBorder,
              }}
            >
              <Text style={{ fontWeight: '800', color: PROFILE_T.ink }}>
                {data.agreementNotice.daysLeft < 0 ? 'Agreement ended' : 'Agreement renewal due'}
              </Text>
              <Text style={{ marginTop: 4, color: PROFILE_T.muted, fontSize: 13 }}>
                End date {data.agreementNotice.expiresAt}
                {data.agreementNotice.daysLeft >= 0 ? ` · ${data.agreementNotice.daysLeft} days left` : ''}. Contact HR
                to renew.
              </Text>
            </View>
          ) : null}

          <View
            style={{
              marginTop: spacing.lg,
              padding: spacing.lg,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: PROFILE_T.line,
              backgroundColor: PROFILE_T.surface,
              alignItems: 'center',
            }}
          >
            <ProfileCompletionRing
              photoUrl={data.photoUrl}
              initials={data.initials}
              progress={ringProgress}
              onPress={() => openUpload('PHOTO')}
              busy={uploadingKey === 'PHOTO'}
              allowPhotoUpdate={!documentsUploadOnly}
            />
            <Text style={{ fontSize: 20, fontWeight: '800', color: PROFILE_T.ink, marginTop: spacing.md }}>
              {data.fullName}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 8,
                marginTop: spacing.sm,
              }}
            >
              <Chip text={data.employeeCode} variant="muted" />
              <Chip text={data.roleLabel} variant="accent" />
              {data.branchChip ? <Chip text={data.branchChip} variant="muted" /> : null}
            </View>

            <Pressable
              onPress={() => {
                if (!profileComplete) {
                  scrollRef.current?.scrollTo({ y: docsOffsetY.current, animated: true });
                }
              }}
              style={({ pressed }) => [
                {
                  marginTop: spacing.md,
                  width: '100%',
                  padding: spacing.md,
                  borderRadius: 14,
                  borderWidth: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: profileComplete ? PROFILE_T.completeBg : PROFILE_T.pendingBg,
                  borderColor: profileComplete ? PROFILE_T.completeBorder : PROFILE_T.pendingBorder,
                },
                pressed && !profileComplete && { opacity: 0.92 },
              ]}
            >
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: PROFILE_T.ink, lineHeight: 18 }}>
                {profileComplete
                  ? 'Profile complete — ID card and payroll can proceed.'
                  : `${pendingCount} of ${data.docsTotal} documents pending. Finish your profile to get ID card and salary on time.`}
              </Text>
              {!profileComplete ? <MfgIcon name="chevron-right" size={20} color={PROFILE_T.pending} /> : null}
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: spacing.lg,
              marginBottom: spacing.sm,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: '800',
                color: PROFILE_T.muted,
                letterSpacing: 0.6,
              }}
            >
              CONTACT (VIEW ONLY)
            </Text>
            <MaterialIcon name="lock-outline" size={14} color={PROFILE_T.muted} />
          </View>
          <View
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: PROFILE_T.line,
              padding: spacing.md,
              backgroundColor: PROFILE_T.surface,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View>
                <Text style={{ fontSize: 12, fontWeight: '600', color: PROFILE_T.muted }}>Mobile</Text>
                <Text style={{ fontSize: 17, fontWeight: '700', color: PROFILE_T.ink, marginTop: 4 }}>
                  {data.mobileDisplay}
                </Text>
              </View>
              <Pressable
                onPress={() => void copyMobile(data.mobile)}
                hitSlop={8}
                style={{
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: PROFILE_T.leafSoft,
                }}
              >
                <MaterialIcon name="content-copy" size={18} color={PROFILE_T.leaf} />
              </Pressable>
            </View>
            <View style={{ height: 1, backgroundColor: PROFILE_T.line, marginVertical: spacing.md }} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: PROFILE_T.muted }}>Name</Text>
            <Text style={{ fontSize: 16, fontWeight: '700', color: PROFILE_T.ink, marginTop: 4 }}>
              {data.contactName}
            </Text>
          </View>

          {sectionLabel('THIS MONTH')}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <AttendanceTile label="Present" value={data.attendance.present} variant="present" />
            <AttendanceTile label="Half day" value={data.attendance.halfDay} />
            <AttendanceTile label="Leave" value={data.attendance.leave} />
            <AttendanceTile label="Absent" value={data.attendance.absent} variant="absent" />
            <AttendanceTile label="Paid days" value={data.attendance.paidDays} />
            <AttendanceTile label="Days logged" value={data.attendance.daysLogged} />
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.md }}>
            <ShortcutCard
              title="Attendance"
              hint="Punches & history"
              icon={<MfgIcon name="clock" size={22} color={PROFILE_T.leaf} />}
              onPress={nav.attendance}
            />
            <ShortcutCard
              title="Salary"
              hint={
                data.monthNetPay != null ? `Est. ${formatInr(data.monthNetPay)}` : 'Payslips & incentives'
              }
              icon={<MfgIcon name="wallet" size={22} color={PROFILE_T.leaf} />}
              onPress={nav.salary}
            />
            {nav.leave ? (
              <ShortcutCard
                title="Leave"
                hint="Balances & apply"
                icon={<MfgIcon name="calendar" size={22} color={PROFILE_T.leaf} />}
                onPress={nav.leave}
              />
            ) : null}
          </View>

          <View
            onLayout={(e) => {
              docsOffsetY.current = e.nativeEvent.layout.y;
            }}
          >
            {sectionLabel('DOCUMENTS')}
            <Text style={{ fontSize: 12, color: PROFILE_T.muted, marginBottom: spacing.sm, lineHeight: 17 }}>
              {documentsUploadOnly
                ? 'Upload missing Aadhaar, PAN, bank proof or profile photo once. To change an existing file, contact HR.'
                : 'Upload or replace Aadhaar, PAN, bank proof and profile photo. Employment agreement is not shown here.'}
            </Text>
            {uploadError ? (
              <Text style={{ color: PROFILE_T.remove, fontWeight: '700', marginBottom: spacing.sm }}>{uploadError}</Text>
            ) : null}
            {data.documents.map((row) => (
              <DocumentRow
                key={row.key}
                row={row}
                busy={uploadingKey === row.key}
                uploadOnly={documentsUploadOnly}
                onAddOrUpdate={() => openUpload(row.key)}
                onRemove={() => {
                  if (row.latestId) setRemoveTarget({ id: row.latestId, label: row.label });
                }}
                onPreview={() => openDocumentPreview(row)}
              />
            ))}
          </View>
        </ScrollView>

        <ProfileUploadSheet
          visible={Boolean(uploadTarget)}
          docKey={uploadTarget}
          onClose={() => setUploadTarget(null)}
          onPick={(source) => void handlePick(source)}
        />
        <ProfileDocumentPreviewSheet
          visible={Boolean(previewDoc)}
          title={previewDoc?.label ?? ''}
          fileUrl={previewDoc?.fileUrl}
          fileName={previewDoc?.fileName}
          loading={previewDoc?.loading}
          errorMessage={previewDoc?.errorMessage}
          onClose={() => setPreviewDoc(null)}
        />
        {!documentsUploadOnly ? (
          <ProfileRemoveSheet
            visible={Boolean(removeTarget)}
            label={removeTarget?.label ?? ''}
            busy={removeBusy}
            onClose={() => setRemoveTarget(null)}
            onConfirm={() => void confirmRemove()}
          />
        ) : null}
      </View>
  );
}

function Chip({ text, variant }: { text: string; variant?: 'muted' | 'accent' }) {
  const accent = variant === 'accent';
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: accent ? PROFILE_T.leafSoft : '#F3F5F4',
        borderWidth: 1,
        borderColor: accent ? PROFILE_T.leaf : PROFILE_T.line,
      }}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: '700',
          color: accent ? PROFILE_T.leafDeep : PROFILE_T.muted,
        }}
      >
        {text}
      </Text>
    </View>
  );
}
