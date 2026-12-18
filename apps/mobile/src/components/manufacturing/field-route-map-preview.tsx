import React, { useMemo } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { TRADE_DESK } from '../branch-trade-dashboard-ui';
import { spacing } from '../../theme/design-tokens';

type Stop = {
  workSiteId: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  visitedAt?: string | null;
};

type Props = {
  stops: Stop[];
  userLat?: number | null;
  userLng?: number | null;
  height?: number;
};

function project(
  lat: number,
  lng: number,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number },
  width: number,
  height: number,
) {
  const pad = 12;
  const w = width - pad * 2;
  const h = height - pad * 2;
  const latSpan = bounds.maxLat - bounds.minLat || 0.001;
  const lngSpan = bounds.maxLng - bounds.minLng || 0.001;
  const x = pad + ((lng - bounds.minLng) / lngSpan) * w;
  const y = pad + (1 - (lat - bounds.minLat) / latSpan) * h;
  return { x, y };
}

export function FieldRouteMapPreview({ stops, userLat, userLng, height = 160 }: Props) {
  const geoStops = useMemo(
    () => stops.filter((s) => s.latitude != null && s.longitude != null),
    [stops],
  );

  const layout = useMemo(() => {
    if (!geoStops.length) return null;
    const lats = geoStops.map((s) => s.latitude!);
    const lngs = geoStops.map((s) => s.longitude!);
    if (userLat != null && userLng != null) {
      lats.push(userLat);
      lngs.push(userLng);
    }
    const bounds = {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    };
    const width = 320;
    const points = geoStops.map((s) =>
      project(s.latitude!, s.longitude!, bounds, width, height),
    );
    const userPoint =
      userLat != null && userLng != null
        ? project(userLat, userLng, bounds, width, height)
        : null;
    const poly = points.map((p) => `${p.x},${p.y}`).join(' ');
    return { width, points, poly, userPoint, bounds };
  }, [geoStops, userLat, userLng, height]);

  const openNextInMaps = () => {
    const next = geoStops.find((s) => !s.visitedAt) ?? geoStops[0];
    if (!next?.latitude || !next?.longitude) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${next.latitude},${next.longitude}&travelmode=driving`;
    void Linking.openURL(url);
  };

  if (!layout) {
    return (
      <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>
        Map preview needs shop GPS — HR pins locations in Field shops.
      </Text>
    );
  }

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${layout.width} ${height}`}>
        <Polyline
          points={layout.poly}
          fill="none"
          stroke={TRADE_DESK.forest}
          strokeWidth={2}
          strokeDasharray="4 4"
        />
        {layout.points.map((p, i) => {
          const visited = Boolean(geoStops[i]?.visitedAt);
          return (
            <Circle
              key={geoStops[i].workSiteId}
              cx={p.x}
              cy={p.y}
              r={visited ? 5 : 6}
              fill={visited ? TRADE_DESK.muted : TRADE_DESK.primary}
            />
          );
        })}
        {layout.userPoint ? (
          <Circle cx={layout.userPoint.x} cy={layout.userPoint.y} r={5} fill="#2563eb" />
        ) : null}
      </Svg>
      <Pressable onPress={openNextInMaps} style={{ marginTop: spacing.sm }}>
        <Text style={{ fontWeight: '700', color: TRADE_DESK.primaryDark, fontSize: 13 }}>
          Open next stop in Google Maps →
        </Text>
      </Pressable>
    </View>
  );
}
