import React from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';
import { formatInr } from '../../lib/format';

export type OwnerBusinessDeskData = {
  treasury?: {
    drawer?: number;
    officeCash?: number;
    bank?: number;
    ledgerReady?: boolean;
  };
  pendingApprovals?: {
    handover?: number;
    deposit?: number;
    expense?: number;
    total?: number;
  };
  salesByPayment?: Record<string, number>;
  lowStockItems?: Array<{
    id: string;
    name: string;
    unit: string;
    stock: number;
    reorderLevel: number;
  }>;
  openCounterShifts?: Array<{
    operatorName: string;
    openedAt: string | null;
  }>;
};

const PAY_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  CREDIT: 'Credit',
  PASS: 'Pass',
  MIXED: 'Mixed',
};

type Props = {
  desk: OwnerBusinessDeskData;
  todaySales: number;
  todayBills: number;
  /** When true, skip duplicate sales hero (shown on role dashboard). */
  detailsOnly?: boolean;
  onApprovals?: () => void;
  onBankTransfer?: () => void;
  onInventory?: () => void;
  onMorningReport?: () => void;
};

export function CafeOwnerBusinessDesk({
  desk,
  todaySales,
  todayBills,
  detailsOnly,
  onApprovals,
  onBankTransfer,
  onInventory,
  onMorningReport,
}: Props) {
  const t = desk.treasury ?? {};
  const pending = Number(desk.pendingApprovals?.total ?? 0);
  const shifts = desk.openCounterShifts ?? [];
  const low = desk.lowStockItems ?? [];

  return (
    <>
      <Card mode="elevated" style={{ borderRadius: 16, marginBottom: 12, overflow: 'hidden' }}>
        {!detailsOnly ? (
          <View style={{ backgroundColor: '#0f172a', paddingHorizontal: 18, paddingVertical: 18 }}>
            <Text variant="labelLarge" style={{ color: '#94a3b8', fontWeight: '600' }}>
              Business today (store)
            </Text>
            <Text variant="displaySmall" style={{ color: '#fff', fontWeight: '900', marginTop: 4 }}>
              {formatInr(todaySales)}
            </Text>
            <Text variant="bodySmall" style={{ color: '#94a3b8', marginTop: 8 }}>
              {todayBills} bills
              {Object.entries(desk.salesByPayment ?? {})
                .filter(([, v]) => v > 0)
                .map(([k, v]) => ` · ${PAY_LABELS[k] ?? k} ${formatInr(v)}`)
                .join('')}
            </Text>
          </View>
        ) : null}
        <Card.Content style={{ paddingTop: detailsOnly ? 14 : 14 }}>
          <Text variant="labelMedium" style={{ opacity: 0.55, marginBottom: 10 }}>Accounts</Text>
          <View style={{ flexDirection: 'row', marginBottom: 8 }}>
            <Acct label="In drawers" amount={Number(t.drawer ?? 0)} />
            <Acct label="Office cash" amount={Number(t.officeCash ?? 0)} highlight />
            <Acct label="Bank" amount={Number(t.bank ?? 0)} />
          </View>
          {t.ledgerReady === false ? (
            <Text variant="bodySmall" style={{ color: '#b91c1c', marginBottom: 8 }}>
              Treasury ledger offline — run cafe SQL migration on API DB.
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {onApprovals ? (
              <Button mode="contained-tonal" compact icon="cash-check" onPress={onApprovals}>
                Approve{pending > 0 ? ` (${pending})` : ''}
              </Button>
            ) : null}
            {onBankTransfer ? (
              <Button mode="contained-tonal" compact icon="bank" onPress={onBankTransfer}>
                Cash → bank
              </Button>
            ) : null}
            {onMorningReport ? (
              <Button mode="outlined" compact icon="chart-line" onPress={onMorningReport}>
                Report
              </Button>
            ) : null}
          </View>
        </Card.Content>
      </Card>

      {shifts.length > 0 ? (
        <Card mode="outlined" style={{ borderRadius: 14, marginBottom: 12 }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
              Open counter shifts (staff)
            </Text>
            <Text variant="bodySmall" style={{ opacity: 0.65, marginBottom: 8 }}>
              Owner does not open/close counter — each employee closes their own shift; you approve manager
              settlements.
            </Text>
            {shifts.map((s, i) => (
              <Text key={`${s.operatorName}-${i}`} variant="bodyMedium" style={{ marginBottom: 4 }}>
                · {s.operatorName}
                {s.openedAt
                  ? ` · since ${new Date(s.openedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                  : ''}
              </Text>
            ))}
          </Card.Content>
        </Card>
      ) : null}

      {low.length > 0 ? (
        <Card mode="outlined" style={{ borderRadius: 14, marginBottom: 12, borderColor: '#fed7aa' }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', color: '#c2410c', marginBottom: 8 }}>
              Raw materials — low stock
            </Text>
            {low.slice(0, 6).map((m) => (
              <View
                key={m.id}
                style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}
              >
                <Text variant="bodySmall" style={{ flex: 1 }} numberOfLines={1}>
                  {m.name}
                </Text>
                <Text variant="bodySmall" style={{ fontWeight: '700' }}>
                  {m.stock} {m.unit} / min {m.reorderLevel}
                </Text>
              </View>
            ))}
            {onInventory ? (
              <Button mode="text" compact onPress={onInventory} style={{ alignSelf: 'flex-start' }}>
                Inventory — add / update stock
              </Button>
            ) : null}
          </Card.Content>
        </Card>
      ) : (
        <Card mode="outlined" style={{ borderRadius: 14, marginBottom: 12 }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 4 }}>Raw materials</Text>
            <Text variant="bodySmall" style={{ opacity: 0.65, marginBottom: 8 }}>
              Stock levels OK. Add materials or record purchases from inventory.
            </Text>
            {onInventory ? (
              <Button mode="outlined" icon="package-variant" onPress={onInventory}>
                Open inventory
              </Button>
            ) : null}
          </Card.Content>
        </Card>
      )}
    </>
  );
}

function Acct({
  label,
  amount,
  highlight,
}: {
  label: string;
  amount: number;
  highlight?: boolean;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text
        variant="titleMedium"
        style={{ fontWeight: '900', color: highlight ? '#15803d' : undefined }}
      >
        {formatInr(amount)}
      </Text>
      <Text variant="labelSmall" style={{ opacity: 0.5, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}
