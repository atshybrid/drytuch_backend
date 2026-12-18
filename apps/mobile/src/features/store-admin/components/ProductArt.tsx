import React, { useState } from 'react';
import { Image, View, ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Product } from '../data/sample';

const hsl = (h: number, s: number, l: number) => `hsl(${h}, ${s}%, ${l}%)`;

function Flower({ cx, cy, s, h }: { cx: number; cy: number; s: number; h: number }) {
  return (
    <G>
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <Ellipse key={k} cx={cx} cy={cy - 9 * s} rx={6 * s} ry={10 * s} fill={hsl(h, 72, k % 2 ? 66 : 60)} rotation={k * 60} origin={`${cx}, ${cy}`} />
      ))}
      <Circle cx={cx} cy={cy} r={5 * s} fill={hsl((h + 50) % 360, 85, 62)} />
    </G>
  );
}
const Stem = ({ d }: { d: string }) => <Path d={d} stroke={hsl(135, 32, 38)} strokeWidth={2.6} fill="none" strokeLinecap="round" />;

function Illustration({ p, size }: { p: Product; size?: number }) {
  const h = p.hue;
  let body: React.ReactNode;
  switch (p.kind) {
    case 'bouquet':
      body = (<G><Stem d="M50 94 Q46 70 34 46" /><Stem d="M50 94 Q62 70 66 44" /><Stem d="M50 94 Q54 66 50 36" />
        <Path d="M36 70 L64 70 L56 96 L44 96Z" fill={hsl(h, 35, 82)} />
        <Flower cx={34} cy={44} s={1} h={h} /><Flower cx={66} cy={42} s={1} h={(h + 25) % 360} /><Flower cx={50} cy={32} s={1.15} h={(h + 350) % 360} /></G>);
      break;
    case 'pot':
      body = (<G><Stem d="M42 72 Q41 58 36 46" /><Stem d="M58 72 Q62 56 62 42" />
        <Path d="M30 70 L70 70 L63 94 L37 94Z" fill={hsl(h, 32, 58)} /><Rect x={27} y={66} width={46} height={8} rx={3} fill={hsl(h, 32, 50)} />
        <Flower cx={36} cy={44} s={0.9} h={h} /><Flower cx={62} cy={40} s={0.9} h={(h + 40) % 360} /></G>);
      break;
    case 'flower':
      body = (<G><Stem d="M50 92 Q54 66 50 40" /><Path d="M50 74 q-15 -3 -19 -14 q13 0 19 10z" fill={hsl(135, 36, 46)} /><Flower cx={50} cy={38} s={1.35} h={h} /></G>);
      break;
    case 'bottle':
      body = (<G><Rect x={44} y={12} width={12} height={10} rx={2} fill={hsl(h, 25, 28)} />
        <Path d="M44 22h12v8l8 8v48a6 6 0 0 1-6 6H42a6 6 0 0 1-6-6V38l8-8z" fill={hsl(h, 80, 56)} />
        <Rect x={40} y={52} width={20} height={22} rx={3} fill="#FBF6EC" /><Rect x={44} y={60} width={12} height={2.5} rx={1} fill={hsl(h, 30, 30)} /></G>);
      break;
    case 'sack':
      body = (<G><Path d="M28 42 Q24 90 50 92 Q76 90 72 42 Q62 32 50 36 Q38 32 28 42Z" fill={hsl(h, 38, 72)} />
        <Ellipse cx={50} cy={40} rx={17} ry={5} fill={hsl(h, 70, 58)} /><Rect x={38} y={60} width={24} height={16} rx={3} fill="#FBF6EC" /></G>);
      break;
    default:
      body = (<G><Rect x={28} y={34} width={44} height={56} rx={12} fill={hsl(h, 78, 52)} /><Rect x={28} y={34} width={12} height={56} rx={6} fill={hsl(h, 80, 66)} opacity={0.6} />
        <Rect x={31} y={22} width={38} height={14} rx={4} fill={hsl(h, 30, 26)} /><Rect x={36} y={52} width={28} height={20} rx={4} fill="#FBF6EC" />
        <Rect x={41} y={58} width={18} height={2.5} rx={1} fill={hsl(h, 30, 30)} /></G>);
  }
  return (
    <Svg viewBox="0 0 100 100" width={size ?? '100%'} height={size ?? '100%'} preserveAspectRatio="xMidYMid slice">
      <Rect width={100} height={100} fill={hsl(h, 50, 91)} />
      <Circle cx={82} cy={18} r={22} fill={hsl(h, 55, 86)} />
      {body}
    </Svg>
  );
}

/** Product photo or illustration — always keeps square aspect ratio in lists. */
export function ProductArt({ p, size, style }: { p: Product; size?: number; style?: ViewStyle }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = Boolean(p.imageUrl) && !imgFailed;
  const frameStyle: ViewStyle = {
    width: size ?? '100%',
    aspectRatio: 1,
    overflow: 'hidden',
    backgroundColor: hsl(p.hue, 50, 91),
    ...(style ?? {}),
  };

  if (showPhoto && p.imageUrl) {
    return (
      <View style={frameStyle}>
        <Image
          source={{ uri: p.imageUrl }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          onError={() => setImgFailed(true)}
        />
      </View>
    );
  }

  return (
    <View style={frameStyle}>
      <Illustration p={p} />
    </View>
  );
}
