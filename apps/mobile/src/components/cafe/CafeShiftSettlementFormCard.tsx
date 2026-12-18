import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Icon, Menu, Text, TextInput } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import {
  CAFE_CASH_DIFFERENCE_REASONS,
  CAFE_LATE_CLOSE_REASONS,
  defaultCashDifferenceReason,
  defaultLateCloseReason,
} from '../../lib/cafe-shift-settlement-options';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

type ReasonSelectProps = {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  required?: boolean;
};

function ReasonSelect({ label, value, options, onChange, required }: ReasonSelectProps) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: 10 }}>
      <Text variant="labelMedium" style={{ marginBottom: 6, opacity: 0.75 }}>
        {label}{required ? ' *' : ''}
      </Text>
      <Menu
        visible={open}
        onDismiss={() => setOpen(false)}
        anchor={
          <Pressable
            onPress={() => setOpen(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderWidth: 1,
              borderColor: '#d6d3d1',
              borderRadius: 10,
              paddingHorizontal: 14,
              paddingVertical: 14,
              backgroundColor: '#fafaf9',
            }}
          >
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: '#1c1917' }} numberOfLines={2}>
              {value || 'Choose reason'}
            </Text>
            <Icon source="chevron-down" size={22} color="#78716c" />
          </Pressable>
        }
      >
        {options.map((opt) => (
          <Menu.Item
            key={opt}
            title={opt}
            titleMaxFontSizeMultiplier={1.2}
            onPress={() => {
              onChange(opt);
              setOpen(false);
            }}
          />
        ))}
      </Menu>
    </View>
  );
}

export type CafeShiftSettlementFormCardProps = {
  active: boolean;
  shiftBusinessDate: string;
  expectedInDrawer: number;
  needsPriorSettlement: boolean;
  showLateReason: boolean;
  title?: string;
  subtitle?: string;
  actual: string;
  onActualChange: (v: string) => void;
  explanation: string;
  onExplanationChange: (v: string) => void;
  lateCloseReason: string;
  onLateCloseReasonChange: (v: string) => void;
  acting: boolean;
  submitDisabled?: boolean;
  submitLabel: string;
  onSubmit: () => void;
};

