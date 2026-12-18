import React, { useCallback, useState } from 'react';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScrollView, View } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  Divider,
  List,
  Portal,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import {
  cafeCanPurchaseApprove,
  cafeCanPurchaseCreate,
  cafeCanPurchaseReceive,
} from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { PurchaseOrderDetail, parseOrderDetail, statusColor } from './cafe-purchase-types';

type Route = RouteProp<CafeStackParamList, 'CafePurchaseOrderDetail'>;

export function CafePurchaseOrderDetailScreen() {
  const route = useRoute<Route>();
  const orderId = route.params.orderId;
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canCreate = cafeCanPurchaseCreate(user);
  const canApprove = cafeCanPurchaseApprove(user);
  const canReceive = cafeCanPurchaseReceive(user);

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<PurchaseOrderDetail | null>(null);
  const [acting, setActing] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveQty, setReceiveQty] = useState<Record<string, string>>({});
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.getPurchaseOrder(orderId);
      setOrder(parseOrderDetail(unwrapData(res.data)));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function runAction(fn: () => Promise<unknown>) {
    setActing(true);
    try {
      await fn();
      await load();
    } catch {
      setSnack('Action failed');
    } finally {
      setActing(false);
    }
  }

  async function confirmReceive() {
    if (!order) return;
    const lines = order.lines
      .map((l) => {
        const q = Number(receiveQty[l.id] ?? 0);
        if (!q || q <= 0) return null;
        return { purchaseOrderLineId: l.id, quantityReceived: q };
      })
      .filter(Boolean) as Array<{ purchaseOrderLineId: string; quantityReceived: number }>;
    if (!lines.length) {
      setSnack('Enter received quantity');
      return;
    }
    const idempotencyKey = `grn-${orderId}-${Date.now()}`;
    await runAction(() => cafeApi.createPurchaseReceipt(orderId, { lines, idempotencyKey }));
    setReceiveOpen(false);
    setReceiveQty({});
    setSnack('Stock updated');
  }

  if (loading && !order) return <LoadingState />;
  if (!order) return <AppScreen><Text>PO not found</Text></AppScreen>;

  const status = order.status;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>{order.poNo}</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.7 }}>{order.supplierName}</Text>
      <Chip style={{ alignSelf: 'flex-start', marginVertical: 8 }} textStyle={{ color: statusColor(status) }}>{status.replace(/_/g, ' ')}</Chip>
      {order.rejectionReason ? <Text style={{ color: '#b91c1c', marginBottom: 8 }}>{order.rejectionReason}</Text> : null}
      <Text variant="titleLarge" style={{ fontWeight: '800', marginBottom: 12 }}>{formatInr(order.totalAmount)}</Text>

      {status === 'DRAFT' && canCreate ? (
        <>
          <Button mode="outlined" onPress={() => navigation.navigate('CafePurchaseOrderForm', { orderId })} style={{ marginBottom: 8 }}>Edit draft</Button>
          <Button mode="contained" loading={acting} onPress={() => void runAction(() => cafeApi.submitPurchaseOrder(orderId))} style={{ marginBottom: 12 }}>Submit for approval</Button>
        </>
      ) : null}
      {status === 'PENDING_APPROVAL' && canApprove ? (
        <>
          <Button mode="contained" loading={acting} onPress={() => void runAction(() => cafeApi.approvePurchaseOrder(orderId))} style={{ marginBottom: 8 }}>Approve</Button>
          <Button mode="outlined" onPress={() => setRejectOpen(true)} style={{ marginBottom: 12 }}>Reject</Button>
        </>
      ) : null}
      {status === 'REJECTED' && canCreate ? (
        <Button mode="contained-tonal" loading={acting} onPress={() => void runAction(() => cafeApi.reopenPurchaseOrder(orderId))} style={{ marginBottom: 12 }}>Reopen as draft</Button>
      ) : null}
      {status === 'APPROVED' && canCreate ? (
        <Button mode="contained" loading={acting} onPress={() => void runAction(() => cafeApi.markPurchaseOrdered(orderId))} style={{ marginBottom: 12 }}>Mark ordered</Button>
      ) : null}
      {(status === 'ORDERED' || status === 'PARTIALLY_RECEIVED') && canReceive ? (
        <Button mode="contained" icon="package-down" onPress={() => setReceiveOpen(true)} style={{ marginBottom: 12 }}>Receive goods</Button>
      ) : null}
      {(status === 'RECEIVED' || status === 'PARTIALLY_RECEIVED') && canCreate ? (
        <Button mode="outlined" onPress={() => { setInvoiceAmount(String(order.totalAmount)); setInvoiceOpen(true); }} style={{ marginBottom: 8 }}>Record invoice</Button>
      ) : null}
      {(status === 'INVOICED' || status === 'PAYMENT_PENDING') && canCreate ? (
        <Button mode="outlined" onPress={() => { setPayAmount(String(order.totalAmount)); setPayOpen(true); }} style={{ marginBottom: 12 }}>Record payment</Button>
      ) : null}

      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Lines</Text>
      {order.lines.map((l) => (
        <List.Item
          key={l.id}
          title={l.materialName}
          description={`Ordered ${l.quantityOrdered} ${l.unit} · Received ${l.quantityReceived}`}
          right={() => <Text>{formatInr(l.lineTotal)}</Text>}
        />
      ))}
      <Divider style={{ marginVertical: 8 }} />
      <List.Item title="Subtotal" right={() => <Text>{formatInr(order.subtotal)}</Text>} />
      <List.Item title="Tax" right={() => <Text>{formatInr(order.taxAmount)}</Text>} />

      <Portal>
        <Dialog visible={rejectOpen} onDismiss={() => setRejectOpen(false)}>
          <Dialog.Title>Reject PO</Dialog.Title>
          <Dialog.Content>
            <TextInput label="Reason" value={rejectReason} onChangeText={setRejectReason} mode="outlined" />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRejectOpen(false)}>Cancel</Button>
            <Button
              onPress={() => void runAction(async () => {
                await cafeApi.rejectPurchaseOrder(orderId, rejectReason);
                setRejectOpen(false);
              })}
            >
              Reject
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={receiveOpen} onDismiss={() => setReceiveOpen(false)}>
          <Dialog.Title>Receive stock</Dialog.Title>
          <Dialog.Content>
            <ScrollView style={{ maxHeight: 360 }}>
              {order.lines.map((l) => {
                const remaining = Math.max(0, l.quantityOrdered - l.quantityReceived);
                return (
                  <View key={l.id} style={{ marginBottom: 12 }}>
                    <Text style={{ fontWeight: '700' }}>{l.materialName}</Text>
                    <Text variant="bodySmall" style={{ opacity: 0.6 }}>Remaining {remaining} {l.unit}</Text>
                    <TextInput
                      label="Qty received"
                      value={receiveQty[l.id] ?? ''}
                      onChangeText={(v) => setReceiveQty((p) => ({ ...p, [l.id]: v }))}
                      keyboardType="decimal-pad"
                      mode="outlined"
                    />
                  </View>
                );
              })}
            </ScrollView>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setReceiveOpen(false)}>Cancel</Button>
            <Button loading={acting} onPress={() => void confirmReceive()}>Confirm</Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={invoiceOpen} onDismiss={() => setInvoiceOpen(false)}>
          <Dialog.Title>Supplier invoice</Dialog.Title>
          <Dialog.Content>
            <TextInput label="Invoice no" value={invoiceNo} onChangeText={setInvoiceNo} mode="outlined" style={{ marginBottom: 8 }} />
            <TextInput label="Amount (₹)" value={invoiceAmount} onChangeText={setInvoiceAmount} keyboardType="decimal-pad" mode="outlined" />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setInvoiceOpen(false)}>Cancel</Button>
            <Button
              onPress={() => void runAction(async () => {
                await cafeApi.recordPurchaseInvoice(orderId, {
                  invoiceNo,
                  amount: Number(invoiceAmount),
                  invoiceDate: new Date().toISOString().slice(0, 10),
                });
                setInvoiceOpen(false);
              })}
            >
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={payOpen} onDismiss={() => setPayOpen(false)}>
          <Dialog.Title>Payment</Dialog.Title>
          <Dialog.Content>
            <TextInput label="Amount (₹)" value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" mode="outlined" />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPayOpen(false)}>Cancel</Button>
            <Button
              onPress={() => void runAction(async () => {
                await cafeApi.recordPurchasePayment(orderId, {
                  amount: Number(payAmount),
                  idempotencyKey: `pay-${orderId}-${Date.now()}`,
                });
                setPayOpen(false);
              })}
            >
              Record
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
