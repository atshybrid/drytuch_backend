import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, View } from 'react-native';
import { ActivityIndicator, Button, IconButton, Text } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { resolvePublicUrl } from '../../lib/media-url';
import type { CafePendingFaceEnrollment } from '../../hooks/use-cafe-face-enrollment-alerts';

type Props = {
  visible: boolean;
  enrollments: CafePendingFaceEnrollment[];
  onClose: () => void;
  onReviewed: () => void;
};

export function CafeFaceEnrollmentApprovalSheet({
  visible,
  enrollments,
  onClose,
  onReviewed,
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const review = async (staffId: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusyId(staffId);
    try {
      await cafeApi.reviewStaffFaceEnrollment(staffId, decision);
      onReviewed();
    } finally {
      setBusyId(null);
    }
  };

  const canDismiss = enrollments.length === 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={() => canDismiss && onClose()}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.55)' }}>
        <View
          style={{
            maxHeight: '88%',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            backgroundColor: '#fff',
            paddingBottom: 24,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: 8,
              borderBottomWidth: 1,
              borderBottomColor: '#e7e5e4',
            }}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: '#1c1917' }}>
                Employee face approval
              </Text>
              <Text variant="bodySmall" style={{ marginTop: 2, color: '#78716c' }}>
                Admin only — approve before biller/manager can check in with face.
              </Text>
            </View>
            {canDismiss ? (
              <IconButton icon="close" onPress={onClose} accessibilityLabel="Close" />
            ) : null}
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
            {enrollments.length === 0 ? (
              <Text style={{ textAlign: 'center', color: '#78716c', paddingVertical: 24 }}>
                No pending face photos.
              </Text>
            ) : (
              enrollments.map((row) => {
                const uri = row.photoUrl ? resolvePublicUrl(row.photoUrl) : undefined;
                const busy = busyId === row.staffId;
                return (
                  <View
                    key={row.staffId}
                    style={{
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: '#fcd34d',
                      backgroundColor: '#fffbeb',
                      padding: 14,
                    }}
                  >
                    <Text style={{ fontWeight: '800', fontSize: 16, color: '#1c1917' }}>{row.name}</Text>
                    {row.mobile ? (
                      <Text style={{ fontSize: 12, color: '#78716c', marginTop: 2 }}>{row.mobile}</Text>
                    ) : null}
                    {row.role ? (
                      <Text style={{ fontSize: 11, color: '#a8a29e', marginTop: 2 }}>{row.role}</Text>
                    ) : null}
                    {uri ? (
                      <Image
                        source={{ uri }}
                        style={{
                          marginTop: 12,
                          width: '100%',
                          height: 200,
                          borderRadius: 12,
                          backgroundColor: '#e7e5e4',
                        }}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                      <Button
                        mode="contained"
                        disabled={busy}
                        onPress={() => void review(row.staffId, 'APPROVED')}
                        style={{ flex: 1, backgroundColor: '#15803d' }}
                      >
                        {busy ? '…' : 'Approve'}
                      </Button>
                      <Button
                        mode="outlined"
                        disabled={busy}
                        onPress={() => void review(row.staffId, 'REJECTED')}
                        style={{ flex: 1 }}
                        textColor="#b91c1c"
                      >
                        Reject
                      </Button>
                    </View>
                    {busy ? (
                      <ActivityIndicator style={{ marginTop: 8 }} />
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>

          {enrollments.length > 0 ? (
            <Pressable onPress={onClose} style={{ paddingHorizontal: 16, paddingTop: 4 }}>
              <Text style={{ textAlign: 'center', fontSize: 12, color: '#78716c' }}>
                You can approve later from Desk — this sheet will return while requests are open.
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
