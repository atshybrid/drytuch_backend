import React, { useCallback, useState } from 'react';
import { Image, RefreshControl, ScrollView, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import { manufacturingApi } from '@gumasta/mobile-api';
import { resolvePublicUrl } from '../../lib/media-url';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type ChecklistRow = {
  docType: string;
  label: string;
  status: string;
  latest?: { expiresAt?: string | null } | null;
};

type MeEmployee = {
  fullName?: string;
  employeeCode?: string;
  profilePhotoUrl?: string | null;
  aadhaarMasked?: string | null;
  panMasked?: string | null;
  bankMasked?: string | null;
  bankName?: string | null;
  bankIfsc?: string | null;
  documentChecklist?: ChecklistRow[];
};

function statusLabel(row: ChecklistRow) {
  if (row.status === 'expired') return 'Expired';
  if (row.status === 'on_file') return 'On file';
  return 'Pending';
}

export function BranchMyKycScreen() {
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [emp, setEmp] = useState<MeEmployee | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await manufacturingApi.hrmMyEmployee();
      setEmp((res.employee ?? null) as MeEmployee);
    } catch {
      setEmp(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  if (loading && !emp) {
    return <LoadingState message="Loading your documents…" />;
  }

  const photo = resolvePublicUrl(emp?.profilePhotoUrl);
  const checklist = (emp?.documentChecklist ?? []).filter((c) => c.docType !== 'AGREEMENT');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
    >
      <Text variant="headlineSmall" style={{ fontWeight: '800', marginBottom: 4 }}>My documents</Text>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginBottom: spacing.lg }}>
        Aadhaar, PAN and bank details for your records. Employment agreement is kept with HR only.
      </Text>

      <View
        style={{
          borderRadius: 16,
          padding: spacing.lg,
          borderWidth: 1,
          borderColor: TRADE_DESK.border,
          backgroundColor: TRADE_DESK.card,
          marginBottom: spacing.lg,
          alignItems: 'center',
        }}
      >
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={{ width: 96, height: 96, borderRadius: 48, marginBottom: spacing.sm }}
          />
        ) : (
          <View
            style={{
              width: 96,
              height: 96,
              borderRadius: 48,
              backgroundColor: TRADE_DESK.heroBg,
              marginBottom: spacing.sm,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 28, fontWeight: '800', color: TRADE_DESK.forest }}>ID</Text>
          </View>
        )}
        <Text variant="titleMedium" style={{ fontWeight: '700' }}>{emp?.fullName ?? 'Employee'}</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{emp?.employeeCode}</Text>
        <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 8, textAlign: 'center' }}>
          ID card uses your profile photo upload — not the face attendance selfie.
        </Text>
      </View>

      <Text variant="titleSmall" style={{ fontWeight: '700', marginBottom: spacing.sm }}>KYC summary</Text>
      {[
        { label: 'Aadhaar', value: emp?.aadhaarMasked ?? '—' },
        { label: 'PAN', value: emp?.panMasked ?? '—' },
        {
          label: 'Bank',
          value: emp?.bankMasked
            ? `${emp.bankMasked}${emp.bankName ? ` · ${emp.bankName}` : ''}${emp.bankIfsc ? ` · ${emp.bankIfsc}` : ''}`
            : '—',
        },
      ].map((row) => (
        <View
          key={row.label}
          style={{
            paddingVertical: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: TRADE_DESK.border,
          }}
        >
          <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>{row.label}</Text>
          <Text variant="bodyLarge" style={{ fontWeight: '600', marginTop: 2 }}>{row.value}</Text>
        </View>
      ))}

      <Text variant="titleSmall" style={{ fontWeight: '700', marginTop: spacing.lg, marginBottom: spacing.sm }}>
        Document status
      </Text>
      {checklist.map((row) => (
        <View
          key={row.docType}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingVertical: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: TRADE_DESK.border,
          }}
        >
          <View style={{ flex: 1, paddingRight: spacing.sm }}>
            <Text variant="bodyMedium" style={{ fontWeight: '600' }}>{row.label}</Text>
            {row.latest?.expiresAt ? (
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Valid till {String(row.latest.expiresAt).slice(0, 10)}
              </Text>
            ) : null}
          </View>
          <Text
            variant="labelMedium"
            style={{
              fontWeight: '700',
              color: row.status === 'on_file' ? TRADE_DESK.forest : row.status === 'expired' ? theme.colors.error : theme.colors.onSurfaceVariant,
            }}
          >
            {statusLabel(row)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}
