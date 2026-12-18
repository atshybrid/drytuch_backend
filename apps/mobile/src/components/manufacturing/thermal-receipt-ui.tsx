import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { TRADE_DESK } from '../../theme/mfg-tokens';

const PAPER = '#FFFDF6';
const INK = '#1A1A1A';
const INK_MUTED = '#5C5C5C';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/** Zig-zag tear at bottom of thermal slip */
export function ThermalReceiptTear({ color = TRADE_DESK.bg, teeth = 14 }: { color?: string; teeth?: number }) {
  return (
    <View style={tearStyles.row}>
      {Array.from({ length: teeth }).map((_, i) => (
        <View
          key={i}
          style={[
            tearStyles.tooth,
            {
              borderBottomColor: color,
              borderLeftWidth: 6,
              borderRightWidth: 6,
              borderBottomWidth: 6,
            },
          ]}
        />
      ))}
    </View>
  );
}

const tearStyles = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: -1 },
  tooth: {
    flex: 1,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});

export function ThermalReceiptRule({ label }: { label?: string }) {
  return (
    <View style={receiptStyles.ruleWrap}>
      {label ? <Text style={receiptStyles.ruleLabel}>{label}</Text> : null}
      <Text style={receiptStyles.ruleDots}>{'· '.repeat(24)}</Text>
    </View>
  );
}

export function ThermalReceiptRow({
  left,
  right,
  bold,
}: {
  left: string;
  right: string;
  bold?: boolean;
}) {
  return (
    <View style={receiptStyles.row}>
      <Text style={[receiptStyles.rowLeft, bold && receiptStyles.bold]} numberOfLines={2}>{left}</Text>
      <Text style={[receiptStyles.rowRight, bold && receiptStyles.bold]}>{right}</Text>
    </View>
  );
}

export function ThermalReceiptPaper({ children }: { children: React.ReactNode }) {
  return (
    <View style={receiptStyles.paper}>
      <View style={receiptStyles.paperInner}>{children}</View>
      <ThermalReceiptTear />
    </View>
  );
}

const receiptStyles = StyleSheet.create({
  paper: {
    backgroundColor: PAPER,
    marginHorizontal: 16,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  paperInner: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 12,
  },
  store: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
    textAlign: 'center',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  storeSub: {
    fontSize: 10,
    fontWeight: '600',
    color: INK_MUTED,
    textAlign: 'center',
    marginTop: 4,
  },
  billNo: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
    textAlign: 'center',
    marginTop: 12,
    fontFamily: mono,
  },
  meta: {
    fontSize: 10,
    color: INK_MUTED,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 14,
  },
  ruleWrap: { marginVertical: 10, alignItems: 'center' },
  ruleLabel: { fontSize: 9, fontWeight: '700', color: INK_MUTED, letterSpacing: 1, marginBottom: 4 },
  ruleDots: {
    fontSize: 8,
    color: INK_MUTED,
    letterSpacing: 1,
    opacity: 0.6,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 4,
  },
  rowLeft: {
    flex: 1,
    fontSize: 11,
    color: INK,
    fontFamily: mono,
  },
  rowRight: {
    fontSize: 11,
    color: INK,
    fontWeight: '600',
    fontFamily: mono,
  },
  bold: { fontWeight: '800' },
  grand: {
    fontSize: 16,
    fontWeight: '900',
    color: INK,
    textAlign: 'center',
    marginTop: 8,
    fontFamily: mono,
  },
  thanks: {
    fontSize: 9,
    color: INK_MUTED,
    textAlign: 'center',
    marginTop: 12,
    letterSpacing: 0.3,
  },
});

export const thermalReceiptStyles = receiptStyles;
