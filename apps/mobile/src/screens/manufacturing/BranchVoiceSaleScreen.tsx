import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { MfgHeader, StatusBadge } from '../../components/mfg-ui';
import { PrimaryButton, Screen } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';
import { useAutoPrintBill } from '../../hooks/use-auto-print-bill';
import { useVoiceAgent, type ChatMessage, type VoiceCartLine } from '../../hooks/use-voice-agent';
import { useVoiceCatalog } from '../../hooks/use-voice-catalog';
import { useAppLanguage } from '../../lib/language-context';
import { useMfgGstTreatment } from '../../hooks/use-mfg-gst-treatment';

export function BranchVoiceSaleScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const t = useTheme();
  const { language: appLanguage, persistLanguageFromVoice } = useAppLanguage();
  const [saving, setSaving] = useState(false);
  const [typed, setTyped] = useState('');
  const [aiHealth, setAiHealth] = useState<{
    ok: boolean;
    message: string;
    geminiOk?: boolean;
    whisperOk?: boolean;
  } | null>(null);
  const { catalog, ready: catalogReady, labels: catalogLabels } = useVoiceCatalog(
    branch?.warehouseId,
  );
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const autoPrintBill = useAutoPrintBill();
  const { gstTreatment } = useMfgGstTreatment();

  const saveBill = useCallback(
    async (
      cartLines: VoiceCartLine[],
      mode: 'CASH' | 'UPI',
      customer: { name: string; mobile?: string },
    ) => {
      if (!branch || saving || !cartLines.length) return;
      setSaving(true);
      const total = cartLines.reduce((s, l) => s + l.quantity * l.rate, 0);
      try {
        const res = await manufacturingApi.createSupplyBill({
          retailBranchId: branch.id,
          warehouseId: branch.warehouseId,
          customerName: customer.mobile ? `${customer.name} (${customer.mobile})` : customer.name,
          saleChannel: 'RETAIL_BRANCH',
          paymentMode: mode,
          gstTreatment,
          lines: cartLines.map((l) => ({
            tenantProductVariantId: l.variantId,
            productName: l.productName,
            quantity: l.quantity,
            rate: l.rate,
            uom: 'PCS',
          })),
        });
        const data = unwrapData<{ bill?: Record<string, unknown> }>(res.data);
        const printResult = await autoPrintBill(branch.id, data.bill);
        const printNote = printResult.printed
          ? ' Receipt printed.'
          : printResult.error
            ? ` Print: ${printResult.error}`
            : '';
        stopRef.current?.();
        Alert.alert('Bill saved', `${formatInr(total)}.${printNote}`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } catch (e) {
        Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save bill');
      } finally {
        setSaving(false);
      }
    },
    [autoPrintBill, branch, gstTreatment, navigation, saving],
  );

  const stopRef = useRef<(() => void) | null>(null);

  const agent = useVoiceAgent({
    warehouseId: branch?.warehouseId,
    catalog,
    catalogReady,
    preferredLanguage: appLanguage,
    onLanguageDetected: (lang) => void persistLanguageFromVoice(lang),
    enabled: Boolean(branch?.warehouseId && catalogReady && catalog.length > 0 && aiHealth?.ok),
    autoStart: false,
    onConfirmBill: saveBill,
  });

  const {
    active,
    phase,
    messages,
    lines,
    paymentMode,
    setPaymentMode,
    sessionState,
    error,
    startSession,
    stopSession,
    sendText,
  } = agent;

  stopRef.current = stopSession;

  useEffect(() => {
    void (async () => {
      try {
        const res = await manufacturingApi.geminiHealth();
        const data = unwrapData<{
          ok?: boolean;
          message?: string;
          geminiOk?: boolean;
          whisperOk?: boolean;
        }>(res.data);
        setAiHealth({
          ok: Boolean(data.ok),
          message: data.message ?? 'Unknown',
          geminiOk: data.geminiOk,
          whisperOk: data.whisperOk,
        });
      } catch {
        setAiHealth({ ok: false, message: 'API not reachable — start backend on Mac' });
      }
    })();
  }, []);

  useEffect(() => {
    if (messages.length) listRef.current?.scrollToEnd({ animated: true });
  }, [messages.length]);

  const total = lines.reduce((s, l) => s + l.quantity * l.rate, 0);

  const stageLabel: Record<string, string> = {
    items: 'Items add cheyandi',
    qty: 'Quantity adugutunna',
    customer: 'Customer peru/mobile',
    confirm: 'Confirm cheyandi',
    payment: 'Payment mode',
    done: 'Print avutundi',
  };

  const phaseLabel =
    phase === 'listening'
      ? `🎙️ ${stageLabel[sessionState.stage] ?? 'Matladandi'}`
      : phase === 'thinking'
        ? 'ఆలోచిస్తున్నాను…'
        : phase === 'speaking'
          ? 'మాట్లాడుతున్నాను…'
          : active
            ? 'On call'
            : 'Start call';

  return (
    <Screen style={{ flex: 1, padding: 16, paddingBottom: 8 }}>
      <MfgHeader title="Voice billing" subtitle="Optional — tap Start call or use normal Bill screen" />
      <Pressable
        onPress={() => navigation.goBack()}
        style={{ marginBottom: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Skip voice billing"
      >
        <Text style={{ color: t.primary, fontWeight: '700', fontSize: 14 }}>← Skip · normal billing</Text>
      </Pressable>

      {aiHealth && (
        <View
          style={{
            backgroundColor: aiHealth.geminiOk ? '#ecfdf5' : aiHealth.ok ? '#eff6ff' : '#fef3c7',
            borderRadius: 14,
            padding: 12,
            marginBottom: 10,
            borderWidth: 1,
            borderColor: aiHealth.geminiOk ? '#a7f3d0' : aiHealth.ok ? '#bfdbfe' : '#fde68a',
          }}
        >
          <StatusBadge
            label={
              aiHealth.geminiOk ? 'Gemini slot billing' : aiHealth.whisperOk ? 'Voice (local fallback)' : 'Offline'
            }
            tone={aiHealth.geminiOk ? 'success' : aiHealth.ok ? 'info' : 'warning'}
          />
          <Text style={{ fontSize: 12, marginTop: 6, color: t.muted }}>{aiHealth.message}</Text>
          {catalogLabels.length > 0 ? (
            <Text style={{ fontSize: 11, marginTop: 6, color: t.muted }}>
              Local cache · {catalogLabels.slice(0, 4).join(' · ')}
              {catalogLabels.length > 4 ? ` +${catalogLabels.length - 4} more` : ''}
            </Text>
          ) : catalogReady ? (
            <Text style={{ fontSize: 11, marginTop: 6, color: '#b45309' }}>
              No FG stock in branch — transfer stock first
            </Text>
          ) : (
            <Text style={{ fontSize: 11, marginTop: 6, color: t.muted }}>
              Loading stock cache…
            </Text>
          )}
        </View>
      )}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor:
                phase === 'listening' ? '#22c55e' : phase === 'speaking' ? '#8b5cf6' : '#94a3b8',
            }}
          />
          <Text style={{ fontWeight: '700', color: t.text }}>{phaseLabel}</Text>
        </View>
        {active ? (
          <Pressable onPress={stopSession}>
            <Text style={{ color: '#dc2626', fontWeight: '700' }}>End call</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => void startSession()} disabled={!aiHealth?.ok}>
            <Text style={{ color: aiHealth?.ok ? t.primary : t.muted, fontWeight: '700' }}>
              Start call
            </Text>
          </Pressable>
        )}
      </View>

      <View
        style={{
          flex: 1,
          minHeight: 200,
          backgroundColor: t.card,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: t.border,
          padding: 12,
          marginBottom: 10,
        }}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <View
              style={{
                alignSelf: item.role === 'user' ? 'flex-end' : 'flex-start',
                backgroundColor: item.role === 'user' ? t.primary : '#ede9fe',
                borderRadius: 14,
                paddingHorizontal: 12,
                paddingVertical: 8,
                marginBottom: 8,
                maxWidth: '85%',
              }}
            >
              <Text style={{ color: item.role === 'user' ? '#fff' : '#4c1d95', fontWeight: '600' }}>
                {item.text}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <Text style={{ color: t.muted, textAlign: 'center', marginTop: 40 }}>
              Tap Start call when ready, or Skip to normal billing. Type below anytime.
            </Text>
          }
        />
      </View>

      {error ? <Text style={{ color: '#dc2626', fontSize: 12, marginBottom: 6 }}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder="Type message…"
          placeholderTextColor={t.muted}
          style={{
            flex: 1,
            borderWidth: 1,
            borderColor: t.border,
            borderRadius: 12,
            paddingHorizontal: 12,
            paddingVertical: 10,
            color: t.text,
            backgroundColor: t.card,
          }}
          onSubmitEditing={() => {
            if (typed.trim()) {
              void sendText(typed.trim());
              setTyped('');
            }
          }}
        />
        <Pressable
          onPress={() => {
            if (typed.trim()) {
              void sendText(typed.trim());
              setTyped('');
            }
          }}
          style={{
            backgroundColor: t.primary,
            borderRadius: 12,
            paddingHorizontal: 14,
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
        </Pressable>
      </View>

      {lines.length > 0 && (
        <View
          style={{
            backgroundColor: '#f0fdf4',
            borderRadius: 14,
            padding: 12,
            borderWidth: 1,
            borderColor: '#bbf7d0',
            marginBottom: 8,
          }}
        >
          <Text style={{ fontWeight: '800', color: '#166534', marginBottom: 6 }}>
            Cart · {formatInr(total)}
          </Text>
          {lines.map((l) => (
            <Text key={l.variantId} style={{ color: '#14532d', fontSize: 13 }}>
              {l.productName} × {l.quantity} — {formatInr(l.quantity * l.rate)}
            </Text>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {(['CASH', 'UPI'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setPaymentMode(m)}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: paymentMode === m ? t.primary : '#fff',
                  borderWidth: 1,
                  borderColor: t.border,
                }}
              >
                <Text style={{ color: paymentMode === m ? '#fff' : t.text, fontWeight: '700' }}>
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>
          <PrimaryButton
            label={saving ? 'Saving…' : `Confirm & print · ${formatInr(total)}`}
            onPress={() =>
              void saveBill(lines, paymentMode, {
                name: sessionState.customerName ?? 'Walk-in customer',
                mobile: sessionState.customerMobile,
              })
            }
            loading={saving}
            style={{ marginTop: 10 }}
          />
        </View>
      )}
    </Screen>
  );
}
