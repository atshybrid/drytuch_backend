import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LEAVE_T } from './leave-tokens';

const SIZE = 56;
const STROKE = 5;

export function BalanceRing({
  value,
  progress,
  active,
}: {
  value: number;
  /** 0–1 arc fill; ignored when active=false (grey ring). */
  progress: number;
  active: boolean;
}) {
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, progress));
  const dash = active ? c * clamped : 0;

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={r}
          stroke={LEAVE_T.ringTrack}
          strokeWidth={STROKE}
          fill="none"
        />
        {active ? (
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={LEAVE_T.leaf}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${dash} ${c}`}
            strokeLinecap="round"
            rotation={-90}
            origin={`${SIZE / 2}, ${SIZE / 2}`}
          />
        ) : null}
      </Svg>
      <Text style={{ fontSize: 20, fontWeight: '800', color: active ? LEAVE_T.leafDeep : LEAVE_T.muted }}>
        {value}
      </Text>
    </View>
  );
}
