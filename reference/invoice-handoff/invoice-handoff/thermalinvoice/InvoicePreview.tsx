// On-screen receipt preview (RN). Renders the SAME Op[] the printer gets. Monospace, 1 char = 12 dots, scaled to fit the screen width.
import React, { useMemo } from 'react';
import { View, Text, Image, useWindowDimensions } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { InvoiceData, InvoiceOptions, Op } from './types';
import { buildInvoice, COLS, DOTS, barcodeOf } from './layout';
import { code128Bars, code128Modules } from './code128';

const INK = '#17181A', PAPER = '#FBFAF6', CH = 12, LH = 24;
export function InvoicePreview({ data, options }: { data: InvoiceData; options: InvoiceOptions }) {
  const { width } = useWindowDimensions(), W = DOTS[options.paper], cols = COLS[options.paper], k = Math.min(1, (width - 32) / W);
  const ops = useMemo(() => buildInvoice(data, options), [data, options]);
  return (
    <View style={{ alignSelf: 'center', width: W * k, overflow: 'hidden' }}>
      <View style={{ width: W, backgroundColor: PAPER, paddingBottom: 24, transform: [{ scale: k }], transformOrigin: 'top left' as any }}>
        {ops.map((o, i) => <OpView key={i} op={o} cols={cols} W={W} />)}
      </View>
    </View>
  );
}
function OpView({ op, cols, W }: { op: Op; cols: number; W: number }) {
  if (op.t === 'line') {
    const pad = op.align === 'center' ? ' '.repeat(Math.max(0, Math.floor((cols - op.text.length) / 2))) + op.text : op.align === 'right' ? op.text.padStart(cols) : op.text;
    return <Text style={{ height: op.tall ? LH * 2 : LH, lineHeight: LH, fontSize: 20, fontFamily: 'Menlo', color: INK, fontWeight: op.bold ? '700' : '400', transform: op.tall ? [{ scaleY: 1 }] : undefined }}>{pad}</Text>;
  }
  if (op.t === 'feed') return <View style={{ height: op.n * LH }} />;
  if (op.t === 'barcode') {
    const bars = code128Bars(op.value), mod = code128Modules(op.value) * 2 <= W ? 2 : 1; let x = 0;
    return <View style={{ alignItems: 'center', paddingVertical: 6 }}><Svg width={code128Modules(op.value) * mod} height={70}>{bars.map((w, i) => { const r = i % 2 === 0 ? <Rect key={i} x={x} y={0} width={w * mod} height={70} fill={INK} /> : null; x += w * mod; return r; })}</Svg><Text style={{ fontFamily: 'Menlo', fontSize: 20, lineHeight: LH, color: INK, letterSpacing: 1.2 }}>{op.value}</Text></View>;
  }
  if (op.t === 'logo') return <View style={{ alignItems: 'center', paddingVertical: 6 }}><Text style={{ color: INK }}>[logo {op.bitmap.w}x{op.bitmap.h}]</Text></View>;   // convert bitmap to PNG data-URI with your PNG util, or use a precomputed preview URI
  if (op.t === 'qr') return <View style={{ alignItems: 'center', paddingVertical: 6 }}><Text style={{ color: INK }}>[QR] {op.caption}</Text></View>;                       // swap for react-native-qrcode-svg
  return null;
}
