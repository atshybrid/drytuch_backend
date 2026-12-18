import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import { MaterialIcon } from '../../components/material-icon';
import { loadViewableDocumentUri } from '../../lib/viewable-document-uri';
import { resolvePublicUrl } from '../../lib/media-url';
import { PROFILE_T } from './profile-tokens';

function isPdf(fileName?: string | null, url?: string | null): boolean {
  const hint = `${fileName ?? ''} ${url ?? ''}`.toLowerCase();
  return hint.includes('.pdf');
}

export function ProfileDocumentPreviewSheet({
  visible,
  title,
  fileUrl,
  fileName,
  loading,
  errorMessage,
  onClose,
}: {
  visible: boolean;
  title: string;
  fileUrl: string | null | undefined;
  fileName?: string | null;
  loading?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pdf = isPdf(fileName, fileUrl);
  const isApiFile =
    typeof fileUrl === 'string' &&
    fileUrl.includes('/manufacturing/hrm/employees/me/documents/') &&
    fileUrl.endsWith('/file');
  const remoteUrl = isApiFile ? fileUrl : resolvePublicUrl(fileUrl);
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (!visible || !remoteUrl || loading) {
      setLocalUri(null);
      setFetchError(null);
      setFetching(false);
      return;
    }
    let cancelled = false;
    setFetching(true);
    setFetchError(null);
    setLocalUri(null);
    void loadViewableDocumentUri(remoteUrl, fileName)
      .then((uri) => {
        if (!cancelled) {
          setLocalUri(uri);
          setFetching(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchError('Could not load this file.');
          setFetching(false);
          setLocalUri(remoteUrl);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visible, remoteUrl, fileName, loading]);

  const openPdf = async () => {
    const uri = localUri ?? remoteUrl;
    if (!uri) return;
    if (uri.startsWith('file://')) {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title });
        return;
      }
    }
    if (remoteUrl) void Linking.openURL(remoteUrl).catch(() => {});
  };

  const showSpinner = Boolean(loading || (remoteUrl && fetching && !localUri && !fetchError));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: PROFILE_T.bg, paddingTop: insets.top + 8 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingBottom: 12,
            gap: 12,
          }}
        >
          <Pressable onPress={onClose} hitSlop={10} style={{ padding: 6 }}>
            <MaterialIcon name="close" size={24} color={PROFILE_T.ink} />
          </Pressable>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: PROFILE_T.ink }} numberOfLines={2}>
            {title}
          </Text>
        </View>

        {showSpinner ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <ActivityIndicator size="large" color={PROFILE_T.leaf} />
            <Text style={{ color: PROFILE_T.muted }}>Loading document…</Text>
          </View>
        ) : !remoteUrl ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <Text style={{ color: PROFILE_T.muted, textAlign: 'center' }}>
              {errorMessage ?? 'Preview is not available. Pull to refresh and try again.'}
            </Text>
          </View>
        ) : pdf ? (
          <View style={{ flex: 1, paddingHorizontal: 24, justifyContent: 'center', gap: 16 }}>
            <View
              style={{
                alignSelf: 'center',
                width: 72,
                height: 72,
                borderRadius: 18,
                backgroundColor: PROFILE_T.leafSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialIcon name="file-document-outline" size={40} color={PROFILE_T.leaf} />
            </View>
            <Text style={{ textAlign: 'center', color: PROFILE_T.muted, lineHeight: 20 }}>
              {fileName?.trim() || 'PDF document'}
            </Text>
            <Pressable
              onPress={() => void openPdf()}
              style={({ pressed }) => [
                {
                  paddingVertical: 14,
                  borderRadius: 12,
                  backgroundColor: PROFILE_T.leaf,
                  alignItems: 'center',
                },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Open PDF</Text>
            </Pressable>
            {fetchError ? (
              <Text style={{ textAlign: 'center', color: PROFILE_T.remove, fontSize: 13 }}>{fetchError}</Text>
            ) : null}
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 16,
              paddingBottom: insets.bottom + 24,
              justifyContent: 'center',
            }}
          >
            {localUri ? (
              <Image
                source={{ uri: localUri }}
                style={{ width: '100%', minHeight: 360, borderRadius: 12 }}
                resizeMode="contain"
              />
            ) : (
              <Text style={{ color: PROFILE_T.muted, textAlign: 'center' }}>
                {fetchError ?? errorMessage ?? 'Could not show image.'}
              </Text>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
