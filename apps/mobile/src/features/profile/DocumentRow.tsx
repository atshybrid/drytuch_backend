import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { PROFILE_T } from './profile-tokens';
import type { ProfileDocumentRow } from './types';

const ICONS: Record<string, MfgIconName> = {
  PHOTO: 'person',
  AADHAAR: 'document',
  PAN: 'card',
  BANK_ACCOUNT: 'bank',
};

function statusLabel(status: ProfileDocumentRow['status']) {
  if (status === 'on_file') return 'On file';
  if (status === 'expired') return 'Expired';
  return 'Pending';
}

function statusColor(status: ProfileDocumentRow['status']) {
  if (status === 'on_file') return PROFILE_T.leaf;
  if (status === 'expired') return PROFILE_T.remove;
  return PROFILE_T.pending;
}

export function DocumentRow({
  row,
  busy,
  uploadOnly,
  onAddOrUpdate,
  onRemove,
  onPreview,
}: {
  row: ProfileDocumentRow;
  busy?: boolean;
  /** Manager/biller: first-time upload only — no replace or remove */
  uploadOnly?: boolean;
  onAddOrUpdate: () => void;
  onRemove: () => void;
  onPreview?: () => void;
}) {
  const isPending = row.status === 'missing';
  const canUpload = isPending || (!uploadOnly && row.status !== 'missing');
  const icon = ICONS[row.key] ?? 'document';
  const onFile = row.status === 'on_file' || row.status === 'expired';
  const canPreview = Boolean(onFile && onPreview);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 72,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: PROFILE_T.line,
        gap: 12,
      }}
    >
      <Pressable
        onPress={canPreview ? onPreview : undefined}
        disabled={!canPreview || busy}
        accessibilityRole={canPreview ? 'button' : undefined}
        accessibilityLabel={canPreview ? `Preview ${row.label}` : undefined}
        style={({ pressed }) => [
          {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            minWidth: 0,
            opacity: canPreview && pressed ? 0.92 : 1,
          },
        ]}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            backgroundColor: PROFILE_T.leafSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MfgIcon name={icon} size={20} color={PROFILE_T.leaf} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: PROFILE_T.ink }} numberOfLines={2}>
            {row.label}
          </Text>
          {row.maskedLine ? (
            <Text style={{ fontSize: 13, color: PROFILE_T.muted, marginTop: 2, fontVariant: ['tabular-nums'] }}>
              {row.maskedLine}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: statusColor(row.status),
              }}
            />
            <Text style={{ fontSize: 12, fontWeight: '700', color: statusColor(row.status) }}>
              {statusLabel(row.status)}
            </Text>
            {row.expiresAt ? (
              <Text style={{ fontSize: 11, color: PROFILE_T.muted }}>· till {row.expiresAt}</Text>
            ) : null}
            {canPreview ? (
              <Text style={{ fontSize: 11, fontWeight: '700', color: PROFILE_T.leafDeep }}>· Tap to view</Text>
            ) : null}
          </View>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {busy ? <ActivityIndicator size="small" color={PROFILE_T.leaf} /> : null}
        {canUpload ? (
          <Pressable
            onPress={onAddOrUpdate}
            disabled={busy}
            style={({ pressed }) => [
              {
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 10,
                backgroundColor: isPending ? PROFILE_T.leaf : PROFILE_T.leafSoft,
                opacity: busy ? 0.5 : 1,
              },
              pressed && { opacity: 0.88 },
            ]}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: '800',
                color: isPending ? '#fff' : PROFILE_T.leafDeep,
              }}
            >
              {isPending || uploadOnly ? 'Add' : 'Update'}
            </Text>
          </Pressable>
        ) : null}
        {!uploadOnly && row.canRemove && row.latestId ? (
          <Pressable
            onPress={onRemove}
            disabled={busy}
            style={({ pressed }) => [
              {
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 10,
                borderWidth: 1.5,
                borderColor: PROFILE_T.remove,
                opacity: busy ? 0.5 : 1,
              },
              pressed && { opacity: 0.88 },
            ]}
          >
            <Text style={{ fontSize: 13, fontWeight: '800', color: PROFILE_T.remove }}>Remove</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
