import React, { useMemo, useState } from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import {
  INVOICE_DOTS,
  buildInvoiceLayout,
  code128Bars,
  code128Modules,
  encodeInvoiceEscPos,
  estimateInvoicePaperMm,
  type InvoiceData,
  type InvoiceLayoutOptions,
  type InvoiceOp,
  type LogoBitmap,
} from '@gumasta/thermal-print';

const INK = '#17181A';
const PAPER = '#FBFAF6';
const LH = 24;
const MONO = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

type Props = {
  data: InvoiceData;
  options: InvoiceLayoutOptions;
  /** Extra space below scaled receipt (tear edge). */
  bottomPad?: number;
};

export function ThermalInvoicePreview({ data, options, bottomPad = 24 }: Props) {
  const { width: windowW } = useWindowDimensions();
  const W = INVOICE_DOTS[options.paper];
  const k = Math.min(1, (windowW - 32) / W);
  const ops = useMemo(() => buildInvoiceLayout(data, options), [data, options]);
  const paperMm = useMemo(() => estimateInvoicePaperMm(ops, options.paper), [ops, options.paper]);
  const byteLen = useMemo(() => encodeInvoiceEscPos(ops, options.paper).length, [ops, options.paper]);
  const [sheetH, setSheetH] = useState(0);

  return (
    <View style={{ alignItems: 'center', width: '100%' }}>
      <View
        style={{
          width: W * k,
          height: sheetH > 0 ? sheetH * k + bottomPad : undefined,
          minHeight: sheetH > 0 ? undefined : 120,
          position: 'relative',
        }}
      >
        <View
          onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
          style={{
            width: W,
            backgroundColor: PAPER,
            paddingBottom: 18,
            transform: [{ scale: k }],
            transformOrigin: 'top left',
            position: 'absolute',
            left: 0,
            top: 0,
          }}
        >
          {ops.map((op, i) => (
            <InvoiceOpView key={i} op={op} paper={options.paper} W={W} />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, justifyContent: 'center' }}>
        <Stat label="Paper" value={`~${paperMm} mm`} />
        <Stat label="ESC/POS" value={`${byteLen} bytes`} />
        <Stat label="Width" value={`${options.paper} mm · ${W} dots`} />
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: '#E4E0D3',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: '#fff',
      }}
    >
      <Text style={{ fontSize: 11, color: '#56645B' }}>
        {label} <Text style={{ fontWeight: '700', color: '#1D2A22', fontVariant: ['tabular-nums'] }}>{value}</Text>
      </Text>
    </View>
  );
}

function InvoiceOpView({ op, paper, W }: { op: InvoiceOp; paper: 58 | 80; W: number }) {
  if (op.t === 'line') {
    return (
      <Text
        style={{
          height: op.tall ? LH * 2 : LH,
          lineHeight: LH,
          fontSize: 20,
          fontFamily: MONO,
          color: INK,
          fontWeight: op.bold ? '700' : '400',
          fontVariant: ['tabular-nums'],
        }}
      >
        {op.text}
      </Text>
    );
  }
  if (op.t === 'feed') {
    return <View style={{ height: op.n * LH }} />;
  }
  if (op.t === 'barcode') {
    const mod = code128Modules(op.value) * 2 <= W ? 2 : 1;
    const svgW = code128Modules(op.value) * mod;
    let x = 0;
    const bars = code128Bars(op.value);
    return (
      <View style={{ alignItems: 'center', paddingVertical: 6 }}>
        <Svg width={svgW} height={70}>
          {bars.map((w, i) => {
            const el =
              i % 2 === 0 ? (
                <Rect key={i} x={x} y={0} width={w * mod} height={70} fill={INK} />
              ) : null;
            x += w * mod;
            return el;
          })}
        </Svg>
        <Text
          style={{
            fontFamily: MONO,
            fontSize: 20,
            lineHeight: LH,
            color: INK,
            letterSpacing: 1.2,
          }}
        >
          {op.value}
        </Text>
      </View>
    );
  }
  if (op.t === 'logo') {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 6 }}>
        <LogoBitmapView bitmap={op.bitmap} />
      </View>
    );
  }
  if (op.t === 'qr') {
    const size = paper === 58 ? 120 : 144;
    return (
      <View style={{ alignItems: 'center', paddingVertical: 6 }}>
        <QRCode value={op.value} size={size} backgroundColor={PAPER} color={INK} />
        {op.caption ? (
          <Text style={{ fontFamily: MONO, fontSize: 20, lineHeight: LH, color: INK, textAlign: 'center' }}>
            {op.caption}
          </Text>
        ) : null}
      </View>
    );
  }
  return null;
}

function LogoBitmapView({ bitmap }: { bitmap: LogoBitmap }) {
  const { w, h, data } = bitmap;
  const bw = Math.ceil(w / 8);
  const rects: React.ReactNode[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const on = data[y * bw + (x >> 3)] & (0x80 >> (x & 7));
      if (on) rects.push(<Rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={INK} />);
    }
  }
  return <Svg width={w} height={h}>{rects}</Svg>;
}
