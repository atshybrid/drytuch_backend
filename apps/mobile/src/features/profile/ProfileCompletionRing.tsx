import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { MaterialIcon } from '../../components/material-icon';
import { PROFILE_T } from './profile-tokens';

const SIZE = 108;
const STROKE = 5;
const INNER = SIZE - STROKE * 2 - 8;

export function ProfileCompletionRing({
  photoUrl,
  initials,
  progress,
  onPress,
  busy,
  allowPhotoUpdate = true,
}: {
  photoUrl: string | null;
  initials: string;
  /** 0–1 */
  progress: number;
  onPress: () => void;
  busy?: boolean;
  allowPhotoUpdate?: boolean;
}) {
  const canChangePhoto = allowPhotoUpdate || !photoUrl;
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, progress));
  const dash = c * clamped;

  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable
        onPress={canChangePhoto ? onPress : undefined}
        disabled={busy || !canChangePhoto}
        style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}
      >
        <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={PROFILE_T.ringTrack}
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={PROFILE_T.leaf}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${dash} ${c}`}
            strokeLinecap="round"
            rotation={-90}
            origin={`${SIZE / 2}, ${SIZE / 2}`}
          />
        </Svg>
        <View
          style={{
            width: INNER,
            height: INNER,
            borderRadius: INNER / 2,
            overflow: 'hidden',
            backgroundColor: PROFILE_T.leafSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={{ width: INNER, height: INNER }} />
          ) : (
            <Text style={{ fontSize: 32, fontWeight: '800', color: PROFILE_T.leafDeep }}>{initials}</Text>
          )}
        </View>
        {canChangePhoto ? (
          <View
            style={{
              position: 'absolute',
              right: 4,
              bottom: 4,
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: PROFILE_T.leaf,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: PROFILE_T.surface,
            }}
          >
            <MaterialIcon name="camera" size={16} color="#fff" />
          </View>
        ) : null}
      </Pressable>
      <Text style={{ marginTop: 10, fontSize: 12, color: PROFILE_T.muted, textAlign: 'center' }}>
        {busy
          ? 'Uploading…'
          : canChangePhoto
            ? photoUrl
              ? 'Tap photo to update ID card image'
              : 'Tap to add profile photo for ID card'
            : 'Profile photo on file'}
      </Text>
    </View>
  );
}
