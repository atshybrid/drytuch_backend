import React from 'react';
import Svg, { Polyline } from 'react-native-svg';

/** Mini sparkline for stat tiles. */
export function Sparkline({ data, color, height = 22 }: { data: number[]; color: string; height?: number }) {
  const mx = Math.max(...data, 1);
  const step = 100 / Math.max(data.length - 1, 1);
  const pts = data.map((v, i) => `${i * step},${height - 3 - (v / mx) * (height - 6)}`).join(' ');
  return (
    <Svg width="100%" height={height} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none">
      <Polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