export function CafeShiftSettlementFormCard({
  active,
  shiftBusinessDate,
  expectedInDrawer,
  needsPriorSettlement,
  showLateReason,
  title,
  subtitle,
  actual,
  onActualChange,
  explanation,
  onExplanationChange,
  lateCloseReason,
  onLateCloseReasonChange,
  acting,
  submitDisabled,
  submitLabel,
  onSubmit,
}: CafeShiftSettlementFormCardProps) {
  const [reviewing, setReviewing] = useState(false);
  const expectedStr = String(expectedInDrawer);
  const counted = Number(actual);
  const hasDiff = useMemo(() => {
    if (!Number.isFinite(counted)) return false;
    return Math.abs(round2(counted - expectedInDrawer)) > 0.01;
  }, [counted, expectedInDrawer]);
  const diffAmount = useMemo(() => {
    if (!Number.isFinite(counted)) return 0;
    return round2(counted - expectedInDrawer);
  }, [counted, expectedInDrawer]);

  useEffect(() => {
    if (!active) return;
    setReviewing(false);
    onActualChange(expectedStr);
    if (showLateReason && !lateCloseReason.trim()) {
      onLateCloseReasonChange(defaultLateCloseReason());
    }
    onExplanationChange(defaultCashDifferenceReason());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset presets when shift/date changes
  }, [active, expectedStr, showLateReason, shiftBusinessDate]);

  const heading = title ?? (needsPriorSettlement ? 'Complete settlement' : 'Close shift');
  const hint =
    subtitle ??
    (needsPriorSettlement
      ? `Count drawer for ${shiftBusinessDate}. Cash moves to office after approval.`
      : 'Confirm drawer cash. Manager approves before ledger clears.');

  return (
    <Card
      mode="elevated"
      style={{
        marginBottom: 14,
        borderRadius: 16,
        backgroundColor: '#fffbeb',
        borderWidth: needsPriorSettlement ? 2 : 1,
        borderColor: needsPriorSettlement ? '#ea580c' : '#fde68a',
      }}
    >
      <Card.Content style={{ paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: '#ffedd5',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon source="cash-register" size={26} color="#c2410c" />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={{ fontWeight: '900', color: '#9a3412' }}>
              {heading}
            </Text>
            <Text variant="bodySmall" style={{ marginTop: 2, opacity: 0.8, color: '#78350f' }}>
              {hint}
            </Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#ffffff',
            borderRadius: 12,
            padding: 12,
            marginBottom: 12,
            borderWidth: 1,
            borderColor: '#e7e5e4',
          }}
        >
          <Text variant="labelLarge" style={{ opacity: 0.65 }}>Expected in drawer</Text>
          <Text variant="titleLarge" style={{ fontWeight: '900', color: '#15803d' }}>
            {formatInr(expectedInDrawer)}
          </Text>
        </View>

        <TextInput
          label="Actual cash counted (₹)"
          value={actual}
          onChangeText={onActualChange}
          keyboardType="decimal-pad"
          mode="outlined"
          outlineColor="#d6d3d1"
          activeOutlineColor="#ea580c"
          style={{ marginBottom: 8, backgroundColor: '#ffffff' }}
          right={
            <TextInput.Icon
              icon="refresh"
              onPress={() => onActualChange(expectedStr)}
              forceTextInputFocus={false}
            />
          }
        />

        {hasDiff ? (
          <ReasonSelect
            label="Why different from expected?"
            value={explanation}
            options={CAFE_CASH_DIFFERENCE_REASONS}
            onChange={onExplanationChange}
            required
          />
        ) : (
          <Text variant="bodySmall" style={{ marginBottom: 10, color: '#15803d', fontWeight: '600' }}>
            Count matches expected — no difference note needed.
          </Text>
        )}

        {showLateReason && !reviewing ? (
          <ReasonSelect
            label="Why closing late?"
            value={lateCloseReason}
            options={CAFE_LATE_CLOSE_REASONS}
            onChange={onLateCloseReasonChange}
            required
          />
        ) : null}

        {reviewing ? (
          <View
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 12,
              padding: 14,
              marginBottom: 12,
              borderWidth: 1,
              borderColor: '#e7e5e4',
            }}
          >
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 10 }}>
              Review before submit
            </Text>
            <Text variant="bodySmall" style={{ marginBottom: 4 }}>
              Shift date: <Text style={{ fontWeight: '700' }}>{shiftBusinessDate}</Text>
            </Text>
            <Text variant="bodySmall" style={{ marginBottom: 4 }}>
              Expected: {formatInr(expectedInDrawer)} · Counted:{' '}
              {Number.isFinite(counted) ? formatInr(counted) : '—'}
            </Text>
            {hasDiff ? (
              <Text variant="bodySmall" style={{ marginBottom: 4, color: '#c2410c' }}>
                Difference: {formatInr(diffAmount)} — {explanation}
              </Text>
            ) : null}
            {showLateReason && lateCloseReason ? (
              <Text variant="bodySmall" style={{ opacity: 0.85 }}>
                Late close: {lateCloseReason}
              </Text>
            ) : null}
            <Text variant="bodySmall" style={{ marginTop: 10, opacity: 0.7 }}>
              Cash moves to uncleared after submit; manager receives and clears to office cash.
            </Text>
          </View>
        ) : null}

        {reviewing ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              mode="outlined"
              disabled={acting}
              onPress={() => setReviewing(false)}
              style={{ flex: 1, borderRadius: 12 }}
            >
              Back
            </Button>
            <Button
              mode="contained"
              loading={acting}
              disabled={acting || submitDisabled}
              onPress={onSubmit}
              icon="send"
              buttonColor="#c2410c"
              style={{ flex: 1, borderRadius: 12 }}
              contentStyle={{ paddingVertical: 6 }}
            >
              Submit to manager
            </Button>
          </View>
        ) : (
          <Button
            mode="contained"
            loading={acting}
            disabled={acting || submitDisabled || !Number.isFinite(counted)}
            onPress={() => setReviewing(true)}
            icon="clipboard-check-outline"
            buttonColor="#c2410c"
            style={{ marginTop: 4, borderRadius: 12 }}
            contentStyle={{ paddingVertical: 6 }}
          >
            {submitLabel}
          </Button>
        )}
      </Card.Content>
    </Card>
  );
}
